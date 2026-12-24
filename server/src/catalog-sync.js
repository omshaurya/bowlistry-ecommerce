// Copies the catalogue in Git to MongoDB. Usage: node server/src/catalog-sync.js [--check|--clean|--deploy]
import { isDeepStrictEqual } from "node:util";
import { createInterface } from "node:readline/promises";
import { pathToFileURL } from "node:url";
import { loadCatalog } from "./catalog-file.js";
import { Category, Product, mongoose } from "./models.js";

// Only changed entries are written. Stock belongs to the database: it is set once, for new products.
// Entries missing from the files are hidden, never deleted.
async function apply(Model, rows) {
  const old = new Map((await Model.find().lean()).map((x) => [x.slug, x]));
  const result = { added: [], changed: [], hidden: [] },
    ops = [];
  for (const { stock, ...row } of rows) {
    const now = old.get(row.slug);
    old.delete(row.slug);
    if (now) {
      const set = Object.fromEntries(
        Object.entries(row).filter(([k, v]) => !isDeepStrictEqual(now[k], v)),
      );
      if (!Object.keys(set).length) continue;
      result.changed.push(row.slug);
      ops.push({ updateOne: { filter: { _id: now._id }, update: { $set: set } } });
    } else {
      result.added.push(row.slug);
      ops.push({
        updateOne: {
          filter: { slug: row.slug },
          update: { $set: row, ...(stock === undefined ? {} : { $setOnInsert: { stock } }) },
          upsert: true,
        },
      });
    }
  }
  for (const x of old.values()) {
    if (x.active === false) continue;
    result.hidden.push(x.slug);
    ops.push({ updateOne: { filter: { _id: x._id }, update: { $set: { active: false } } } });
  }
  for (let i = 0; i < ops.length; i += 500)
    await Model.bulkWrite(ops.slice(i, i + 500), { ordered: true });
  return result;
}
export async function syncCatalog({ categories, products }) {
  return {
    categories: await apply(Category, categories),
    products: await apply(Product, products),
  };
}
// Deletes what Git no longer needs. ask(summary) must return true.
export async function cleanCatalog({ categories, products }, ask) {
  const uploads = mongoose.connection.collection("productimages");
  const used = new Set(
    [...products.flatMap((p) => p.images), ...categories.map((c) => c.image)],
  );
  const photos = { path: { $nin: [...used] } };
  const gone = {
    slug: { $nin: products.map((p) => p.slug) },
    active: false,
    held: { $not: { $gt: 0 } }, // not while a payment is open
  };
  const empty = { slug: { $nin: categories.map((c) => c.slug) }, active: false };
  const summary = {
    photos: await uploads.countDocuments(photos),
    products: await Product.find(gone).distinct("name"),
    categories: await Category.find(empty).distinct("name"),
  };
  if (!summary.photos && !summary.products.length && !summary.categories.length)
    return { ...summary, done: false };
  if (!(await ask(summary))) return { ...summary, done: false };
  await uploads.deleteMany(photos);
  await Product.deleteMany(gone);
  await Category.deleteMany(empty);
  return { ...summary, done: true };
}

async function main(mode) {
  const catalog = loadCatalog();
  for (const w of catalog.warnings) console.warn("Note: " + w);
  if (catalog.errors.length) {
    console.error("The catalogue has " + catalog.errors.length + " problem(s):");
    for (const e of catalog.errors) console.error("- " + e);
    process.exitCode = 1;
    return;
  }
  console.log(
    "Catalogue OK: " + catalog.products.length + " products, " + catalog.categories.length + " categories.",
  );
  if (mode === "--check") return;
  // Preview deployments must not change the live store.
  if (mode === "--deploy" && process.env.VERCEL_ENV !== "production") {
    console.log("Not a production deploy, so the database was left alone.");
    return;
  }
  if (!process.env.MONGO_URI) throw Error("MONGO_URI is not set");
  await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 15000 });
  console.log("Database: " + mongoose.connection.name + " on " + mongoose.connection.host);
  await Promise.all([Product.init(), Category.init()]);
  if (mode === "--clean") {
    const r = await cleanCatalog(catalog, async (s) => {
      console.log("\nThis permanently deletes, with no way back:");
      console.log("- " + s.photos + " photo(s) uploaded through admin");
      console.log("- " + s.products.length + " hidden product(s): " + (s.products.join(", ") || "none"));
      console.log("- " + s.categories.length + " hidden category(ies): " + (s.categories.join(", ") || "none"));
      const rl = createInterface({ input: process.stdin, output: process.stdout });
      const answer = await rl.question("\nType DELETE to go ahead: ");
      rl.close();
      return answer.trim() === "DELETE";
    });
    console.log(r.done ? "Deleted." : "Nothing was deleted.");
    return;
  }
  const r = await syncCatalog(catalog);
  for (const [kind, x] of Object.entries(r)) {
    console.log(
      kind + ": " + x.added.length + " added, " + x.changed.length + " changed, " + x.hidden.length + " hidden",
    );
    for (const k of ["added", "changed", "hidden"])
      if (x[k].length)
        console.log("  " + k + ": " + x[k].slice(0, 50).join(", ") + (x[k].length > 50 ? "…" : ""));
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await main(process.argv[2]);
  } catch (e) {
    console.error("Catalogue not updated: " + e.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}
