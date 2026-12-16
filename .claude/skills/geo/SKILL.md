---
name: geo
description: Generative engine optimization (GEO) for Bowlistry, so AI answer engines such as ChatGPT search, Google AI Overviews, Gemini, Perplexity, Claude and Copilot can find, understand and cite bowlistry.com. Use when writing product, category, FAQ or About content meant to be quoted by AI assistants, when deciding which AI crawlers to allow in robots.txt, when adding llms.txt, or when measuring traffic from AI assistants.
---

# Bowlistry GEO (generative engine optimization)

AI assistants answer shopping questions by fetching pages, extracting facts and citing the
sources they trust. GEO builds on SEO (see the `seo` skill): a page that is not crawlable,
indexable and well structured will not be cited either.

## 1. Let AI crawlers read the store

- Most AI crawlers do **not** run JavaScript. They only read the HTML the server sends.
  Bowlistry's server renders a head and a plain-text summary for every public page
  (`server/src/seo.js`). Keep the important facts there: name, price, availability,
  description, category and links.
- `robots.txt` currently allows every crawler. Whether to allow AI *training* is the owner's
  business decision. Separate it from AI *search*, which drives visits:

| Company | Search / answers (allow to be cited) | Model training (owner's choice) |
|---|---|---|
| OpenAI | `OAI-SearchBot`, `ChatGPT-User` | `GPTBot` |
| Anthropic | `Claude-SearchBot`, `Claude-User` | `ClaudeBot` |
| Perplexity | `PerplexityBot`, `Perplexity-User` | — |
| Google | `Googlebot` (AI Overviews use the normal index) | `Google-Extended` token |
| Microsoft | `Bingbot` (Copilot uses the Bing index) | — |
| Apple | `Applebot` | `Applebot-Extended` token |

  Blocking `Googlebot` or `Bingbot` removes the site from normal search too. Do not do it.
  Crawler names change, so check each company's documentation before editing robots.txt.
- Microsoft Copilot and ChatGPT search both draw on Bing, so verify the site in Bing
  Webmaster Tools and submit the sitemap there, not only in Google Search Console.

## 2. Write content that can be quoted

- Lead with the answer. Start every product description with one sentence that says what
  the product is and who it is for, then give specifics.
- Use concrete, checkable facts: dimensions, materials, compatibility, power source,
  what is in the box, price in ₹, delivery across India. AI engines prefer specific facts
  to adjectives.
- Never invent facts. Unverified claims ("best in India", "dermatologist approved",
  "lasts 5 years") are a legal risk and get the source distrusted. If a supplier spec is not
  verified, say so or leave it out.
- Use real headings (`h2`, `h3`), short paragraphs, lists and tables for comparisons, such as
  "Mini projector vs. phone screen" or "Which massage device is right for you".
- Answer real buyer questions on the FAQ, shipping and returns pages in question-and-answer
  form, using the questions customers actually ask.
- Keep names consistent everywhere (site, Google Business Profile, social profiles,
  marketplaces): "Bowlistry", the same contact details, the same category names.

## 3. Entity and trust signals

- `Organization` JSON-LD on the home page with `logo` and `sameAs` links to the real
  Instagram, Facebook, X and LinkedIn profiles. Add them only once the owner gives the URLs.
- An About page with the real people behind the store, how products are chosen, and how to
  contact the business. Do not invent bios or credentials; ask the owner.
- Earn mentions on sites AI engines already trust: gift guides, Reddit and Quora answers
  written by the owner (disclosed), YouTube reviews, press and marketplace listings.
  Never buy fake reviews or post undisclosed self-promotion.

## 4. llms.txt (optional, cheap)

`/llms.txt` is a proposed (not standard) Markdown file listing a site's key pages for
language models. If added, generate it from the database like the sitemap: a one-line
description of the store, then links to the categories, top products and policy pages.
Keep it accurate. It does not replace robots.txt or the sitemap.

## 5. Measure

- In Google Analytics, watch referral traffic from `chatgpt.com`, `perplexity.ai`,
  `gemini.google.com`, `copilot.microsoft.com` and `claude.ai`. ChatGPT adds
  `utm_source=chatgpt.com` to its links.
- Every month, ask the main assistants a few real buyer questions (for example "where to
  buy a pocket projector online in India") and note whether Bowlistry is cited and whether
  the facts are right. Fix the page when they are wrong.
