// Puts the December catalogue into catalog/*.json, ready to review, commit and push.
// npm run catalog:december -- --markup 150 --stock 10 [--dry-run]
import { readFileSync, writeFileSync } from "node:fs";
import { decemberCatalog } from "../server/src/december-catalog.js";
const root = new URL("../catalog/", import.meta.url);
const option = (name) => {
  const i = process.argv.indexOf("--" + name);
  return i < 0 ? NaN : Number(process.argv[i + 1]);
};
const markup = option("markup"),
  stock = option("stock");
if (!(markup >= 1) || !Number.isInteger(stock) || stock < 0) {
  console.error(
    "Usage: npm run catalog:december -- --markup <rupees added to your cost> --stock <units of each>\n" +
      "Prices round up to end in 99. Add --dry-run to see the result without changing files.",
  );
  process.exit(1);
}
const load = (f) => JSON.parse(readFileSync(new URL(f, root), "utf8"));
const added = decemberCatalog(18, Math.round(markup * 100));
const ours = new Set(added.products.map((p) => p.slug));
// Running it again replaces the December entries and leaves every other product alone.
const products = [
  ...load("products.json").filter((p) => !ours.has(p.slug)),
  ...added.products.map((p) => ({
    slug: p.slug,
    name: p.name,
    category: p.category,
    price: p.price / 100,
    mrp: p.mrp / 100,
    description: p.description.startsWith("Item code")
      ? p.name + " from our " + p.category + " range. " + p.description + "."
      : p.description + ".",
    images: p.images,
    startingStock: stock,
  })),
];
const current = load("categories.json");
const names = new Set(current.map((c) => c.name));
const categories = [
  ...current,
  ...added.categories
    .filter((c) => !names.has(c.name))
    .map(({ name, slug, image }) => ({ name, slug, image, active: true })),
];
const prices = added.products.map((p) => p.price / 100).sort((a, b) => a - b);
const at = (q) => "₹" + prices[Math.floor((prices.length - 1) * q)].toLocaleString("en-IN");
console.log(
  added.products.length + " December products in " + added.categories.length + " categories, " + stock + " units each.",
);
console.log("Prices: lowest " + at(0) + ", typical " + at(0.5) + ", highest " + at(1) + ".");
for (const p of added.products.slice(0, 5)) console.log("  ₹" + p.price / 100 + "  " + p.name);
if (process.argv.includes("--dry-run")) console.log("Dry run: no files were changed.");
else {
  // One product per line keeps this large file quick to open and easy to compare.
  const lines = (list) => "[\n" + list.map((x) => "  " + JSON.stringify(x)).join(",\n") + "\n]\n";
  writeFileSync(new URL("products.json", root), lines(products));
  writeFileSync(new URL("categories.json", root), lines(categories));
  console.log(
    "Saved. The shop will have " + products.length + " products. Now run: npm run catalog:check",
  );
}
