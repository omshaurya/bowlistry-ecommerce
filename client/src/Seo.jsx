// Keeps <head> in step with the page during in-app navigation. The server renders the
// same tags for the first load (server/src/seo.js); both use shared/seo.js.
import { useEffect } from "react";
import { headTags, jsonLdText } from "../../shared/seo.js";

export function applySeo(meta) {
  document.title = meta.title;
  document.head.querySelectorAll("[data-seo]").forEach((el) => el.remove());
  const nodes = headTags(meta, location.origin).map(([tag, attrs]) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    return el;
  });
  for (const data of meta.jsonLd ?? []) {
    const el = document.createElement("script");
    el.type = "application/ld+json";
    el.textContent = jsonLdText(data);
    nodes.push(el);
  }
  for (const el of nodes) el.setAttribute("data-seo", "");
  document.head.append(...nodes);
}
// Pass null while data is loading; the route defaults set by Trail stay until then.
export function useSeo(meta) {
  const key = meta ? JSON.stringify(meta) : "";
  useEffect(() => {
    if (meta) applySeo(meta);
  }, [key]);
}
