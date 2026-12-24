// SEO rules shared by the server (server/src/seo.js renders <head> for crawlers)
// and the browser (client/src/Seo.jsx updates it during in-app navigation).
// See .claude/skills/seo/SKILL.md for the guidelines behind these rules.

export const SITE = "Bowlistry";
export const TAGLINE = "Everyday essentials. Extraordinary finds.";
// Real public profile URLs (Instagram, Facebook, X, LinkedIn). They feed the footer and
// Organization structured data. Leave empty until the owner confirms each one.
export const SOCIAL = [];

const INDEX = "index, follow, max-image-preview:large";
const NOINDEX = "noindex, follow";
const DEFAULT_IMAGE = "/og-image.jpg";

// Public pages worth ranking: title (30–60 chars) and description (70–160 chars).
export const PAGES = {
  "": {
    title: "Bowlistry | Online Store for Everyday Essentials in India",
    description:
      "Bowlistry is an online store in India for curated health, beauty, lifestyle, accessories, toys & games and tech essentials. Free delivery from ₹999.",
  },
  shop: {
    title: "Shop All Products | Bowlistry",
    description:
      "Browse every Bowlistry find across health, beauty, lifestyle, accessories, toys & games and tech. Compare prices and order with delivery across India.",
  },
  offers: {
    title: "Offers & Discounts on In-Stock Finds | Bowlistry",
    description:
      "Compare the current discounts on in-stock products across all six Bowlistry collections, from beauty tools to tech gadgets.",
  },
  viral: {
    title: "Viral Products & Scroll-Stopping Finds | Bowlistry",
    description:
      "See the scroll-stopping finds picked by Bowlistry, from mini projectors to clever home gadgets, with delivery across India.",
  },
  journal: {
    title: "Bowlistry Journal: Ideas for Home, Travel & Play",
    description:
      "Practical ideas for home, travel and play from the Bowlistry journal, with the products that make each idea easier.",
  },
  about: {
    title: "About Bowlistry | Curated Everyday Finds for India",
    description:
      "Meet Bowlistry: six collections of practical, curated products for Indian homes, from personal care and accessories to tech and toys.",
  },
  contact: {
    title: "Contact Bowlistry | Help With Products & Orders",
    description:
      "Send the Bowlistry team a question about a product or an order. Include your order reference for a faster answer.",
  },
  faq: {
    title: "FAQ: Coupons, Delivery & Accounts | Bowlistry",
    description:
      "Answers to common questions about Bowlistry coupons, delivery across India, payments and your account.",
  },
  shipping: {
    title: "Shipping & Delivery Across India | Bowlistry",
    description:
      "Delivery charges, free-shipping threshold and PIN code requirements for Bowlistry orders shipped across India.",
  },
  returns: {
    title: "Returns & Refunds | Bowlistry",
    description:
      "What to do if an order arrives damaged, incomplete or different from what you ordered, and how Bowlistry handles refunds.",
  },
  terms: {
    title: "Terms of Use | Bowlistry",
    description:
      "The conditions for using bowlistry.com and placing an order: prices, stock checks, coupons and account security.",
  },
  privacy: {
    title: "Privacy & Cookies | Bowlistry",
    description:
      "How Bowlistry handles your account information, orders, cookies and shopping preferences, and how to export or delete your data.",
  },
};
// Pages that exist but must stay out of search results.
const PRIVATE = new Set(
  "search cart checkout wishlist order account admin login register forgot reset verify forgot-password".split(
    " ",
  ),
);
const DYNAMIC = new Set(["product", "category"]);

