import dotenv from "dotenv";
import { fileURLToPath } from "node:url";
import { z } from "zod";
dotenv.config({ path: fileURLToPath(new URL("../../.env", import.meta.url)) });
const required = z.string().min(1);
const number = (d) => z.coerce.number().int().nonnegative().default(d);
const schema = z.object({
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),
  PORT: number(4000),
  // Number of reverse proxies in front of the app (e.g. 2 for Cloudflare + platform load balancer).
  TRUST_PROXY: number(1),
  APP_ORIGIN: z.string().url(),
  API_ORIGIN: z.string().url(),
  MONGO_URI: required,
  PHONEPE_MODE: z.enum(["test", "live"]).default("test"),
  JWT_SECRET: z.string().min(48),
  DATA_ENCRYPTION_KEY: z.string().regex(/^[a-f0-9]{64}$/i),
  SMTP_HOST: z
    .string()
    .default("")
    .transform((v) => (v === "local-disabled" ? "" : v)),
  SMTP_PORT: number(587),
  SMTP_SECURE: z.enum(["true", "false"]).default("false"),
  SMTP_USER: z
    .string()
    .default("")
    .transform((v) => (v === "local-disabled" ? "" : v)),
  SMTP_PASS: z
    .string()
    .default("")
    .transform((v) => (v === "local-disabled" ? "" : v)),
  MAIL_FROM: z
    .string()
    .default("")
    .transform((v) => (v === "local-disabled" ? "" : v)),
  ADMIN_USERNAME: z.string().trim().min(3).max(64),
  ADMIN_EMAIL: z.string().email(),
  ADMIN_PASSWORD: z.string().min(14),
  // PhonePe Business dashboard > Developer Settings. Test and live credentials differ.
  PHONEPE_CLIENT_ID: z.string().trim().default(""),
  PHONEPE_CLIENT_SECRET: z.string().trim().default(""),
  PHONEPE_CLIENT_VERSION: z.string().trim().default("1"),
  // Chosen by you when you create the webhook in the dashboard.
  PHONEPE_WEBHOOK_USERNAME: z.string().trim().default(""),
  PHONEPE_WEBHOOK_PASSWORD: z.string().trim().default(""),
  GOOGLE_CLIENT_ID: z
    .string()
    .default("")
    .transform((v) => (v === "local-disabled" ? "" : v)),
  GOOGLE_CLIENT_SECRET: z
    .string()
    .default("")
    .transform((v) => (v === "local-disabled" ? "" : v)),
  APPLE_CLIENT_ID: z
    .string()
    .default("")
    .transform((v) => (v === "local-disabled" ? "" : v)),
  APPLE_TEAM_ID: z
    .string()
    .default("")
    .transform((v) => (v === "local-disabled" ? "" : v)),
  APPLE_KEY_ID: z
    .string()
    .default("")
    .transform((v) => (v === "local-disabled" ? "" : v)),
  APPLE_PRIVATE_KEY: z
    .string()
    .default("")
    .transform((v) => (v === "local-disabled" ? "" : v)),
  CLOUDINARY_CLOUD_NAME: z
    .string()
    .default("")
    .transform((v) => (v === "local-disabled" ? "" : v)),
  CLOUDINARY_API_KEY: z
    .string()
    .default("")
    .transform((v) => (v === "local-disabled" ? "" : v)),
  CLOUDINARY_API_SECRET: z
    .string()
    .default("")
    .transform((v) => (v === "local-disabled" ? "" : v)),
  // Shared secret Vercel Cron sends to /api/cron/work.
  CRON_SECRET: z.string().default(""),
  COD_MAX_PAISE: number(300000),
  // The "trust fee" shown crossed out on cash on delivery. It is never charged. 0 hides it.
  COD_FEE_PAISE: number(3900),
  SHIPPING_PAISE: number(6900),
  FREE_SHIPPING_PAISE: number(99900),
  GST_PERCENT: number(18),
});
const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error(
    "Missing or invalid configuration keys:",
    parsed.error.issues.map((x) => x.path.join(".")).join(", "),
  );
  process.exit(1);
}
export const env = parsed.data;
export const prod = env.NODE_ENV === "production";
// Vercel sets VERCEL=1 in its functions: no persistent disk and no long-running process.
export const serverless = Boolean(process.env.VERCEL);
if (
  prod &&
  (!env.APP_ORIGIN.startsWith("https://") ||
    !env.API_ORIGIN.startsWith("https://") ||
    new URL(env.APP_ORIGIN).origin !== new URL(env.API_ORIGIN).origin)
)
  throw Error("Production requires one HTTPS origin for API and storefront");
