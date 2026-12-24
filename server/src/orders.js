import { published } from "./models.js";
import express from "express";
import { z } from "zod";
import rateLimit from "express-rate-limit";
import { env } from "./config.js";
import {
  User,
  Product,
  Coupon,
  Order,
  mongoose,
} from "./models.js";
import { requireUser } from "./security.js";
import { parse, checkout, lines, couponCode, id } from "./validate.js";
import { assert, wrap, priceCart } from "./core.js";
import { enqueue } from "./mail.js";
import { validatePin } from "./postal.js";
import {
  phonepeConfigured,
  createPayment,
  paymentStatus,
  validWebhook,
} from "./phonepe.js";
export const orders = express.Router();
// Always runs after requireUser. Counted per customer, because many phones share one IP address.
const strict = rateLimit({
  windowMs: 15 * 60000,
  limit: 10,
  keyGenerator: (req) => req.user.id,
  skip: () => env.NODE_ENV === "test",
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Try again later" },
});
// Refreshing the bag or trying a coupon must not use up the order limit above.
const quoteLimit = rateLimit({
  windowMs: 15 * 60000,
  limit: 60,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Try again later" },
});
// The order page checks an unfinished payment every few seconds.
const confirmLimit = rateLimit({
  windowMs: 15 * 60000,
  limit: 90,
  keyGenerator: (req) => req.user.id,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Try again later" },
});
// Unpaid cash on delivery orders one customer may have open at a time.
const COD_OPEN_LIMIT = 2;
const usedStatuses = { $nin: ["cancelled"] };
async function checkCouponLimits(coupon, user, session) {
  if (coupon.maxUses > 0)
    assert(
      (await Order.countDocuments({
        coupon: coupon.code,
        status: usedStatuses,
      }).session(session ?? null)) < coupon.maxUses,
      400,
      "Coupon usage limit reached",
    );
  if (user && coupon.perUser > 0)
    assert(
      (await Order.countDocuments({
        coupon: coupon.code,
        user,
        status: usedStatuses,
      }).session(session ?? null)) < coupon.perUser,
      400,
      "You have already used this coupon",
    );
}
async function quote(d, session, user) {
  const products = await Product.find({
    _id: { $in: d.lines.map((x) => x.product) },
    ...(await published(session)),
  }).session(session ?? null);
  const coupon = d.coupon
    ? await Coupon.findOne({ code: d.coupon }).session(session ?? null)
    : null;
  assert(!d.coupon || coupon, 400, "Coupon unavailable");
  if (coupon) await checkCouponLimits(coupon, user, session);
  return priceCart(products, d.lines, coupon, d.method, env);
}
orders.post(
  "/quote",
  quoteLimit,
  wrap(async (req, res) => {
    const d = parse(
      z
        .object({
          lines,
          method: z.enum(["online", "cod"]),
          coupon: couponCode.optional(),
        })
        .strict(),
      req.body,
    );
    res.json(await quote(d));
  }),
);
orders.get("/options", (req, res) =>
  res.json({
    configured: phonepeConfigured,
    test: env.PHONEPE_MODE === "test",
    cod: { trustFee: env.COD_FEE_PAISE, max: env.COD_MAX_PAISE },
  }),
);
orders.post("/", (req, res) =>
  res.status(403).json({ error: "Use the payment checkout" }),
);
orders.get(
  "/",
  requireUser,
  wrap(async (req, res) =>
    res.json(
      await Order.find({ user: req.user._id })
        .sort({ createdAt: -1 })
        .limit(100)
        .select("-idempotencyKey -stockRestored -paymentUrl -__v"),
    ),
  ),
);
orders.get(
  "/:id",
  requireUser,
  wrap(async (req, res) => {
    const o = await Order.findOne({
      _id: parse(id, req.params.id),
      user: req.user._id,
    }).select("-idempotencyKey -stockRestored -paymentUrl");
    assert(o, 404, "Order not found");
    res.json(o);
  }),
);

const pending = {
  status: { $in: ["creating", "pending"] },
  paymentStatus: "pending",
};
export async function restoreStock(o, session) {
  if (o.stockRestored || o.paymentStatus === "paid") return;
  // Old orders reserved by decrementing stock. New ones hold available units.
  for (const i of o.items)
    await Product.updateOne(
      { _id: i.product },
      { $inc: o.reserved ? { held: -i.quantity } : { stock: i.quantity } },
      { session },
    );
  o.stockRestored = true;
  o.reserved = false;
}
async function failOrder(o, session) {
  if (!o || o.paymentStatus !== "pending") return;
  await restoreStock(o, session);
  o.status = "cancelled";
  o.paymentStatus = "failed";
  await o.save({ session });
}
// Asks PhonePe how the payment went and updates the order to match. The browser and the
// webhook only trigger this check; neither can mark an order as paid by itself.
async function settle(order) {
  const result = await paymentStatus(order);
  if (!["COMPLETED", "FAILED"].includes(result.state)) return result.state;
  await mongoose.connection.transaction(async (session) => {
    const o = await Order.findById(order._id).session(session);
    if (result.state === "COMPLETED") await captured(o, result, session);
    else await failOrder(o, session);
  });
  return result.state;
}
const giveUp = (_id) =>
  mongoose.connection.transaction(async (session) =>
    failOrder(await Order.findOne({ _id, ...pending }).session(session), session),
  );