export const clip = (text, max) => {
  const s = String(text ?? "")
    .replace(/\s+/g, " ")
    .trim();
  if (s.length <= max) return s;
  let cut = s.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  if (space > max * 0.6) cut = cut.slice(0, space);
  return cut.replace(/[\s,.;:–-]+$/, "") + "…";
};
export const rupees = (paise) =>
  "₹" + (Number(paise) / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const abs = (origin, path) => (/^https?:\/\//.test(path) ? path : origin + path);
const withBrand = (name, suffix) =>
  (name + suffix + " | " + SITE).length <= 60 ? name + suffix + " | " + SITE : name + " | " + SITE;

// OnlineStore is the most specific schema.org type for Bowlistry (a kind of Organization).
export const organizationLd = (origin) => ({
  "@context": "https://schema.org",
  "@type": "OnlineStore",
  "@id": origin + "/#organization",
  name: SITE,
  alternateName: ["Bowlistry Store", "bowlistry.com"],
  url: origin + "/",
  logo: origin + "/brand-logo.png",
  image: origin + "/og-image.jpg",
  slogan: TAGLINE,
  description:
    "Bowlistry is an online store in India selling curated everyday essentials across health, beauty, lifestyle, accessories, toys & games and tech, with delivery across India.",
  areaServed: { "@type": "Country", name: "India" },
  ...(SOCIAL.length ? { sameAs: SOCIAL.map((s) => s.url) } : {}),
});
export const websiteLd = (origin) => ({
  "@context": "https://schema.org",
  "@type": "WebSite",
  "@id": origin + "/#website",
  name: SITE,
  url: origin + "/",
  inLanguage: "en-IN",
  publisher: { "@id": origin + "/#organization" },
});
export const breadcrumbLd = (origin, items) => ({
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: items.map(([name, path], i) => ({
    "@type": "ListItem",
    position: i + 1,
    name,
    item: origin + path,
  })),
});

// Meta for any path before product or category data is known. `label` is the visible
// page name (the breadcrumb text) used for private pages.
export function routeMeta(pathname, origin, label = "") {
  const parts = pathname.split("/").filter(Boolean);
  const root = parts[0] ?? "";
  const path = "/" + parts.join("/");
  if (!root || (PAGES[root] && parts.length === 1)) {
    const page = PAGES[root];
    return {
      ...page,
      path,
      robots: INDEX,
      image: DEFAULT_IMAGE,
      type: "website",
      jsonLd: root ? [] : [organizationLd(origin), websiteLd(origin)],
    };
  }
  if (PRIVATE.has(root))
    return {
      title: (label || root[0].toUpperCase() + root.slice(1).replace(/-/g, " ")) + " | " + SITE,
      description: PAGES[""].description,
      robots: NOINDEX,
      image: DEFAULT_IMAGE,
      type: "website",
      jsonLd: [],
    };
  if (DYNAMIC.has(root) && parts.length === 2)
    return {
      title: (label || parts[1].replace(/-/g, " ")) + " | " + SITE,
      description: PAGES.shop.description,
      path,
      robots: INDEX,
      image: DEFAULT_IMAGE,
      type: "website",
      jsonLd: [],
    };
  return notFoundMeta();
}
export const notFoundMeta = () => ({
  title: "Page not found | " + SITE,
  description: "This page does not exist. Browse the Bowlistry collection instead.",
  robots: NOINDEX,
  image: DEFAULT_IMAGE,
  type: "website",
  jsonLd: [],
  status: 404,
});

export function productMeta(p, origin) {
  const path = "/product/" + p.slug;
  const images = (p.images?.length ? p.images : [DEFAULT_IMAGE]).map((i) => abs(origin, i));
  const was = p.mrp > p.price ? " (MRP " + rupees(p.mrp) + ")" : "";
  return {
    title: withBrand(p.name, " – Buy Online in India"),
    description: clip(p.name + " for " + rupees(p.price) + was + ". " + (p.description ?? ""), 158),
    path,
    robots: INDEX,
    image: images[0],
    imageAlt: p.name,
    type: "product",
    price: (p.price / 100).toFixed(2),
    jsonLd: [
      {
        "@context": "https://schema.org",
        "@type": "Product",
        name: p.name,
        description: p.description,
        sku: p.slug,
        category: p.category,
        image: images,
        url: origin + path,
        offers: {
          "@type": "Offer",
          url: origin + path,
          priceCurrency: "INR",
          price: (p.price / 100).toFixed(2),
          availability: "https://schema.org/" + (p.stock > 0 ? "InStock" : "OutOfStock"),
          itemCondition: "https://schema.org/NewCondition",
          seller: { "@type": "Organization", name: SITE, "@id": origin + "/#organization" },
        },
      },
      breadcrumbLd(origin, [
        ["Home", "/"],
        ["Shop", "/shop"],
        [p.name, path],
      ]),
    ],
  };
}
export function categoryMeta(c, origin) {
  const path = "/category/" + c.slug;
  return {
    title: withBrand(c.name, " – Shop Online in India"),
    description: clip(
      "Shop " + c.name.toLowerCase() + " at Bowlistry: curated everyday finds with clear prices, secure checkout and delivery across India.",
      158,
    ),
    path,
    robots: INDEX,
    image: c.image ? abs(origin, c.image) : DEFAULT_IMAGE,
    type: "website",
    jsonLd: [
      breadcrumbLd(origin, [
        ["Home", "/"],
        ["Shop", "/shop"],
        [c.name, path],
      ]),
    ],
  };
}

// Head tags as [tag, attributes] pairs: rendered to HTML on the server, to DOM nodes in the browser.
export function headTags(meta, origin) {
  const url = meta.path ? origin + meta.path : null;
  const image = abs(origin, meta.image || DEFAULT_IMAGE);
  const tags = [
    ["meta", { name: "description", content: meta.description }],
    ["meta", { name: "robots", content: meta.robots }],
    url && ["link", { rel: "canonical", href: url }],
    ["meta", { property: "og:site_name", content: SITE }],
    ["meta", { property: "og:locale", content: "en_IN" }],
    ["meta", { property: "og:type", content: meta.type || "website" }],
    ["meta", { property: "og:title", content: meta.title }],
    ["meta", { property: "og:description", content: meta.description }],
    url && ["meta", { property: "og:url", content: url }],
    ["meta", { property: "og:image", content: image }],
    ["meta", { property: "og:image:secure_url", content: image }],
    // Size and type for the default 1200x630 JPEG let WhatsApp, LinkedIn and Facebook draw
    // the large preview on the first share instead of waiting for a second fetch.
    image === abs(origin, DEFAULT_IMAGE) && ["meta", { property: "og:image:type", content: "image/jpeg" }],
    image === abs(origin, DEFAULT_IMAGE) && ["meta", { property: "og:image:width", content: "1200" }],
    image === abs(origin, DEFAULT_IMAGE) && ["meta", { property: "og:image:height", content: "630" }],
    ["meta", { property: "og:image:alt", content: meta.imageAlt || SITE + " — " + TAGLINE }],
    meta.price && ["meta", { property: "product:price:amount", content: meta.price }],
    meta.price && ["meta", { property: "product:price:currency", content: "INR" }],
    ["meta", { name: "twitter:card", content: "summary_large_image" }],
    ["meta", { name: "twitter:title", content: meta.title }],
    ["meta", { name: "twitter:description", content: meta.description }],
    ["meta", { name: "twitter:image", content: image }],
    ["meta", { name: "twitter:image:alt", content: meta.imageAlt || SITE + " — " + TAGLINE }],
  ];
  return tags.filter(Boolean);
}
// JSON for a <script type="application/ld+json"> that product text can never break out of.
export const jsonLdText = (data) => JSON.stringify(data).replace(/</g, "\\u003c");
