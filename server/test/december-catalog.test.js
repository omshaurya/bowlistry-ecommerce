import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import test from "node:test";
import groups from "../data/december-2026/products.json" with { type: "json" };
import { decemberCatalog, retailPaise } from "../src/december-catalog.js";

test("catalogue markup rounds up to 99 including exact boundaries and paise", () => {
  assert.equal(retailPaise(13400), 219900);
  assert.equal(retailPaise(44800), 249900);
  assert.equal(retailPaise(9900), 209900);
  assert.equal(retailPaise(9901), 219900);
  assert.equal(retailPaise(147), 209900);
  assert.throws(() => retailPaise(undefined));
});

test("December catalogue has one product per code and two local images per listing", () => {
  const { products, categories } = decemberCatalog(18);
  const items = groups.flatMap((group) => group.items);
  const assets = new Set(
    readdirSync(
      new URL("../../client/public/products/dec26/", import.meta.url),
    ),
  );
  assert.equal(new Set(categories.map((c) => c.slug)).size, 57);
  assert.equal(new Set(items.map((p) => p.sku)).size, 4277);
  assert.equal(new Set(products.map((p) => p.slug)).size, 4277);
  assert.equal(new Set(products.map((p) => p.position)).size, 4277);
  assert.equal(products.filter((p) => p.featured).length, 8);
  const gallery = new Set();
  for (const [i, p] of products.entries()) {
    const { sku, paise } = items[i];
    assert(p.slug.endsWith("-" + sku));
    assert(p.price - paise >= 200000 && p.price - paise < 210000);
    assert.equal(p.price % 10000, 9900);
    assert.equal(p.mrp, p.price);
    assert.equal(p.stock, 0);
    assert(!("paise" in p));
    assert.equal(p.images.length, 2);
    for (const image of p.images) {
      assert(assets.has(image.split("/").pop()), image);
      gallery.add(image);
    }
  }
  assert.equal(gallery.size, 8554);
  for (const category of categories) assert(gallery.has(category.image));
});
