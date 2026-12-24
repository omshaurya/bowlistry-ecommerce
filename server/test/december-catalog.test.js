import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import test from "node:test";
import groups from "../data/december-2026/products.json" with { type: "json" };
import {
  decemberCatalog,
  hasCosts,
  pairedPhotos,
  retailPaise,
} from "../src/december-catalog.js";

test("only complete studio and scene pairs replace the supplier gallery", () => {
  const files = [
    "0048-studio.webp",
    "0048-scene.webp",
    "5358a-studio.webp",
    "6151-scene.webp",
    "6151.webp",
    "6151-details.webp",
  ];
  assert.deepEqual([...pairedPhotos(files)], ["0048"]);
  assert.deepEqual(
    [...pairedPhotos([...files, "5358a-scene.webp"])],
    ["0048", "5358a"],
  );
});

test("catalogue markup rounds up to 99 including exact boundaries and paise", () => {
  assert.equal(retailPaise(13400, 50000), 69900);
  assert.equal(retailPaise(9900, 50000), 59900);
  assert.equal(retailPaise(9901, 50000), 69900);
  assert.equal(retailPaise(147, 50000), 59900);
  assert.throws(() => retailPaise(undefined, 50000));
  assert.throws(() => retailPaise(100));
});

test("supplier costs never enter Git", () => {
  for (const g of groups) {
    assert.deepEqual(Object.keys(g), ["name", "items"]);
    for (const i of g.items) assert.deepEqual(Object.keys(i), ["sku", "name"]);
  }
});

test("December galleries show an AI pair or the supplier photo alone, without text cards", { skip: !hasCosts }, () => {
  const { products, categories } = decemberCatalog(18);
  const items = groups.flatMap((group) => group.items);
  const assets = new Set(
    readdirSync(
      new URL("../../client/public/products/dec26/", import.meta.url),
    ),
  );
  assert(![...assets].some((file) => file.endsWith("-details.webp")));
  assert.equal(new Set(categories.map((c) => c.slug)).size, 57);
  assert.equal(new Set(items.map((p) => p.sku)).size, 4277);
  assert.equal(new Set(products.map((p) => p.slug)).size, 4277);
  assert.equal(new Set(products.map((p) => p.position)).size, 4277);
  assert.equal(products.filter((p) => p.featured).length, 8);
  const gallery = new Set();
  for (const [i, p] of products.entries()) {
    const { sku } = items[i];
    assert(p.slug.endsWith("-" + sku));
    assert.equal(p.price % 10000, 9900);
    assert.equal(p.mrp, p.price);
    assert.equal(p.stock, 0);
    assert(!("paise" in p));
    const path = "/products/dec26/" + sku;
    const hasPair =
      assets.has(sku + "-studio.webp") && assets.has(sku + "-scene.webp");
    assert.deepEqual(
      p.images,
      hasPair
        ? [path + "-studio.webp", path + "-scene.webp"]
        : [path + ".webp"],
    );
    for (const image of p.images) {
      assert(assets.has(image.split("/").pop()), image);
      gallery.add(image);
    }
  }
  assert.equal(gallery.size, products.length + pairedPhotos(assets).size);
  for (const category of categories) assert(gallery.has(category.image));
});
