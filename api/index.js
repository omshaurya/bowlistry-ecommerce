// Vercel serverless entry: Vercel routes /api/*, /sitemap.xml and uploaded /products/* images here
// (see vercel.json). Static pages and assets are served by Vercel directly from client/dist.
import { waitUntil } from "@vercel/functions";
import { app, connect, work } from "../server/src/app.js";
let last = 0;
export default async function handler(req, res) {
  try {
    await connect();
  } catch {
    res.statusCode = 503;
    res.setHeader("Content-Type", "application/json");
    return res.end('{"error":"Service temporarily unavailable"}');
  }
  // No long-running timer on Vercel: send queued email and release expired stock
  // after responses, at most every 5 seconds per instance.
  if (Date.now() - last >= 5000) {
    last = Date.now();
    waitUntil(new Promise((done) => res.once("close", done)).then(work));
  }
  return app(req, res);
}
