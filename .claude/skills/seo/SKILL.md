---
name: seo
description: Search engine optimization rules for the Bowlistry store (bowlistry.com). Use when adding or changing pages, routes, product or category data, titles, meta descriptions, canonical URLs, robots.txt, the sitemap, structured data (JSON-LD), images, internal links or page speed, when auditing SEO, or when a page is not indexed in Google Search Console.
---

# Bowlistry SEO

Bowlistry is a React single-page app (Vite) served by an Express API, deployed on Vercel at
https://bowlistry.com. Crawlers that do not run JavaScript only see what the server sends, so
every indexable URL must get its head tags and a readable text summary from the server, not
only from React.

## Where SEO lives in this codebase

| Concern | File |
|---|---|
| Titles, descriptions, canonical, robots and JSON-LD rules (one source, used by server and browser) | `shared/seo.js` |
| Server-rendered head and text summary for every HTML route | `server/src/seo.js`, mounted in `server/src/app.js` |
| Head updates during in-app navigation | `client/src/Seo.jsx` (`useSeo`), called from `Trail.jsx`, `Detail`, `Shop` |
| Static default head (dev server and fallback) | `client/index.html` between `<!--seo-->` and `<!--/seo-->` |
| Sitemap | `GET /sitemap.xml` in `server/src/app.js` |
| robots.txt | `client/public/robots.txt` |
| Vercel routing (HTML routes go through the function) | `vercel.json` |

When you change a rule, change it in `shared/seo.js` so the server and the browser agree.
Social profile links go in `SOCIAL` in `shared/seo.js` (`{ name, url }`); they then appear in
the footer and in the Organization structured data. On Vercel the build renames
`client/dist/index.html` to `app.html` so that `/` also reaches the server renderer, and
rendered pages are cached at the edge for 10 minutes (`s-maxage=600`).

## 1. Indexing comes first

- `robots.txt` must allow Googlebot and list `Sitemap: https://bowlistry.com/sitemap.xml`.
- Keep `Allow: /api/products` above `Disallow: /api/`. Google renders pages with JavaScript
  and must be able to fetch the public catalog API, or rendered product pages come out empty.
- Only private or duplicate pages get `noindex`: account, admin, cart, checkout, order pages,
  sign-in and sign-up pages, wishlist and search results. Never add `noindex` or an
  `X-Robots-Tag: noindex` header to a page that should rank. API responses send
  `X-Robots-Tag: noindex` so JSON never appears in results.
- Status codes: real pages return `200`. Unknown paths and missing or unpublished
  products and categories return `404` with `noindex` (no soft 404s). Never chain
  redirects: `http://` and `www.` should each reach `https://bowlistry.com/...` in one hop.

## 2. Every indexable page

- One unique `<title>`, 30 to 60 characters, primary keyword first, ending `| Bowlistry`.
- One meta description, 70 to 160 characters, written for a shopper: what it is, price or
  benefit, and India delivery. No keyword stuffing.
- `<link rel="canonical">` with the absolute `https://bowlistry.com` URL, no query string
  and no trailing slash. Filtered or sorted `/shop?...` views point to `/shop`.
- Exactly one `<h1>` that matches the page's topic.
- Open Graph and Twitter tags: `og:title`, `og:description`, `og:url`, `og:image` (absolute),
  `og:type` (`product` on product pages), `og:site_name`, `og:locale` `en_IN`.
- `<html lang="en-IN">`.

## 3. Structured data (JSON-LD)

- Home: `Organization` (name, url, logo, `sameAs` social profiles once real ones exist) and
  `WebSite`.
- Product pages: `Product` with `name`, `description`, `image[]`, `sku`, `category` and an
  `Offer` (`price` in rupees as a string such as `"1299.00"`, `priceCurrency` `INR`,
  `availability` from stock, `itemCondition` New, `url`), plus `BreadcrumbList` matching
  the visible breadcrumb.
- Category pages: `BreadcrumbList`.
- Never add `aggregateRating` or `review` unless the ratings come from real customer reviews
  stored in the database. Never add a return policy, warranty, brand or delivery time the
  store has not confirmed. Structured data must describe what is visible on the page.
- Escape `<` as `<` inside JSON-LD so product text cannot close the script tag.
- Check with Google's Rich Results Test after changing it.

## 4. Sitemap

- Include home, shop, info pages, every active category and every published product with
  `lastmod`, plus product images (`image:image`).
- Never include `noindex` pages, redirects or 404s.
- Submit it in Google Search Console and Bing Webmaster Tools.

## 5. Internal links

- Every indexable page must be reachable through plain `<a href>` links: categories from
  the footer and menu, products from category and shop pages.
- Use descriptive anchor text such as the product or category name, never "click here".
- Do not change a product or category slug once it is live. If one must change, add a
  single `301` redirect from the old URL.

## 6. Images and speed

- Meaningful images need descriptive `alt` text: product photos use the product name and
  view, such as "LED Ambient Strip, side view". Decorative images next to a text label use
  `alt=""`.
- Serve WebP, sized for how big they display. Give width and height (or a fixed aspect ratio)
  to prevent layout shift.
- The largest above-the-fold image loads eagerly with `fetchpriority="high"`; images further
  down use `loading="lazy"`.
- Keep the core web vitals in the "good" range: LCP under 2.5 s, INP under 200 ms,
  CLS under 0.1. Check with PageSpeed Insights on a mobile profile.

## 7. Content and authority

- Write product copy from verified supplier facts. Never invent materials, certifications,
  warranties, ratings, stock counts or "bestseller" claims. The seed data says
  "Supplier specification not yet verified": replace it with real specs, not guesses.
- Each product description should be unique and answer what it is, who it is for, size or
  compatibility, what is in the box, and care or safety notes.
- About and contact pages should show the real business: the people behind it, how to reach
  them, and links to real social profiles. Never invent bios, credentials or profile URLs.
  Ask the owner for them.
- Remove placeholder or "demo" wording from live pages before expecting them to rank.

## How to check a change

```bash
curl -s https://bowlistry.com/product/<slug> | grep -E "<title>|canonical|robots|ld\+json|<h1"
curl -s -o /dev/null -w "%{http_code}\n" https://bowlistry.com/no-such-page   # expect 404
```

Then use URL Inspection in Google Search Console (Test live URL, View tested page) to
confirm Google sees the rendered text, and submit the sitemap.
