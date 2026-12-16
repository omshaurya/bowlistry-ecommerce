---
name: marketing
description: Marketing and copywriting guide for the Bowlistry store (bowlistry.com, India). Use when writing product descriptions, homepage or banner copy, email campaigns, coupon offers, social media posts, ads, WhatsApp messages, festive sale plans or launch announcements, and when checking marketing copy for accuracy and Indian consumer-law risks.
---

# Bowlistry marketing

## The brand

- **What it is:** an approachable, premium multi-category online shop for India, not a
  single-product store. Tagline: "Everyday essentials. Extraordinary finds."
- **Six collections:** Health, Beauty, Lifestyle, Accessories, Toys & Games, Tech.
- **Logo:** a shopping bag with a stylized B and a mango sparkle.
  Colors: plum `#38245B`, mango `#FFBB45`, ivory `#FFF9EE`.
- **Voice:** warm, clear and useful, like a friend who has tried the thing. Short
  sentences, plain words, a little playful, never pushy. Indian English spelling
  ("colour", "organise"), prices in rupees written `₹1,299`.

## Store facts to use (check before quoting, they can change)

Defaults live in `server/src/config.js` and can be changed in the environment:
shipping ₹69, free shipping from ₹999, cash on delivery up to ₹3,000 with a ₹39 fee,
online payment through Razorpay (cards, UPI, netbanking), GST 18%. Coupons are created by
the owner in Admin → Coupons. Check the live checkout before promising a number.

## Copy rules

1. **Never invent facts.** Materials, warranties, certifications, ratings, review counts,
   "bestseller", "limited stock" and delivery times must be true and checkable. Many seed
   products still say "Supplier specification not yet verified". Fill those in from real
   supplier data, not guesses.
2. **Honest prices.** Show the MRP (inclusive of all taxes) and the selling price. A discount
   is only a discount if the MRP is genuine.
3. **No dark patterns.** India's Guidelines for Prevention and Regulation of Dark Patterns
   (CCPA, 2023) ban tactics such as false urgency, fake scarcity, basket sneaking,
   confirm-shaming, drip pricing and disguised ads. Countdown timers must be real; never
   pre-tick add-ons; show the full price early.
4. **E-commerce disclosures.** The Consumer Protection (E-Commerce) Rules, 2020 expect
   clear seller details, total price, return and refund terms, country of origin and a
   grievance contact. Keep these pages accurate before running paid campaigns.
5. **Health and beauty claims.** No medical claims ("cures", "treats", "clinically proven")
   without proof. Say what the product does, not what it heals.
6. **Kids' products** (Toys & Games): state the age range and choking-hazard warnings when
   the supplier provides them.
7. **Influencers and ads** must be labelled as paid (ASCI guidelines): #ad, #collab or
   "Paid partnership".

## Templates

**Product description** (100 to 180 words):
1. One sentence: what it is and who it is for.
2. Two or three benefits tied to real features.
3. Specs list: size, material, power, what is in the box (verified only).
4. Care or safety note.
5. One line on delivery across India and easy checkout.

**Email campaign:** subject (under 45 characters, no ALL CAPS, no fake "Re:"), preview text,
one headline, one offer, one button, then the terms (coupon code, minimum basket, end
date). Emails go out through the store's SMTP (`server/src/mail.js`). Only send
promotions to customers who opted in, and include an unsubscribe link.

**Social post:** hook in the first line, one product or idea, price, link with UTM tags,
2 to 5 relevant hashtags. Use real product photos from `client/public/products`.

**WhatsApp:** only to customers who opted in; short, one link, the store name in the first line.

## Campaign calendar (India)

Plan sales about 3 weeks ahead: Republic Day (26 Jan), Valentine's week (Feb), Holi
(Feb/Mar), summer (Apr to Jun: neck fans, bottles), Raksha Bandhan (Aug: gift sets),
Independence Day (15 Aug), back to school (Jun/Jul), Navratri and Dussehra (Sep/Oct),
Diwali gifting (Oct/Nov, the biggest), Black Friday (late Nov), Christmas and New Year.
Festival dates move each year, so check the current calendar.

## Tracking

- Add UTM tags to every campaign link:
  `?utm_source=instagram&utm_medium=social&utm_campaign=diwali-2026`. Use lowercase,
  hyphens and a consistent source list (instagram, facebook, whatsapp, email, google).
- Analytics only loads after the visitor accepts analytics cookies (the cookie banner), so
  reports undercount. Compare with order data in Admin → Dashboard.
- One coupon code per campaign makes results easy to compare.

## Before publishing anything

- [ ] Every number (price, discount, fee, date) matches the live site.
- [ ] No unverifiable or medical claims, no fake urgency.
- [ ] Links work and carry UTM tags.
- [ ] Spelling in Indian English; ₹ formatting correct.
- [ ] The product is in stock.
