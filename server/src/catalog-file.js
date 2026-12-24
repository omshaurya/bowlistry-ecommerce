// Reads the catalogue from Git: catalog/*.json for details, client/public/products/<slug>/ for photos.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { productSchema, str } from "./validate.js";

export const root = fileURLToPath(new URL("../../", import.meta.url));
const PHOTO = /^[\w-]+\.(webp|jpe?g|png)$/i;
const FIRST = ["front", "side", "detail"];
const entry = z
  .object({
    slug: z
      .string()
      .regex(/^[a-z0-9-]{3,100}$/, "use only small letters, numbers and -"),
    name: z.string(),
    category: z.string(),
    description: z.string(),
    price: z.number().positive(),
    mrp: z.number().positive(),
    gstRate: z.number().default(18),
    startingStock: z.number().int().min(0).max(100000).default(0),
    durability: z.array(z.string()).default([]),
    material: z.string().default(""),
    warranty: z.string().default(""),
    lifespan: z.string().default(""),
    active: z.boolean().default(true),
    featured: z.boolean().default(false),
    viral: z.boolean().default(false),
    images: z.array(z.string()).optional(),
  })
  .strict();
const categoryEntry = z
  .object({
    name: str(60),
    slug: z.string().regex(/^[a-z0-9-]{3,100}$/, "use only small letters, numbers and -"),
    image: z.string(),
    active: z.boolean().default(true),
  })
  .strict();
const rank = (file) => {
  const i = FIRST.indexOf(file.replace(/\.\w+$/, "").toLowerCase());
  return i < 0 ? FIRST.length : i;
};
const paise = (rupees) => Math.round(rupees * 100);

// Returns { products, categories, errors, warnings }. Nothing is usable while errors has entries.
export function loadCatalog(base = root) {
  const errors = [],
    warnings = [];
  const read = (file) => {
    try {
      const list = JSON.parse(readFileSync(base + "catalog/" + file, "utf8"));
      if (Array.isArray(list) && list.length) return list;
      errors.push(file + ": must be a list with at least one entry");
    } catch (e) {
      errors.push(file + ": " + e.message);
    }
    return [];
  };
  const check = (schema, value, label) => {
    const r = schema.safeParse(value);
    if (r.success) return r.data;
    for (const i of r.error.issues)
      errors.push(label + ": " + [i.path.join("."), i.message].filter(Boolean).join(": "));
  };
  const unique = (list, key, file) => {
    const seen = new Set();
    for (const x of list) {
      if (seen.has(x[key])) errors.push(file + ": " + key + ' "' + x[key] + '" is used twice');
      seen.add(x[key]);
    }
  };
  const folder = base + "client/public";
  const photo = (path, label) => {
    const full = folder + path;
    if (!path.startsWith("/products/") || path.includes("..") || !existsSync(full))
      errors.push(label + ": photo not found: client/public" + path);
    else if (statSync(full).size > 1000000)
      warnings.push(label + ": " + path + " is over 1 MB and will load slowly");
  };

  const categories = read("categories.json")
    .map((c, i) => check(categoryEntry, c, "categories.json, " + (c?.name ?? "entry " + (i + 1))))
    .filter(Boolean)
    .map((c, position) => ({ ...c, position }));
  unique(categories, "slug", "categories.json");
  unique(categories, "name", "categories.json");
  for (const c of categories) photo(c.image, "categories.json, " + c.name);

  const names = new Set(categories.map((c) => c.name));
  const products = [];
  for (const [position, raw] of read("products.json").entries()) {
    const label = "products.json, " + (raw?.slug ?? raw?.name ?? "entry " + (position + 1));
    const p = check(entry, raw, label);
    if (!p) continue;
    if (!names.has(p.category))
      errors.push(label + ': category "' + p.category + '" is not in categories.json');
    let images = p.images;
    if (!images) {
      const dir = folder + "/products/" + p.slug;
      const files = existsSync(dir)
        ? readdirSync(dir).filter((f) => !f.startsWith("."))
        : [];
      for (const f of files)
        if (!PHOTO.test(f))
          errors.push(
            label + ': rename or remove "' + f + '" (JPG, PNG or WebP; letters, numbers, - and _ only)',
          );
      images = files
        .filter((f) => PHOTO.test(f))
        .sort((a, b) => rank(a) - rank(b) || a.localeCompare(b, "en", { numeric: true }))
        .map((f) => "/products/" + p.slug + "/" + f);
      if (!images.length) {
        errors.push(label + ": add a photo in client/public/products/" + p.slug + "/");
        continue;
      }
      if (images.length > 6) {
        warnings.push(label + ": only the first 6 of " + images.length + " photos are shown");
        images = images.slice(0, 6);
      }
    }
    for (const i of images) photo(i, label);
    const { startingStock, ...details } = p;
    const product = check(
      productSchema,
      { ...details, images, price: paise(p.price), mrp: paise(p.mrp), stock: startingStock },
      label,
    );
    if (product) products.push({ ...product, position, categoryPosition: position });
  }
  unique(products, "slug", "products.json");
  return { products, categories, errors, warnings };
}
