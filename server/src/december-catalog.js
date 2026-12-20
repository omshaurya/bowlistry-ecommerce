import groups from "../data/december-2026/products.json" with { type: "json" };
import { productSchema } from "./validate.js";

// Supplier amounts stay in this server-only file and the private price list.
// Work in paise, including for the 23 fractional supplier prices.
export function retailPaise(cost) {
  if (!Number.isSafeInteger(cost) || cost <= 0)
    throw Error("Invalid catalogue price");
  return Math.ceil((cost + 200000 + 100) / 10000) * 10000 - 100;
}

export const photoSet = new Map([
  [
    "23628",
    "A seated panda night light with a soft glow, black ears and a smiling face.",
  ],
  [
    "27031",
    "A 400 ml amber tumbler with a wide brown sleeve, a lid and a matching straw.",
  ],
  [
    "16153",
    "A compact folding umbrella with a burgundy canopy, matching handle and wrist loop.",
  ],
  [
    "24891",
    "A rounded copper storage jar with a hammered finish and a flower on the lid.",
  ],
  [
    "27046",
    "A slim olive laptop sleeve with short handles and a zip around the top.",
  ],
  [
    "5102",
    "A 900 ml push chopper with a teal bowl and a plunger built into the lid.",
  ],
  [
    "18460",
    "A miniature orange basketball that doubles as a pencil sharpener.",
  ],
  [
    "22995",
    "A black metal stand with a sloping back and two front supports for a phone or tablet.",
  ],
]);

const slugify = (s) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

export function decemberCatalog(gstRate) {
  const categories = [],
    products = [];
  const featured = [...photoSet.keys()];
  for (const group of groups) {
    const category = group.name;
    const first = products.length;
    for (const [
      categoryPosition,
      { sku, name, paise },
    ] of group.items.entries()) {
      const price = retailPaise(paise);
      const path = "/products/dec26/" + sku;
      const photos = photoSet.has(sku);
      const code = "Item code " + sku.toUpperCase();
      const product = productSchema.parse({
        slug: slugify(name) + "-" + sku,
        name,
        category,
        description: photos ? photoSet.get(sku) + " " + code : code,
        images: photos
          ? [path + "-studio.webp", path + "-scene.webp"]
          : [path + ".webp", path + "-details.webp"],
        price,
        // No comparison price or inventory is supplied in the catalogue.
        mrp: price,
        stock: 0,
        active: true,
        gstRate,
        featured: photos,
      });
      products.push({
        ...product,
        categoryPosition,
        position: photos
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
