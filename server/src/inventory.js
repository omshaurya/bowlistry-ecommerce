import express from "express";
import { z } from "zod";
import { Category, Product, Audit, mongoose } from "./models.js";
import { parse, id } from "./validate.js";
import { assert, wrap } from "./core.js";
// Product details, photos and categories are managed in Git (see catalog/README.md).
// The owner can view them here and change stock.
export const inventory = express.Router();
inventory.get(
  "/categories",
  wrap(async (req, res) =>
    res.json(await Category.find().sort({ position: 1, name: 1 }).lean()),
  ),
);
inventory.get(
  "/products",
  wrap(async (req, res) =>
    res.json(
      await Product.find()
        .select("name slug category price stock held active images")
        .sort({ active: -1, position: 1, _id: 1 }),
    ),
  ),
);
inventory.put(
  "/products/:id/stock",
  wrap(async (req, res) => {
    const _id = parse(id, req.params.id);
    const count = z.number().int().min(0).max(100000);
    // `was` is the number on screen, so a sale made meanwhile is never overwritten.
    const d = parse(z.object({ stock: count, was: count }).strict(), req.body);
    await mongoose.connection.transaction(async (session) => {
      const p = await Product.findById(_id).session(session);
      assert(p, 404, "Product not found");
      assert(
        p.stock === d.was,
        409,
        "Stock changed to " + p.stock + " meanwhile. Reload and try again.",
      );
      assert(
        d.stock >= (p.held ?? 0),
        409,
        p.held + " units are held for open payments. Stock cannot be lower.",
      );
      p.stock = d.stock;
      await p.save({ session });
      await Audit.create(
        [{ actor: req.user._id, action: "products.stock", target: String(_id) }],
        { session },
      );
    });
    res.json({ ok: true });
  }),
);
