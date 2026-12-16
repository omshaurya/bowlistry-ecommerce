import express from "express";
import { inventory } from "./inventory.js";
import { z } from "zod";
import { env } from "./config.js";
import {
  Inquiry,
  User,
  Product,
  Order,
  Coupon,
  Audit,
  CodCounter,
  mongoose,
} from "./models.js";
import { requireUser, verified, admin } from "./security.js";
import { parse, id, productSchema, couponCode, str } from "./validate.js";
import { assert, wrap, random } from "./core.js";
import { restoreStock } from "./orders.js";
import { enqueue } from "./mail.js";
export const management = express.Router();
management.use(requireUser, verified, admin);
const audit = (req, action, target, session) =>
  Audit.create([{ actor: req.user._id, action, target: String(target) }], {
    session,
  });
management.use(inventory);
management.get(
  "/orders",
  wrap(async (req, res) =>
    res.json(
      await Order.find()
        .sort({ createdAt: -1 })
        .limit(200)
        .select("-idempotencyKey"),
    ),
  ),
);
management.patch(
  "/orders/:id",
  wrap(async (req, res) => {
    const d = parse(
      z
        .object({
          status: z.enum(["shipped", "delivered", "cancelled"]),
          tracking: str(120).optional(),
        })
        .strict(),
      req.body,
    );
    const oid = parse(id, req.params.id);
    await mongoose.connection.transaction(async (session) => {
      const o = await Order.findById(oid).session(session);
      assert(o, 404, "Order not found");
      const allowed = {
        confirmed: ["shipped", "cancelled"],
        shipped: ["delivered"],
        pending: ["cancelled"],
      };
      assert(
        allowed[o.status]?.includes(d.status),
        409,
        "Invalid order status change",
      );
      if (d.status === "shipped")
        assert(o.paymentStatus === "paid", 409, "Payment required");
      if (d.status === "cancelled") {
        assert(
          o.paymentStatus !== "paid",
          409,
          "Refund paid orders through Razorpay support workflow first",
        );
        await restoreStock(o, session);
        o.paymentStatus = "failed";
      }
      if (d.status === "delivered" && o.method === "cod") {
        o.paymentStatus = "cod_collected";
        await CodCounter.updateOne(
          { user: o.user, count: { $gt: 0 } },
          { $inc: { count: -1 } },
          { session },
        );
      }
      o.status = d.status;
      if (d.tracking) o.tracking = d.tracking;
      await o.save({ session });
      const u = await User.findById(o.user).session(session);
      if (u)
        await enqueue(
          d.status + ":" + oid,
          u.email,
          d.status,
          { orderId: oid },
          session,
        );
      await audit(req, "order." + d.status, oid, session);
    });
    res.json({ ok: true });
  }),
);
management.get(
  "/coupons",
  wrap(async (req, res) => res.json(await Coupon.find().limit(100))),
);
management.post(
  "/coupons",
  wrap(async (req, res) => {
    const d = parse(
      z
        .object({
          code: couponCode,
          percent: z.number().int().min(1).max(50),
          maxDiscount: z.number().int().positive(),
          minSubtotal: z.number().int().nonnegative(),
          expires: z.coerce.date(),
          active: z.boolean(),
          maxUses: z.number().int().min(0).max(1000000).default(0),
          perUser: z.number().int().min(0).max(100).default(1),
        })
        .strict(),
      req.body,
    );
    let c;
    await mongoose.connection.transaction(async (session) => {
      c = await Coupon.findOneAndUpdate(
        { code: d.code },
        { $set: d },
        { upsert: true, new: true, session },
      );
      await audit(req, "coupon.upsert", c._id, session);
    });
    res.json(c);
  }),
);
management.get(
  "/dashboard",
  wrap(async (req, res) => {
    const [products, total, stats, low] = await Promise.all([
      Product.countDocuments(),
      Order.countDocuments(),
      Order.aggregate([
        { $match: { paymentStatus: "paid", testMode: { $ne: true } } },
        {
          $group: {
            _id: null,
            revenue: { $sum: "$total" },
            paidOrders: { $sum: 1 },
          },
        },
      ]),
      Product.countDocuments({ active: true, stock: { $lt: 5 } }),
    ]);
    res.json({
      products,
      total,
      revenue: stats[0]?.revenue ?? 0,
      paidOrders: stats[0]?.paidOrders ?? 0,
      lowStock: low,
    });
  }),
);

management.get(
  "/inquiries",
  wrap(async (req, res) =>
    res.json(await Inquiry.find().sort({ createdAt: -1 }).limit(100)),
  ),
);

