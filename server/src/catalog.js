import express from "express";
import { z } from "zod";
import { Product, Order, Category, published } from "./models.js";
import { requireUser, verified } from "./security.js";
import { parse, id, str } from "./validate.js";
import { assert, wrap, shopView } from "./core.js";
export const catalog = express.Router();
// Every typed word must start a word of the name or category, so "proj" finds "Projector".
const startsWith = (q, fields) =>
  q
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 6)
    .map((word) => {
      const re = new RegExp(
        "(^|[^\\p{L}\\p{N}])" + word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
        "iu",
      );
      return { $or: fields.map((f) => ({ [f]: re })) };
    });
// Suggestions while typing in the header.
catalog.get(
  "/suggest",
  wrap(async (req, res) => {
    const q = parse(z.string().trim().min(2).max(80), req.query.q);
    const items = await Product.find({
      ...(await published()),
      $and: startsWith(q, ["name", "category"]),
    })
      .select("name slug category price images")
      .sort({ position: 1, _id: 1 })
      .limit(6)
      .lean();
    res.json({
      items: items.map(({ name, slug, category, price, images }) => ({
        name,
        slug,
        category,
        price,
        image: images[0],
      })),
    });
  }),
);
// The owner's picks ("viral": true in catalog/products.json).
catalog.get(
  "/viral",
  wrap(async (req, res) => {
    const items = await Product.find({ ...(await published()), viral: true })
      .sort({ position: 1, _id: 1 })
      .limit(48);
    res.json({ items: items.map(shopView) });
  }),
);
// Fetch one page of eligible offers instead of downloading the whole catalogue.
catalog.get(
  "/offers",
  wrap(async (req, res) => {
    const page = parse(
      z.coerce.number().int().min(1).max(1000).default(1),
      req.query.page,
    );
    const [result] = await Product.aggregate([
      {
        $match: {
          ...(await published()),
          mrp: { $gt: 0 },
          $expr: {
            $and: [
              { $lt: ["$price", "$mrp"] },
              { $gt: ["$stock", { $ifNull: ["$held", 0] }] },
            ],
          },
        },
      },
      {
        $facet: {
          total: [{ $count: "count" }],
          items: [
            { $set: { ratio: { $divide: ["$price", "$mrp"] } } },
            { $sort: { ratio: 1, _id: 1 } },
            { $skip: (page - 1) * 24 },
            { $limit: 24 },
            { $unset: ["ratio", "rating", "reviewCount"] },
          ],
        },
      },
    ]);
    const count = result.total[0]?.count ?? 0;
    res.json({
      items: result.items.map(shopView),
      count,
      page,
      pages: Math.ceil(count / 24),
    });
  }),
);
catalog.get(
  "/categories",
  wrap(async (req, res) =>
    res.json(
      await Category.find({ active: true }).sort({ position: 1, name: 1 }),
    ),
  ),
);
catalog.get(
  "/",
  wrap(async (req, res) => {
    const d = parse(
      z
        .object({
          q: z.string().trim().max(80).optional(),
          category: z.string().max(60).optional(),
          sort: z
            .enum(["featured", "latest", "price-asc", "price-desc"])
            .default("featured"),
          min: z.coerce.number().int().nonnegative().optional(),
          max: z.coerce.number().int().nonnegative().optional(),
          page: z.coerce.number().int().min(1).max(1000).default(1),
        })
        .strict(),
      req.query,
    );
    const f = await published();
    if (d.q) f.$text = { $search: d.q };
    if (d.category) {
      const c = await Category.findOne({
        active: true,
        $or: [{ name: d.category }, { slug: d.category.toLowerCase() }],
      });
      f.category = c ? c.name : { $in: [] };
    }
    if (d.min !== undefined || d.max !== undefined)
      f.price = {
        ...(d.min !== undefined ? { $gte: d.min } : {}),
        ...(d.max !== undefined ? { $lte: d.max } : {}),
      };
    const sorts = {
      featured: d.category
        ? { categoryPosition: 1, _id: 1 }
        : { position: 1, _id: 1 },
      latest: { createdAt: -1, _id: -1 },
      "price-asc": { price: 1 },
      "price-desc": { price: -1 },
    };
    // Full-text search knows whole words only. Fall back to beginnings of words.
    if (d.q && !(await Product.exists(f))) {
      delete f.$text;
      f.$and = startsWith(d.q, ["name", "category", "description"]);
    }
    const [items, count] = await Promise.all([
      Product.find(f)
        .select("-rating -reviewCount")
        .sort({ ...sorts[d.sort], _id: 1 })
        .skip((d.page - 1) * 24)
        .limit(24),
      Product.countDocuments(f),
    ]);
    res.json({
      items: items.map(shopView),
      count,
      page: d.page,
      pages: Math.ceil(count / 24),
    });
  }),
);
catalog.get(
  "/saved",
  wrap(async (req, res) => {
    const ids = parse(
      z
        .string()
        .max(2500)
        .transform((x) => x.split(",").filter(Boolean))
        .pipe(z.array(id).max(100)),
      req.query.ids ?? "",
    );
    const items = await Product.find({
      _id: { $in: ids },
      ...(await published()),
    }).select("-rating -reviewCount");
    res.json({ items: items.map(shopView), count: items.length, pages: 1 });
  }),
);
catalog.get(
  "/detail/:slug",
  wrap(async (req, res) => {
    const slug = parse(z.string().regex(/^[a-z0-9-]{3,100}$/), req.params.slug);
    const product = await Product.findOne({
      slug,
      ...(await published()),
    }).select("-rating -reviewCount");
    assert(product, 404, "Product not found");
    res.json({ product: shopView(product) });
  }),
);
catalog.get(
  "/highlights",
  wrap(async (req, res) => {
    const sales = await Order.aggregate([
      { $match: { status: "delivered" } },
      { $unwind: "$items" },
      { $group: { _id: "$items.product", units: { $sum: "$items.quantity" } } },
      { $sort: { units: -1 } },
      { $limit: 5 },
    ]);
    const products = await Product.find({
      ...(await published()),
      _id: { $in: sales.map((s) => s._id) },
    }).select("-rating -reviewCount");
    res.json({
      popular: sales
        .map((s) => products.find((p) => p._id.equals(s._id)))
        .filter(Boolean)
        .map(shopView),
      newest: await Product.find(await published())
        .select("-rating -reviewCount")
        .sort({ createdAt: -1, _id: -1 })
        .limit(5)
        .then((xs) => xs.map(shopView)),
    });
  }),
);
