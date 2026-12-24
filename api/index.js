// Vercel serverless entry: Vercel routes /api/*, /sitemap.xml, missing /products/* images and
// every page URL here (see vercel.json). Pages get server-rendered SEO tags (server/src/seo.js);
// assets are served by Vercel directly from client/dist.
import { waitUntil } from "@vercel/functions";
import { app, connect, work } from "../server/src/app.js";
// Vercel appends the rewrite's path segments to the query string (see vercel.json).
// Strict query validation would reject them, so drop them before Express parses the URL.
const added = ["vercelPath", "vercelFolder", "vercelFile"];
export function stripRewriteParams(url) {
  const q = url.indexOf("?");
  if (q < 0) return url;
  const params = new URLSearchParams(url.slice(q + 1));
  if (!added.some((k) => params.has(k))) return url;
  for (const k of added) params.delete(k);
  const rest = params.toString();
  return url.slice(0, q) + (rest ? "?" + rest : "");
}
let last = 0;
export default async function handler(req, res) {
  req.url = stripRewriteParams(req.url);
  try {
    await connect();
  } catch {
    // Pages still load with default tags; only the API reports the outage.
    if (!req.url.startsWith("/api/") && req.url !== "/sitemap.xml") return app(req, res);
    res.statusCode = 503;
    res.setHeader("Content-Type", "application/json");
    return res.end('{"error":"Service temporarily unavailable"}');
  }
  // No long-running timer on Vercel: send queued email and release expired stock
  // after responses, at most every 5 seconds per instance.
  // A request that places an order sets res.locals.work, so its email never waits.
  const due = Date.now() - last >= 5000;
  if (due) last = Date.now();
  waitUntil(
    new Promise((done) => res.once("close", done)).then(() => {
      if (due || res.locals?.work) return work();
    }),
  );
  return app(req, res);
}
