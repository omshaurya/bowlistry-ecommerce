import states from "../../client/src/states.json" with { type: "json" };
import { z } from "zod";
import { HttpError } from "./core.js";
export const id = z.string().regex(/^[a-f\d]{24}$/i);
export const email = z
  .string()
  .trim()
  .email()
  .max(254)
  .transform((x) => x.toLowerCase());
export const password = z
  .string()
  .min(12)
  .max(72)
  .refine((x) => Buffer.byteLength(x) <= 72, "Password too long");
export const str = (max = 150) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine((x) => !/[<>\u0000-\u001f]/.test(x), "Invalid characters");
export const address = z
  .object({
    name: str(80),
    phone: z.string().regex(/^[6-9]\d{9}$/),
    line1: str(160),
    line2: z
      .string()
      .trim()
      .max(160)
      .refine((x) => !/[<>]/.test(x))
      .optional()
      .default(""),
    city: str(80),
    area: str(120).optional().or(z.literal("")),
    state: z.enum(states),
    pin: z.string().regex(/^[1-9]\d{5}$/),
  })
  .strict();
export const lines = z
  .array(
    z
      .object({ product: id, quantity: z.number().int().min(1).max(10) })
      .strict(),
  )
  .min(1)
  .max(30)
  .refine(
    (xs) => new Set(xs.map((x) => x.product)).size === xs.length,
    "Duplicate items",
  );
export const couponCode = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9_-]{3,30}$/);
export const checkout = z
  .object({
    lines,
    address,
    method: z.enum(["online", "cod"]),
    // Total in paise the customer saw; the server refuses the order if it differs.
    expected: z.number().int().nonnegative().optional(),
    coupon: couponCode.optional(),
    idempotencyKey: z.string().uuid(),
  })
  .strict();
export const productSchema = z
  .object({
    name: str(100),
    slug: z.string().regex(/^[a-z0-9-]{3,100}$/),
    category: str(60),
    description: str(1200),
    images: z
      .array(
        z
          .string()
          .regex(/^\/products\/[a-z0-9-]+\/[\w-]+\.(webp|jpe?g|png)$/i),
      )
      .min(1)
      .max(6),
    durability: z.array(str(200)).max(6).default([]),
    material: z.string().max(200).default(""),
    warranty: z.string().max(200).default(""),
    lifespan: z.string().max(200).default(""),
    price: z.number().int().positive().max(10000000),
    mrp: z.number().int().positive().max(10000000),
    gstRate: z.number().int().min(0).max(28),
    stock: z.number().int().min(0).max(100000),
    active: z.boolean().default(true),
    featured: z.boolean().default(false),
    viral: z.boolean().default(false),
  })
  .strict()
  .refine((x) => x.mrp >= x.price, "MRP cannot be less than price");
export function parse(schema, data) {
  const result = schema.safeParse(data);
  if (!result.success)
    throw new HttpError(
      400,
      "Invalid input: " +
        result.error.issues
          .map((x) =>
            x.path.length
              ? x.path.join(".")
              : x.code === "custom"
                ? x.message
                : "request",
          )
          .join(", "),
    );
  return result.data;
}
