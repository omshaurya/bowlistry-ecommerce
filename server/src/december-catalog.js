import { existsSync, readdirSync, readFileSync } from "node:fs";
import groups from "../data/december-2026/products.json" with { type: "json" };
import { productSchema } from "./validate.js";

// Supplier costs and the markup are private. They live in .local/, which Git ignores.
const PRIVATE = new URL(
  "../../.local/december-2026-supplier.json",
  import.meta.url,
);
export const hasCosts = existsSync(PRIVATE);
function privatePrices(markup) {
  if (!hasCosts)
    throw Error("Supplier costs are missing: .local/december-2026-supplier.json");
  const { markupPaise, groups } = JSON.parse(readFileSync(PRIVATE, "utf8"));
  return new Map(
    groups.flatMap((g) =>
      g.items.map((i) => [i.sku, retailPaise(i.paise, markup ?? markupPaise)]),
    ),
  );
}
// Rounds up to a whole-rupee price ending in 99. All amounts are in paise.
export function retailPaise(cost, markup) {
  if (![cost, markup].every(Number.isSafeInteger) || cost <= 0)
    throw Error("Invalid catalogue price");
  return Math.ceil((cost + markup + 100) / 10000) * 10000 - 100;
}

const featuredDescriptions = new Map([
  [
    "bowl818",
    "A seated panda night light with a soft glow, black ears and a smiling face.",
  ],
  [
    "bowl1322",
    "A 400 ml amber tumbler with a wide brown sleeve, a lid and a matching straw.",
  ],
  [
    "bowl1258",
    "A compact folding umbrella with a burgundy canopy, matching handle and wrist loop.",
  ],
  [
    "bowl85",
    "A rounded copper storage jar with a hammered finish and a flower on the lid.",
  ],
  [
    "bowl2891",
    "A slim olive laptop sleeve with short handles and a zip around the top.",
  ],
  [
    "bowl2875",
    "A 900 ml push chopper with a teal bowl and a plunger built into the lid.",
  ],
  [
    "bowl1465",
    "A miniature orange basketball that doubles as a pencil sharpener.",
  ],
  [
    "bowl1369",
    "A black metal stand with a sloping back and two front supports for a phone or tablet.",
  ],
]);

// Only switch a gallery when both approved files have been installed. Adding
// photos must not change the homepage selection or a product's sort order.
export function pairedPhotos(files) {
  const names = new Set(files);
  const complete = new Set();
  for (const file of names) {
    const sku = file.match(/^([a-z0-9]+)-studio\.webp$/)?.[1];
    if (sku && names.has(sku + "-scene.webp")) complete.add(sku);
  }
  return complete;
}

// Catalogue photos use Cloudflare R2 in production. Use the local folder
// when it exists (dev) and the manifest written by scripts/upload-dec26.mjs otherwise.
function photoFiles() {
  try {
    return readdirSync(
      new URL("../../client/public/products/dec26/", import.meta.url),
    );
  } catch {
    try {
      return JSON.parse(
        readFileSync(
          new URL("../data/december-2026/photos.json", import.meta.url),
          "utf8",
        ),
      );
    } catch {
      return [];
    }
  }
}

export const photoSet = pairedPhotos(photoFiles());

const slugify = (s) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

// markup: optional, in paise. The private file has the default.
export function decemberCatalog(gstRate, markup) {
  const categories = [],
    products = [],
    prices = privatePrices(markup);
  const featured = [...featuredDescriptions.keys()];
  for (const group of groups) {
    const category = group.name;
    const first = products.length;
    for (const [
      categoryPosition,
      { sku, name },
    ] of group.items.entries()) {
      const price = prices.get(sku);
      const path = "/products/dec26/" + sku;
      const photos = photoSet.has(sku);
      const description = featuredDescriptions.get(sku);
      const code = "Item code " + sku.toUpperCase();
      const product = productSchema.parse({
        slug: slugify(name) + "-" + sku,
        name,
        category,
        description: description ? description + " " + code : code,
        images: photos
          ? [path + "-studio.webp", path + "-scene.webp"]
          : [path + ".webp"],
        price,
        // No comparison price or inventory is supplied in the catalogue.
        mrp: price,
        stock: 0,
        active: true,
        gstRate,
        featured: featuredDescriptions.has(sku),
      });
      products.push({
        ...product,
        categoryPosition,
        position: product.featured
          ? featured.indexOf(sku)
          : featured.length +
            categoryPosition * groups.length +
            categories.length,
      });
    }
    const cover =
      products.slice(first).find((p) => p.featured) || products[first];
    categories.push({
      name: category,
      slug: slugify(category),
      image: cover.images[0],
      position: categories.length,
      active: true,
    });
  }
  return { categories, products };
}
