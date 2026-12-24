// Server-rendered <head> and a plain-text page summary for every HTML route, so crawlers
// that do not run JavaScript (social previews, most AI crawlers) still see the real page.
// React replaces the summary inside #root as soon as the app starts.
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { mongoose, Product, Category, published } from "./models.js";
import { env } from "./config.js";
import {
  SITE,
  TAGLINE,
  PAGES,
  routeMeta,
  notFoundMeta,
  productMeta,
  categoryMeta,
  headTags,
  jsonLdText,
  rupees,
} from "../../shared/seo.js";

// On Vercel the build renames index.html to app.html so "/" reaches this function.
const shells = ["app.html", "index.html"].flatMap((f) => [
  fileURLToPath(new URL("../../client/dist/" + f, import.meta.url)),
  process.cwd() + "/client/dist/" + f,
]);
let shell;
const template = () => (shell ??= readFileSync(shells.find((f) => existsSync(f)), "utf8"));

const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
const attrs = (a) =>
  Object.entries(a)
    .map(([k, v]) => " " + k + '="' + esc(v) + '"')
    .join("");

export function renderHead(meta, origin) {
  return (
    "<title>" +
    esc(meta.title) +
    "</title>" +
    headTags(meta, origin)
      .map(([tag, a]) => "<" + tag + attrs(a) + " data-seo />")
      .join("") +
    (meta.jsonLd ?? [])
      .map((d) => '<script type="application/ld+json" data-seo>' + jsonLdText(d) + "</script>")
      .join("")
  );
}
export function inject(html, meta, body, origin) {
  return html
    .replace(/<!--seo-->[\s\S]*?<!--\/seo-->/, "<!--seo-->" + renderHead(meta, origin) + "<!--/seo-->")
    .replace('<div id="root"></div>', '<div id="root">' + body + "</div>");
}

const SUMMARY_FIELDS = "slug name category description price mrp stock images material warranty lifespan durability";
const link = (href, text) => '<a href="' + esc(href) + '">' + esc(text) + "</a>";
const productList = (list) =>
  "<ul>" +
  list.map((p) => "<li>" + link("/product/" + p.slug, p.name) + " – " + esc(rupees(p.price)) + "</li>").join("") +
  "</ul>";
const crumbs = (items) =>
  '<nav aria-label="Breadcrumb">' + items.map(([href, text]) => link(href, text)).join(" › ") + "</nav>";
const wrapSummary = (inner) => '<main class="seo-summary">' + inner + "</main>";

// Looks up products and categories for the path. Returns the final meta and summary HTML.
async function resolve(pathname, origin, meta) {
  const [root, slug] = pathname.split("/").filter(Boolean);
  const filter = await published();
  if (root === "product") {
    const p = await Product.findOne({ ...filter, slug }).select(SUMMARY_FIELDS).lean();
    if (!p) return { meta: notFoundMeta(), body: "" };
    const facts = [
      ["Price", rupees(p.price) + (p.mrp > p.price ? " (MRP " + rupees(p.mrp) + ")" : "")],
      ["Availability", p.stock > 0 ? "In stock" : "Out of stock"],
      ["Collection", p.category],
      ["Material", p.material],
      ["Warranty", p.warranty],
    ].filter(([, v]) => v);
    return {
      meta: productMeta(p, origin),
      body: wrapSummary(
        crumbs([["/", "Home"], ["/shop", "Shop"]]) +
          "<h1>" + esc(p.name) + "</h1>" +
          "<p>" + esc(p.description) + "</p>" +
          "<dl>" + facts.map(([k, v]) => "<dt>" + esc(k) + "</dt><dd>" + esc(v) + "</dd>").join("") + "</dl>" +
          (p.durability?.length ? "<ul>" + p.durability.map((d) => "<li>" + esc(d) + "</li>").join("") + "</ul>" : ""),
      ),
    };
  }
  if (root === "category") {
    const c = await Category.findOne({ slug, active: true }).lean();
    if (!c) return { meta: notFoundMeta(), body: "" };
    const meta = categoryMeta(c, origin);
    const list = await Product.find({ ...filter, category: c.name }).sort({ categoryPosition: 1, position: 1 }).select(SUMMARY_FIELDS).lean();
    return {
      meta,
      body: wrapSummary(
        crumbs([["/", "Home"], ["/shop", "Shop"]]) +
          "<h1>" + esc(c.name) + "</h1><p>" + esc(meta.description) + "</p>" + productList(list),
      ),
    };
  }
  const categories = await Category.find({ active: true }).sort({ position: 1 }).select("name slug").lean();
  const collections =
    "<h2>Collections</h2><ul>" + categories.map((c) => "<li>" + link("/category/" + c.slug, c.name) + "</li>").join("") + "</ul>";
  if (!root || root === "shop" || root === "viral") {
    const list = await Product.find(
      root === "shop" ? filter : { ...filter, [root ? "viral" : "featured"]: true },
    )
      .sort({ position: 1 })
      .limit(root === "shop" ? 200 : 48)
      .select(SUMMARY_FIELDS)
      .lean();
    return {
      meta,
      body: wrapSummary(
        "<h1>" + esc(root ? { shop: "Shop all products", viral: "Viral products" }[root] : SITE + " – " + TAGLINE) + "</h1><p>" + esc(meta.description) + "</p>" +
          collections + "<h2>" + (root ? { shop: "All products", viral: "Our picks" }[root] : "Featured finds") + "</h2>" + productList(list),
      ),
    };
  }
  return { meta, body: wrapSummary("<h1>" + esc(meta.title.replace(/ \| .*$/, "")) + "</h1><p>" + esc(meta.description) + "</p>" + collections) };
}

export async function renderPage(req, res) {
  const origin = env.APP_ORIGIN;
  let meta = routeMeta(req.path, origin);
  let body = "";
  let degraded = false;
  const [root] = req.path.split("/").filter(Boolean);
  if (meta.status !== 404 && meta.robots.startsWith("index") && (root === undefined || PAGES[root] || root === "product" || root === "category")) {
    try {
      if (mongoose.connection.readyState !== 1) throw Error("Database not connected");
      ({ meta, body } = await resolve(req.path, origin, meta));
    } catch {
      degraded = true; // Serve the page with default tags rather than failing it.
    }
  }
  res
    .status(meta.status ?? 200)
    .type("html")
    .set(
      "Cache-Control",
      degraded || meta.status
        ? "public, max-age=0, s-maxage=60"
        : "public, max-age=0, s-maxage=600, stale-while-revalidate=86400",
    )
    .send(inject(template(), meta, body, origin));
}
