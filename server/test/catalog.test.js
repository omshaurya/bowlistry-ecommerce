import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import test from "node:test";
import { loadCatalog } from "../src/catalog-file.js";
import { cleanCatalog, syncCatalog } from "../src/catalog-sync.js";
import { Category, Product, mongoose } from "../src/models.js";

test("the catalogue in this repository is valid", () => {
  const { errors, products } = loadCatalog();
  assert.deepEqual(errors, []);
  assert(products.length > 0);
});
const base = { category: "Home", price: 499, mrp: 799.5, description: "Text" };
function folder(products, photos = {}) {
  const root = mkdtempSync(join(tmpdir(), "catalog-")) + "/";
  mkdirSync(root + "catalog");
  writeFileSync(
    root + "catalog/categories.json",
    JSON.stringify([{ name: "Home", slug: "home", image: "/products/lamp/front.jpg" }]),
  );
  writeFileSync(
    root + "catalog/products.json",
    typeof products === "string" ? products : JSON.stringify(products),
  );
  for (const [slug, files] of Object.entries({ lamp: ["front.jpg"], ...photos })) {
    mkdirSync(root + "client/public/products/" + slug, { recursive: true });
    for (const f of files)
      writeFileSync(root + "client/public/products/" + slug + "/" + f, "x");
  }
  return root;
}
test("photos are found by folder, front first, and rupees become paise", () => {
  const { errors, products } = loadCatalog(
    folder([{ ...base, slug: "lamp", name: "Lamp" }], {
      lamp: ["2.png", "10.png", "detail.webp", "front.jpg", ".DS_Store"],
    }),
  );
  assert.deepEqual(errors, []);
  assert.deepEqual(
    products[0].images.map((x) => x.split("/").pop()),
    ["front.jpg", "detail.webp", "2.png", "10.png"],
  );
  assert.equal(products[0].price, 49900);
  assert.equal(products[0].mrp, 79950);
  assert.equal(products[0].stock, 0);
});
test("mistakes are reported in plain words", () => {
  const said = (products, photos) =>
    loadCatalog(folder(products, photos)).errors.join("\n");
  const lamp = { ...base, slug: "lamp", name: "Lamp" };
  assert.match(said("[{,]"), /products\.json: /);
  assert.match(said([lamp, lamp]), /"lamp" is used twice/);
  assert.match(said([{ ...lamp, category: "Garden" }]), /"Garden" is not in categories/);
  assert.match(said([{ ...lamp, mrp: 100 }]), /MRP cannot be less/);
  assert.match(said([{ ...lamp, prize: 5 }]), /prize/);
  assert.match(said([{ ...lamp, slug: "vase" }]), /add a photo in client\/public\/products\/vase/);
  assert.match(said([lamp], { lamp: ["front.jpg", "front (1).jpg"] }), /rename or remove "front \(1\)\.jpg"/);
  assert.match(said([{ ...lamp, images: ["/products/../x.jpg"] }]), /photo not found/);
});
const uri = process.env.TEST_DATABASE_URI;
test(
  "sync keeps stock, hides what left Git, and clean deletes only after a yes",
  { skip: !uri?.startsWith("mongodb://127.0.0.1:27027/") },
  async () => {
    const url = new URL(uri);
    url.pathname = "/bowlistry_catalog_" + randomBytes(6).toString("hex");
    await mongoose.connect(url.href);
    try {
      await Promise.all([Product.init(), Category.init()]);
      const lamp = { ...base, slug: "lamp", name: "Lamp", startingStock: 5 };
      const vase = { ...lamp, slug: "vase", name: "Vase" };
      const photos = { vase: ["a.jpg"] };
      const both = loadCatalog(folder([lamp, vase], photos));
      assert.deepEqual((await syncCatalog(both)).products.added, ["lamp", "vase"]);
      assert.equal((await Product.findOne({ slug: "lamp" })).stock, 5);
      await Product.updateOne({ slug: "lamp" }, { stock: 2, held: 1 });
      const again = await syncCatalog(both);
      assert.deepEqual(again.products, { added: [], changed: [], hidden: [] });

      const next = loadCatalog(folder([{ ...lamp, price: 399 }]));
      const r = await syncCatalog(next);
      assert.deepEqual(r.products, { added: [], changed: ["lamp"], hidden: ["vase"] });
      const p = await Product.findOne({ slug: "lamp" });
      assert.deepEqual([p.price, p.stock, p.held], [39900, 2, 1]);
      assert.equal((await Product.findOne({ slug: "vase" })).active, false);

      const uploads = mongoose.connection.collection("productimages");
      await uploads.insertOne({ path: "/products/vase/uuid.webp" });
      await cleanCatalog(next, async () => false);
      assert.equal(await uploads.countDocuments(), 1);
      assert.equal(await Product.countDocuments(), 2);
      let asked;
      await cleanCatalog(next, async (s) => ((asked = s), true));
      assert.deepEqual(asked, { photos: 1, products: ["Vase"], categories: [] });
      assert.equal(await uploads.countDocuments(), 0);
      assert.deepEqual(await Product.distinct("slug"), ["lamp"]);
      // Putting it back in Git brings it back.
      assert.deepEqual((await syncCatalog(both)).products.added, ["vase"]);
    } finally {
      await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
    }
  },
);
