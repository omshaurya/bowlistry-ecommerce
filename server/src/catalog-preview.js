// Use a dedicated loopback database even when the project's .env points to Atlas.
import { randomBytes } from "node:crypto";
import { access } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import express from "express";
import { decemberCatalog } from "./december-catalog.js";
import { mongoose, Product, Category } from "./models.js";

const origin = "http://127.0.0.1:4179";
const localUri =
  "mongodb://127.0.0.1:27027/bowlistry_catalog_dec26?directConnection=true";
Object.assign(process.env, {
  NODE_ENV: "development",
  MONGO_URI: localUri,
  PORT: "4179",
  APP_ORIGIN: origin,
  API_ORIGIN: origin,
  VERCEL: "",
  SMTP_HOST: "",
  GOOGLE_CLIENT_ID: "",
  GOOGLE_CLIENT_SECRET: "",
  APPLE_CLIENT_ID: "",
  PHONEPE_MODE: "test",
  PHONEPE_CLIENT_ID: "",
  PHONEPE_CLIENT_SECRET: "",
  ADMIN_USERNAME: "preview",
  ADMIN_PASSWORD: randomBytes(24).toString("hex"),
  ADMIN_EMAIL: "preview@example.invalid",
  JWT_SECRET: randomBytes(48).toString("hex"),
  DATA_ENCRYPTION_KEY: randomBytes(32).toString("hex"),
});

const { env } = await import("./config.js");
const { app, connect } = await import("./app.js");
const { renderPage } = await import("./seo.js");
const dist = fileURLToPath(new URL("../../client/dist/", import.meta.url));
const { categories, products } = decemberCatalog(env.GST_PERCENT);
await access(dist + "index.html");
for (const p of products)
  for (const image of p.images) await access(dist + image);

if (env.MONGO_URI !== localUri) throw Error("Preview requires local MongoDB");
await connect();
try {
  // Refresh catalogue fields only. Preserve identifiers, held units and local stock edits.
  for (const [Model, rows] of [
    [Category, categories],
    [Product, products],
  ]) {
    for (let start = 0; start < rows.length; start += 500) {
      await Model.bulkWrite(
        rows.slice(start, start + 500).map(({ stock, ...fields }) => ({
          updateOne: {
            filter: { slug: fields.slug },
            upsert: true,
            update: {
              $set: fields,
              ...(stock === undefined ? {} : { $setOnInsert: { stock } }),
            },
          },
        })),
      );
    }
    // This database is only for the preview, so entries that left the catalogue go too.
    await Model.deleteMany({ slug: { $nin: rows.map((r) => r.slug) } });
  }
} catch (error) {
  await mongoose.disconnect();
  throw error;
}

app.use(express.static(dist, { index: false }));
app.get("*", (req, res, next) => renderPage(req, res).catch(next));
const server = app.listen(env.PORT, "127.0.0.1", () => {
  console.log(
    `Bowlistry preview at ${origin}/shop — ${products.length} products in ${categories.length} categories`,
  );
});
for (const signal of ["SIGINT", "SIGTERM"])
  process.once(signal, () => server.close(() => mongoose.disconnect()));
