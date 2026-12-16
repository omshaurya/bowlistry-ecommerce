import { published } from "./models.js";
import express from "express";
import Razorpay from "razorpay";
import crypto from "node:crypto";
import { z } from "zod";
import rateLimit from "express-rate-limit";
import { env } from "./config.js";
import {
  User,
  Product,
  Coupon,
  Order,
  Event,
  CodProof,
  CodCounter,
  mongoose,
} from "./models.js";
import { requireUser, verified } from "./security.js";
import { parse, checkout, lines, couponCode, id, str } from "./validate.js";
import { assert, wrap, priceCart, verifySignature, hash } from "./core.js";
import { enqueue } from "./mail.js";
import { validatePin } from "./postal.js";
const configured =
  env.RAZORPAY_KEY_ID.startsWith("rzp_" + env.RAZORPAY_MODE + "_") &&
  !!env.RAZORPAY_KEY_SECRET &&
  !!env.RAZORPAY_WEBHOOK_SECRET;
const razorpay = configured
  ? new Razorpay({
      key_id: env.RAZORPAY_KEY_ID,
      key_secret: env.RAZORPAY_KEY_SECRET,
    })
  : null;
export const orders = express.Router();
const strict = rateLimit({
  windowMs: 15 * 60000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Try again later" },
});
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
  strict,
  wrap(async (req, res) => {
    const d = parse(
      z
        .object({
          lines,
          method: z.literal("online"),
          coupon: couponCode.optional(),
        })
        .strict(),
      req.body,
    );
    res.json(await quote(d));
  }),
);
orders.get("/options", (req, res) =>
  res.json({ configured, test: env.RAZORPAY_MODE === "test" }),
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
        .select("-idempotencyKey -stockRestored -__v"),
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
    }).select("-idempotencyKey -stockRestored");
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
export async function expireReservations() {
  for (const { _id } of await Order.find({
    ...pending,
    reservationExpires: { $lte: new Date() },
  }).limit(20)) {
    await mongoose.connection.transaction(async (session) =>
      failOrder(
        await Order.findOne({ _id, ...pending }).session(session),
        session,
      ),
    );
  }
}
orders.post(
  "/create",
  requireUser,
  strict,
  wrap(async (req, res) => {
    const d = parse(checkout, req.body);
    assert(razorpay, 503, "Razorpay is not configured");
    await validatePin(d.address);
    const key = { user: req.user._id, idempotencyKey: d.idempotencyKey };
    let order,
      created = false;
    await mongoose.connection.transaction(async (session) => {
      created = false;
      order = await Order.findOne(key).session(session);
      if (order) return;
      const totals = await quote(d, session, req.user._id);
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
            testMode: env.RAZORPAY_MODE === "test",
            reservationExpires: new Date(Date.now() + 30 * 60 * 1000),
          },
        ],
        { session },
      );
      created = true;
    });
    if (created) {
      try {
        const rp = await razorpay.orders.create({
          amount: order.total,
          currency: "INR",
          receipt: order.id,
        });
        assert(
          rp.id && Number(rp.amount) === order.total && rp.currency === "INR",
          502,
          "Order mismatch",
        );
        order = await Order.findOneAndUpdate(
          { ...key, status: "creating" },
          { $set: { razorpayOrderId: rp.id, status: "pending" } },
          { returnDocument: "after" },
        );
      } catch {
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
      order?.status === "pending" && order.razorpayOrderId,
      409,
      "Check your existing order before retrying.",
    );
    res.json({
      id: order.id,
      key: env.RAZORPAY_KEY_ID,
      order_id: order.razorpayOrderId,
      amount: order.total,
      currency: "INR",
      test: order.testMode,
    });
  }),
);
orders.post(
  "/:id/cancel",
  requireUser,
  strict,
  wrap(async (req, res) => {
    const key = { user: req.user._id, _id: parse(id, req.params.id) };
    await mongoose.connection.transaction(async (session) =>
      failOrder(
        await Order.findOne({ ...key, ...pending }).session(session),
        session,
      ),
    );
    res.json({ ok: true });
  }),
);
export async function captured(order, payment, session) {
  assert(
    order &&
      order.razorpayOrderId === payment.order_id &&
      payment.id &&
      payment.status === "captured" &&
      payment.amount === order.total &&
      payment.currency === "INR",
    400,
    "Payment mismatch",
  );
  if (order.paymentStatus === "paid" || order.paymentStatus === "review")
    return;
  order.razorpayPaymentId = payment.id;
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
    u.cart = u.cart.filter(
      (x) => !order.items.some((i) => String(i.product) === String(x.product)),
    );
    await u.save({ session });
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
orders.post(
  "/verify",
  requireUser,
  strict,
  wrap(async (req, res) => {
    const d = parse(
      z
        .object({
          razorpay_order_id: str(100),
          razorpay_payment_id: str(100),
          razorpay_signature: z.string().regex(/^[a-f0-9]{64}$/),
        })
        .strict(),
      req.body,
    );
    assert(razorpay, 503, "Payments unavailable");
    const key = { user: req.user._id, razorpayOrderId: d.razorpay_order_id };
    let order = await Order.findOne(key);
    assert(order, 404, "Order not found");
    assert(
      verifySignature(
        env.RAZORPAY_KEY_SECRET,
        order.razorpayOrderId + "|" + d.razorpay_payment_id,
        d.razorpay_signature,
      ),
      400,
      "Invalid payment signature",
    );
    const payment = await razorpay.payments.fetch(d.razorpay_payment_id);
    assert(
      payment.id === d.razorpay_payment_id &&
        payment.order_id === order.razorpayOrderId,
      400,
      "Payment mismatch",
    );
    if (payment.status === "captured")
      await mongoose.connection.transaction(async (session) => {
        order = await Order.findOne(key).session(session);
        await captured(order, payment, session);
      });
    res.json({ id: order.id, status: order.paymentStatus });
  }),
);
export const webhook = wrap(async (req, res) => {
  assert(
    env.RAZORPAY_WEBHOOK_SECRET &&
      Buffer.isBuffer(req.body) &&
      verifySignature(
        env.RAZORPAY_WEBHOOK_SECRET,
        req.body,
        req.get("X-Razorpay-Signature"),
      ),
    400,
    "Invalid webhook",
  );
  const uid = req.get("x-razorpay-event-id") || hash(req.body);
  assert(uid.length <= 200, 400, "Invalid event id");
  let body;
  try {
    body = JSON.parse(req.body.toString());
  } catch {
    assert(false, 400, "Invalid JSON");
  }
  const type = body?.event,
    payment = body?.payload?.payment?.entity;
  if (!["payment.captured", "payment.failed"].includes(type))
    return res.json({ ok: true });
  assert(typeof payment?.order_id === "string", 400, "Missing payment order");
  try {
    await mongoose.connection.transaction(async (session) => {
      if (await Event.exists({ id: uid }).session(session)) return;
      await Event.create([{ id: uid, type }], { session });
      const o = await Order.findOne({
        razorpayOrderId: payment.order_id,
      }).session(session);
      if (!o) return;
      if (type === "payment.captured") await captured(o, payment, session);
      else await failOrder(o, session);
    });
  } catch (e) {
    if (e.code !== 11000 || !(await Event.exists({ id: uid }))) throw e;
  }
  res.json({ ok: true });
});
