# Products and photos

This folder is the only place to add or change products. The admin panel changes stock only.
Every deploy checks these files and copies them to the store's database. If something is
wrong, the deploy stops with a message and the live site stays as it was.

## Add a product

1. **Photos:** put 1 to 6 photos in `client/public/products/<slug>/`, for example
   `client/public/products/steel-lunch-box/front.jpg`.
   - Use JPG, PNG or WebP, ideally square, about 1200 × 1200 and under 500 KB.
   - File names may use letters, numbers, `-` and `_`. No spaces.
   - `front`, `side` and `detail` come first, in that order. The rest follow by name.
2. **Details:** add an entry to `catalog/products.json`:

```json
{
  "slug": "steel-lunch-box",
  "name": "Steel Lunch Box",
  "category": "Lifestyle",
  "price": 499,
  "mrp": 799,
  "description": "A leakproof steel lunch box with two compartments.",
  "startingStock": 20
}
```

3. Commit both. The product appears once the deploy finishes.

## Fields

| Field | Needed | Meaning |
|---|---|---|
| `slug` | Yes | The web address and photo folder. Small letters, numbers and `-`. Never change it later: a new slug is a new product. |
| `name`, `category`, `description` | Yes | `category` must match a name in `categories.json`. |
| `price`, `mrp` | Yes | In rupees. `mrp` cannot be lower than `price`. |
| `gstRate` | No | Percent. 18 if left out. |
| `startingStock` | No | Used once, when the product is new. 0 if left out. Change stock later in admin. |
| `durability` | No | A list of up to 6 short points. |
| `material`, `warranty`, `lifespan` | No | Short text. |
| `featured` | No | `true` marks it as featured. |
| `viral` | No | `true` shows it on the Viral products page. |
| `active` | No | `false` hides it from the shop. |
| `images` | No | Photo paths, only if you want a different order or folder. |

Products and categories appear in the shop in the order they have in these files.

## Remove a product

Delete its entry and commit. It is hidden from the shop, and past orders keep their details.
`npm run catalog:clean` then deletes hidden products for good.

## Commands

- `npm run catalog:december -- --markup 150 --stock 10` adds the 4,277 December products at your
  cost plus ₹150, rounded up to end in 99, with 10 units each. Add `--dry-run` to only see the
  prices. Run it again to change the prices. Stock is only used the first time a product goes live.
- `npm run catalog:check` checks the files. It does not touch the database.
- `npm run catalog:sync` updates the database in `MONGO_URI` straight away.
- `npm run catalog:clean` permanently deletes old admin photo uploads and products that are
  no longer in these files. It lists them and asks first.
