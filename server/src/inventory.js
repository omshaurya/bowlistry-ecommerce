import express from "express";
import { z } from "zod";
import sharp from "sharp";
import multer from "multer";
import { fileTypeFromBuffer } from "file-type";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { Category, Product, Audit, ProductImage, mongoose } from "./models.js";
import { env, serverless } from "./config.js";
import { parse, id, productSchema, str } from "./validate.js";
import { assert, wrap } from "./core.js";
export const inventory = express.Router();
// Uploads must live on persistent storage in production (set UPLOAD_DIR to a mounted volume).
export const imageRoot = env.UPLOAD_DIR
  ? env.UPLOAD_DIR.replace(/\/?$/, "/")
  : fileURLToPath(new URL("../../client/public/products/", import.meta.url));
const slug = z.string().regex(/^[a-z0-9][a-z0-9-]{1,98}[a-z0-9]$/);
const categorySchema = z
  .object({
    name: str(60),
    slug,
    active: z.boolean(),
    image: z.string().regex(/^\/products\/[a-z0-9-]+\/[a-z0-9-]+\.webp$/),
  })
  .strict();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 6, fields: 0 },
});
inventory.post(
  "/images/:slug",
  upload.array("images", 6),
  wrap(async (req, res) => {
    const folder = parse(slug, req.params.slug);
    assert(req.files?.length, 400, "Choose an image");
    const buffers = [];
    for (const f of req.files) {
      const type = await fileTypeFromBuffer(f.buffer);
      assert(
        type &&
          ["image/jpeg", "image/png", "image/webp"].includes(type.mime) &&
          f.mimetype === type.mime,
        400,
        "Use JPEG, PNG or WebP",
      );
      try {
        buffers.push(
          await sharp(f.buffer, { limitInputPixels: 24000000 })
            .rotate()
            .resize(1200, 1200, { fit: "contain", background: "#fbf5ea" })
            .webp({ quality: 82 })
            .toBuffer(),
        );
      } catch {
        assert(false, 400, "Invalid or oversized image");
      }
    }
    const paths = [];
    if (!serverless) await mkdir(imageRoot + folder, { recursive: true });
    for (const buf of buffers) {
      const file = folder + "/" + randomUUID() + ".webp";
      if (serverless)
        await ProductImage.create({ path: "/products/" + file, data: buf });
      else await writeFile(imageRoot + file, buf, { flag: "wx" });
      paths.push("/products/" + file);
    }
    res.status(201).json({ paths });
  }),
);
inventory.get(
  "/categories",
  wrap(async (req, res) => {
    const counts = await Product.aggregate([
      { $group: { _id: "$category", n: { $sum: 1 } } },
    ]);
    const categories = await Category.find()
      .sort({ position: 1, name: 1 })
      .lean();
    res.json(
      categories.map((c) => ({
        ...c,
        count: counts.find((x) => x._id === c.name)?.n || 0,
      })),
    );
  }),
);
inventory.get(
  "/products",
  wrap(async (req, res) =>
    res.json(
      await Product.find()
        .select("-rating -reviewCount")
        .sort({ position: 1, _id: 1 }),
    ),
  ),
);
for (const [route, Model, schema] of [
  ["products", Product, productSchema],
  ["categories", Category, categorySchema],
]) {
  for (const method of ["post", "put", "delete"]) {
    inventory[method](
      "/" + route + (method === "post" ? "" : "/:id"),
      wrap(async (req, res) => {
        const key = method === "post" ? null : parse(id, req.params.id);
        const d = method === "delete" ? null : parse(schema, req.body);
        let result;
        await mongoose.connection.transaction(async (session) => {
          const existing = key
            ? await Model.findById(key).session(session)
            : null;
          assert(!key || existing, 404, "Item not found");
          if (Model === Category && existing) {
            if (!d)
              assert(
                !(await Product.exists({ category: existing.name }).session(
                  session,
                )),
                409,
                "Move products to another category before deleting it.",
              );
            else if (existing.name !== d.name)
              await Product.updateMany(
                { category: existing.name },
                { $set: { category: d.name } },
                { session },
              );
          }
          if (Model === Product) {
            if (d)
              assert(
                await Category.exists({ name: d.category }).session(session),
                400,
                "Select an existing category",
              );
            assert(
              !existing?.held || (d && d.stock >= existing.held),
              409,
              "Stock is held for pending payment",
            );
          }
          if (!d) {
            await existing.deleteOne({ session });
            result = { ok: true };
          } else if (existing) {
            existing.set(d);
            result = await existing.save({ session });
          } else {
            const last = await Model.findOne()
              .sort({ position: -1 })
              .session(session);
            const position = (last?.position ?? -1) + 1;
            [result] = await Model.create(
              [{ ...d, position, categoryPosition: position }],
              { session },
            );
          }
          await Audit.create(
            [
              {
                actor: req.user._id,
                action: route + "." + method,
                target: String(key || result._id),
              },
            ],
            { session },
          );
        });
        res.json(result);
      }),
    );
  }
}
inventory.post(
  "/positions",
  wrap(async (req, res) => {
    const d = parse(
      z
        .object({
          scope: z.enum(["products", "categories", "category"]),
          category: str(60).optional(),
          ids: z.array(id).min(1).max(6000),
        })
        .strict(),
      req.body,
    );
    const Model = d.scope === "categories" ? Category : Product;
    const field = d.scope === "category" ? "categoryPosition" : "position";
    const filter =
      d.scope === "category" ? { category: parse(str(60), d.category) } : {};
    await mongoose.connection.transaction(async (session) => {
      assert(
        new Set(d.ids).size === d.ids.length &&
          (await Model.countDocuments(filter).session(session)) ===
            d.ids.length,
        409,
        "List changed. Reload before sorting.",
      );
      const result = await Model.bulkWrite(
        d.ids.map((_id, i) => ({
          updateOne: {
            filter: { _id, ...filter },
            update: { $set: { [field]: i } },
          },
        })),
        { session },
      );
      assert(
        result.matchedCount === d.ids.length,
        409,
        "List changed. Reload before sorting.",
      );
    });
    res.json({ ok: true });
  }),
);