// Unfinished orders whose stock reservation ran out. PhonePe is asked first, so a customer
// who paid but closed the browser still gets the order.
export async function expireReservations() {
  for (const o of await Order.find({
    ...pending,
    reservationExpires: { $lte: new Date() },
  }).limit(5)) {
    let open = false;
    if (o.phonepeOrderId && phonepeConfigured) {
      // Another server leaves this order alone while it is being checked.
      await Order.updateOne(
        { _id: o._id, ...pending },
        { $set: { reservationExpires: new Date(Date.now() + 10 * 60000) } },
      );
      try {
        open = (await settle(o)) === "PENDING";
      } catch (e) {
        open = true;
        console.error("PhonePe: order " + o.id + " not checked: " + e.message);
      }
      // Still undecided after a day: release the stock. A later payment goes to review.
      if (open && Date.now() - o.createdAt < 24 * 3600000) continue;
    }
    await giveUp(o._id);
  }
}
async function clearCart(u, order, session) {
  u.cart = u.cart.filter(
    (x) => !order.items.some((i) => String(i.product) === String(x.product)),
  );
  await u.save({ session });
}
async function createCod(req, res, d) {
  const key = { user: req.user._id, idempotencyKey: d.idempotencyKey };
  let order;
  await mongoose.connection.transaction(async (session) => {
    order = await Order.findOne(key).session(session);
    if (order) return;
    assert(
      (await Order.countDocuments({
        user: req.user._id,
        method: "cod",
        status: { $in: ["confirmed", "shipped"] },
      }).session(session)) < COD_OPEN_LIMIT,
      409,
      "You already have " +
        COD_OPEN_LIMIT +
        " open cash on delivery orders. Pay online, or wait until one is delivered.",
    );
    const totals = await quote(d, session, req.user._id);
    checkExpected(d, totals);
    assert(
      totals.total <= env.COD_MAX_PAISE,
      400,
      "Cash on delivery is available up to ₹" +
        env.COD_MAX_PAISE / 100 +
        ". Please pay online.",
    );
    for (const item of totals.items) {
      const result = await Product.updateOne(
        {
          _id: item.product,
          active: true,
          $expr: {
            $gte: [
              { $subtract: ["$stock", { $ifNull: ["$held", 0] }] },
              item.quantity,
            ],
          },
        },
        { $inc: { stock: -item.quantity } },
        { session },
      );
      assert(result.modifiedCount, 409, "Insufficient available stock");
    }
    [order] = await Order.create(
      [
        {
          ...key,
          ...totals,
          method: "cod",
          address: d.address,
          coupon: d.coupon,
          reserved: false,
          status: "confirmed",
          paymentStatus: "cod_pending",
        },
      ],
      { session },
    );
    const u = await User.findById(order.user).session(session);
    if (u) await clearCart(u, order, session);
    await enqueue(
      "order:" + order.id,
      req.user.email,
      "order",
      { orderId: order.id },
      session,
    );
    await enqueue(
      "neworder:" + order.id,
      env.ADMIN_EMAIL,
      "newCodOrder",
      { orderId: order.id },
      session,
    );
  });
  res.locals.work = true; // send the order email now
  res.json({ id: order.id, status: order.paymentStatus });
}
// The customer must never be charged a total other than the one on screen.
function checkExpected(d, totals) {
  assert(
    d.expected === undefined || d.expected === totals.total,
    409,
    "Prices changed. Refresh the quote first.",
  );
}
orders.post(
  "/create",
  requireUser,
  strict,
  wrap(async (req, res) => {
    const d = parse(checkout, req.body);
    if (d.method === "cod") {
      assert(req.user.verified, 403, "Verify your email to use cash on delivery");
      await validatePin(d.address);
      return createCod(req, res, d);
    }
    assert(phonepeConfigured, 503, "Online payment is not available right now");
    await validatePin(d.address);
    const key = { user: req.user._id, idempotencyKey: d.idempotencyKey };
    let order,
      created = false;
    await mongoose.connection.transaction(async (session) => {
      created = false;
      order = await Order.findOne(key).session(session);
      if (order) return;
      const totals = await quote(d, session, req.user._id);
      checkExpected(d, totals);
      for (const item of totals.items) {
        const result = await Product.updateOne(
          {
            _id: item.product,
            active: true,
            $expr: {
              $gte: [
                { $subtract: ["$stock", { $ifNull: ["$held", 0] }] },
                item.quantity,
              ],
            },
          },
          { $inc: { held: item.quantity } },
          { session },
        );
        assert(result.modifiedCount, 409, "Insufficient available stock");
      }
      [order] = await Order.create(
        [
          {
            ...key,
            ...totals,
            method: "online",
            address: d.address,
            coupon: d.coupon,
            reserved: true,
            testMode: env.PHONEPE_MODE === "test",
            reservationExpires: new Date(Date.now() + 30 * 60 * 1000),
          },
        ],
        { session },
      );
      created = true;
    });
    if (created) {
      try {
        const payment = await createPayment(order);
        order = await Order.findOneAndUpdate(
          { ...key, status: "creating" },
          {
            $set: {
              phonepeOrderId: payment.id,
              paymentUrl: payment.url,
              status: "pending",
            },
          },
          { returnDocument: "after" },
        );
      } catch (e) {
        console.error("PhonePe: payment not started: " + e.message);
        await mongoose.connection.transaction(async (session) =>
          failOrder(
            await Order.findOne({ ...key, status: "creating" }).session(
              session,
            ),
            session,
          ),
        );
        assert(false, 502, "Payment setup failed. Please retry.");
      }
    }
    assert(
      order?.status === "pending" && order.paymentUrl,
      409,
      "Check your existing order before retrying.",
    );
    res.json({ id: order.id, status: "pending", redirect: order.paymentUrl });
  }),
);
orders.post(
  "/:id/cancel",
  requireUser,
  strict,
  wrap(async (req, res) => {
    const order = await Order.findOne({
      user: req.user._id,
      _id: parse(id, req.params.id),
      ...pending,
    });
    // The payment may have gone through a moment ago.
    if (order?.phonepeOrderId && phonepeConfigured)
      assert(
        (await settle(order)) !== "COMPLETED",
        409,
        "This order is already paid.",
      );
    if (order) await giveUp(order._id);
    res.json({ ok: true });
  }),
);
async function captured(order, payment, session) {
  assert(
    order &&
      order.method === "online" &&
      payment.state === "COMPLETED" &&
      payment.amount === order.total,
    400,
    "Payment mismatch",
  );
  if (order.paymentStatus === "paid" || order.paymentStatus === "review")
    return;
  order.phonepePaymentId = payment.paymentId;
  if (order.stockRestored || order.status === "cancelled") {
    order.status = "payment_review";
    order.paymentStatus = "review";
    await order.save({ session });
    await enqueue(
      "late:" + order.id,
      env.ADMIN_EMAIL,
      "admin",
      { orderId: order.id },
      session,
    );
    return;
  }
  if (order.reserved) {
    for (const line of order.items) {
      const result = await Product.updateOne(
        {
          _id: line.product,
          stock: { $gte: line.quantity },
          held: { $gte: line.quantity },
        },
        { $inc: { stock: -line.quantity, held: -line.quantity } },
        { session },
      );
      assert(result.modifiedCount, 409, "Stock reconciliation required");
    }
  }
  order.reserved = false;
  order.paymentStatus = "paid";
  order.status = "confirmed";
  await order.save({ session });
  const u = await User.findById(order.user).session(session);
  if (u) {
    await clearCart(u, order, session);
    await enqueue(
      "paid:" + order.id,
      u.email,
      "payment",
      { orderId: order.id },
      session,
    );
  }
  await enqueue(
    "neworder:" + order.id,
    env.ADMIN_EMAIL,
    "newOrder",
    { orderId: order.id },
    session,
  );
}
// The order page calls this when the customer returns from PhonePe.
orders.post(
  "/:id/confirm",
  requireUser,
  confirmLimit,
  wrap(async (req, res) => {
    const key = { user: req.user._id, _id: parse(id, req.params.id) };
    let order = await Order.findOne(key);
    assert(order, 404, "Order not found");
    if (
      order.status === "pending" &&
      order.paymentStatus === "pending" &&
      order.phonepeOrderId &&
      phonepeConfigured
    ) {
      await settle(order).catch((e) => {
        console.error("PhonePe: order " + order.id + " not checked: " + e.message);
      });
      order = await Order.findOne(key);
      res.locals.work = order.paymentStatus !== "pending";
    }
    res.json({ id: order.id, status: order.paymentStatus });
  }),
);
// PhonePe calls this when a payment finishes. The header proves who is calling, but does not
// cover the body, so the result itself is always read from PhonePe. Repeats are harmless.
export const webhook = wrap(async (req, res) => {
  assert(validWebhook(req.get("authorization")), 401, "Invalid webhook");
  let body;
  try {
    body = JSON.parse(req.body.toString());
  } catch {
    assert(false, 400, "Invalid JSON");
  }
  const oid = id.safeParse(body?.payload?.merchantOrderId);
  if (String(body?.event).startsWith("checkout.order.") && oid.success) {
    const order = await Order.findById(oid.data);
    if (order?.phonepeOrderId) await settle(order);
  }
  res.locals.work = true;
  res.json({ ok: true });
});
