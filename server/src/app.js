import { lookup } from "./postal.js";
import { cart } from "./cart.js";
import { Product, Category, published } from "./models.js";
import { z } from "zod";
import express from "express";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";
import mongoSanitize from "express-mongo-sanitize";
import hpp from "hpp";
import rateLimit from "express-rate-limit";
import pino from "pino";
import pinoHttp from "pino-http";
import { fileURLToPath } from "node:url";
import { env, prod } from "./config.js";
import {
  mongoose,
  User,
  Order,
  Refresh,
  Token,
  OAuth,
  Mail,
  CodProof,
  CodCounter,
} from "./models.js";
import { auth } from "./auth.js";
import { orders, webhook, expireReservations } from "./orders.js";
import { catalog } from "./catalog.js";
import { management } from "./admin.js";
import { csrf, requireUser, userView } from "./security.js";
import { wrap, assert } from "./core.js";
import { workMail, sendContact } from "./mail.js";
import { queueWeeklyReport } from "./report.js";
import { serverless } from "./config.js";
import { timingSafeEqual } from "node:crypto";
import { renderPage } from "./seo.js";
import { PAGES } from "../../shared/seo.js";
export const app = express();
export const log = pino({
  redact: [
    "req.headers.authorization",
    "req.headers.cookie",
    'res.headers["set-cookie"]',
    "req.body",
    "err.stack",
  ],
});
app.disable("x-powered-by");
if (prod) app.set("trust proxy", env.TRUST_PROXY);
app.use(
  pinoHttp({
    logger: log,
    serializers: {
      req: (r) => ({ id: r.id, method: r.method }),
      res: (r) => ({ statusCode: r.statusCode }),
    },
  }),
);
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: [
          "'self'",
          "https://accounts.google.com/gsi/client",
          "https://www.googletagmanager.com",
        ],
        styleSrc: [
          "'self'",
          "https://accounts.google.com/gsi/style",
          "'unsafe-inline'",
        ],
        imgSrc: [
          "'self'",
          "data:",
          "https://res.cloudinary.com",
          "https://www.googletagmanager.com",
          "https://*.google-analytics.com",
        ],
        connectSrc: [
          "https://accounts.google.com",
          "'self'",
          "https://*.google-analytics.com",
          "https://*.analytics.google.com",
          "https://www.googletagmanager.com",
        ],
        frameSrc: ["https://accounts.google.com"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
      },
    },
    strictTransportSecurity: prod
      ? { maxAge: 31536000, includeSubDomains: true }
      : false,
    crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" },
    crossOriginEmbedderPolicy: false,
  }),
);
// Emails are read on other sites (webmail), which may load these pictures.
app.use(["/email", "/products"], (req, res, next) => {
  res.set("Cross-Origin-Resource-Policy", "cross-origin");
  next();
});
app.use(
  "/api",
  cors({
    origin: env.APP_ORIGIN,
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
    allowedHeaders: ["Content-Type", "Authorization", "X-CSRF-Token"],
  }),
);
app.use(
  "/api",
  rateLimit({
    windowMs: 60000,
    limit: 150,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { error: "Too many requests" },
  }),
);
app.post(
  ["/api/phonepe/webhook", "/api/payments/webhook"],
  express.raw({ type: "application/json", limit: "256kb" }),
  webhook,
);
// A complete ordering of 4,277 product IDs takes about 116 KB.
app.post("/api/admin/positions", express.json({ limit: "180kb" }));
app.use(express.json({ limit: "100kb" }));
app.use(express.urlencoded({ extended: false, limit: "20kb" }));
app.use(cookieParser());
app.use(mongoSanitize());
app.use(hpp());
app.use("/api", (req, res, next) => {
  res.set("Cache-Control", "no-store");
  res.set("X-Robots-Tag", "noindex"); // JSON responses never belong in search results
  if (req.path === "/auth/oauth/apple/callback" && req.method === "POST")
    return next();
  return csrf(req, res, next);
});
app.get("/api/pincode/:pin", lookup);
app.use("/api/cart", cart);
app.use("/api/auth", auth);
app.use("/api/products", catalog);
app.use("/api/orders", orders);
app.use("/api/admin", management);
app.post(
  "/api/contact",
  // Each message is an email, so a flood here could use up the mail limit that orders need.
  rateLimit({
    windowMs: 15 * 60000,
    limit: 5,
    message: { error: "Too many messages. Please try again in 15 minutes." },
  }),
  async (req, res) => {
    try {
      const d = z
        .object({
          email: z.string().email().max(254),
          message: z.string().trim().min(5).max(2000),
        })
        .safeParse(req.body);
      if (!d.success)
        return res.status(400).json({ error: "Check your email and message" });
      await sendContact(d.data);
      res.json({ ok: true });
    } catch (e) {
      // Nothing is saved, so the customer must know that it did not arrive.
      log.error({ code: String(e.code ?? "SMTP") }, "Contact message not sent");
      res.status(502).json({
        error:
          "Your message could not be sent. Please try again in a few minutes.",
      });
    }
  },
);
app.get("/api/health", (req, res) =>
  res.json({ ok: mongoose.connection.readyState === 1 }),
);
// Vercel Cron calls this with "Authorization: Bearer <CRON_SECRET>" as a safety net for the
// background work that a long-running server would do on its own timer.
app.get(
  "/api/cron/work",
  wrap(async (req, res) => {
    const expected = Buffer.from("Bearer " + (env.CRON_SECRET || ""));
    const given = Buffer.from(req.get("authorization") ?? "");
    assert(
      env.CRON_SECRET &&
        given.length === expected.length &&
        timingSafeEqual(given, expected),
      401,
      "Unauthorized",
    );
    await work();
    res.json({ ok: true });
  }),
);
app.get(
  "/api/privacy/export",
  requireUser,
  wrap(async (req, res) =>
    res.json({
      profile: userView(req.user),
      orders: await Order.find({ user: req.user._id }).select(
        "-idempotencyKey",
      ),
    }),
  ),
);
app.delete(
  "/api/privacy/account",
  requireUser,
  wrap(async (req, res) => {
    assert(
      req.user.role !== "admin",
      403,
      "Admin accounts require manual deletion",
    );
    const uid = req.user._id;
    assert(
      !(await Order.exists({
        user: uid,
        status: {
          $in: [
            "creating",
            "pending",
            "confirmed",
            "shipped",
            "payment_review",
          ],
        },
      })),
      409,
      "Resolve open orders first",
    );
    await mongoose.connection.transaction(async (session) => {
      await Refresh.deleteMany({ user: uid }, { session });
      await Token.deleteMany({ user: uid }, { session });
      await CodProof.deleteMany({ user: uid }, { session });
      await CodCounter.deleteMany({ user: uid }, { session });
      await Mail.deleteMany(
        { to: req.user.email, status: { $ne: "sent" } },
        { session },
      );
      await User.deleteOne({ _id: uid }, { session });
    });
    res.json({
      ok: true,
      message:
        "Profile deleted; transaction records retained for statutory accounting.",
    });
  }),
);
app.use("/api", (req, res) => res.status(404).json({ error: "Not found" }));
const xml = (s) =>
  String(s).replace(/[<>&'"]/g, (c) => "&#" + c.charCodeAt(0) + ";");
let sitemapCache = { body: "", expires: 0 };
app.get(
  "/sitemap.xml",
  wrap(async (req, res) => {
    if (sitemapCache.expires < Date.now()) {
      const filter = await published();
      const [products, categories] = await Promise.all([
        Product.find(filter).select("slug updatedAt images").lean(),
        Category.find({ active: true }).select("slug updatedAt").lean(),
      ]);
      const pages = [
        "/",
        "/shop",
        "/offers",
        "/viral",
        "/journal",
        "/about",
        "/contact",
        "/faq",
        "/shipping",
        "/returns",
        "/privacy",
        "/terms",
      ].map((p) => ({ loc: p }));
      const urls = [
        ...pages,
        ...categories.map((c) => ({
          loc: "/category/" + c.slug,
          lastmod: c.updatedAt?.toISOString().slice(0, 10),
        })),
        ...products.map((p) => ({
          loc: "/product/" + p.slug,
          lastmod: p.updatedAt?.toISOString().slice(0, 10),
          images: (p.images ?? []).map((i) =>
            /^https?:/.test(i) ? i : env.APP_ORIGIN + i,
          ),
        })),
      ];
      sitemapCache = {
        expires: Date.now() + 3600000,
        body:
          '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n' +
          urls
            .map(
              (u) =>
                "<url><loc>" +
                xml(env.APP_ORIGIN + u.loc) +
                "</loc>" +
                (u.lastmod ? "<lastmod>" + u.lastmod + "</lastmod>" : "") +
                (u.images ?? [])
                  .map(
                    (i) =>
                      "<image:image><image:loc>" +
                      xml(i) +
                      "</image:loc></image:image>",
                  )
                  .join("") +
                "</url>",
            )
            .join("\n") +
          "\n</urlset>\n",
      };
    }
    res.type("application/xml").set("Cache-Control", "public, max-age=3600");
    res.send(sitemapCache.body);
  }),
);
// /llms.txt: a short Markdown guide to the store for AI assistants (a proposed format, built like the sitemap).
let llmsCache = { body: "", expires: 0 };
app.get(
  "/llms.txt",
  wrap(async (req, res) => {
    if (llmsCache.expires < Date.now()) {
      const o = env.APP_ORIGIN;
      const inr = (paise) =>
        "₹" + (paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 });
      const md = (t) => String(t).replace(/[[\]\n\r]/g, " ").trim();
      const filter = await published();
      const [categories, products] = await Promise.all([
        Category.find({ active: true }).sort({ position: 1 }).select("name slug").lean(),
        Product.find(filter)
          .sort({ featured: -1, position: 1 })
          .limit(60)
          .select("name slug price stock category")
          .lean(),
      ]);
      const page = (path, name) =>
        "- [" + name + "](" + o + "/" + path + "): " + PAGES[path].description;
      llmsCache = {
        expires: Date.now() + 3600000,
        body:
          "# Bowlistry\n\n" +
          "> Bowlistry (" + o.replace(/^https?:\/\//, "") + ") is an online shopping store in India for curated everyday essentials" +
          (categories.length
            ? " in " + new Intl.ListFormat("en-IN").format(categories.map((c) => md(c.name)))
            : "") +
          ". Prices are in Indian rupees, with secure checkout and delivery across India. Delivery is free on orders from " +
          inr(env.FREE_SHIPPING_PAISE) + ".\n\n" +
          "Bowlistry sells products online. It does not offer PG, hostel or rental accommodation.\n\n" +
          "## Collections\n\n" +
          categories.map((c) => "- [" + md(c.name) + "](" + o + "/category/" + c.slug + ")").join("\n") +
          "\n\n## Products\n\n" +
          products
            .map(
              (p) =>
                "- [" + md(p.name) + "](" + o + "/product/" + p.slug + "): " + inr(p.price) +
                (p.category ? ", " + md(p.category) : "") +
                (p.stock > 0 ? ", in stock" : ", out of stock"),
            )
            .join("\n") +
          "\n\n## Help and policies\n\n" +
          [
            ["shop", "Shop all products"],
            ["offers", "Offers"],
            ["viral", "Viral products"],
            ["about", "About Bowlistry"],
            ["faq", "FAQ"],
            ["shipping", "Shipping and delivery"],
            ["returns", "Returns and refunds"],
            ["contact", "Contact"],
            ["terms", "Terms of use"],
            ["privacy", "Privacy and cookies"],
          ]
            .map(([path, name]) => page(path, name))
            .join("\n") +
          "\n\n## Optional\n\n- [Sitemap](" + o + "/sitemap.xml)\n",
      };
    }
    res.type("text/markdown; charset=utf-8").set("Cache-Control", "public, max-age=3600");
    res.send(llmsCache.body);
  }),
);
// Product photos are files from Git. Vercel serves them itself; other hosts use this.
app.use(
  "/products",
  express.static(
    fileURLToPath(new URL("../../client/public/products/", import.meta.url)),
    { index: false },
  ),
  (req, res) => res.status(404).end(),
);
// Pages: in production every HTML route gets server-rendered SEO tags and a text summary.
if (prod || serverless) {
  if (!serverless) {
    const path = fileURLToPath(new URL("../../client/dist", import.meta.url));
    app.use(express.static(path, { maxAge: "1d", index: false }));
  }
  app.get("*", wrap(renderPage));
}
app.use((err, req, res, next) => {
  const code =
    err.status ?? (err.code === 11000 ? 409 : 500);
  if (code >= 500)
    log.error(
      { code: err.code ?? "internal", requestId: req.id },
      "Request failed",
    );
  res
    .status(code >= 400 && code < 600 ? code : 500)
    .json({
      error:
        code >= 500
          ? "An unexpected error occurred"
          : code === 409 && err.code === 11000
            ? "Record already exists"
            : code === 413
              ? "File too large"
              : err.message,
    });
});
// One shared connection per process; serverless instances reuse it between requests.
let connecting;
export function connect() {
  connecting ??= (async () => {
    await mongoose.connect(env.MONGO_URI, { serverSelectionTimeoutMS: 10000 });
    await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
  })().catch((e) => {
    connecting = undefined;
    throw e;
  });
  return connecting;
}
// Sends queued email and settles or releases unfinished orders.
let busy = false,
  again = false;
export async function work() {
  // New mail may have been queued since the current run looked, so it runs once more.
  if (busy) {
    again = true;
    return;
  }
  busy = true;
  try {
    do {
      again = false;
      await queueWeeklyReport();
      await Promise.all([workMail(), expireReservations()]);
    } while (again);
  } catch {
    log.error("Background worker failed");
  } finally {
    busy = false;
  }
}
