// PhonePe Payment Gateway, Standard Checkout v2. The customer pays on PhonePe's page and comes
// back. Only the Order Status API decides whether an order is paid.
// Docs: https://developer.phonepe.com/payment-gateway
import { env } from "./config.js";
import { equal, hash } from "./core.js";

const live = env.PHONEPE_MODE === "live";
const PAY = live
  ? "https://api.phonepe.com/apis/pg"
  : "https://api-preprod.phonepe.com/apis/pg-sandbox";
const AUTH = live ? "https://api.phonepe.com/apis/identity-manager" : PAY;
export const phonepeConfigured = !!(
  env.PHONEPE_CLIENT_ID && env.PHONEPE_CLIENT_SECRET
);
// Seconds the payment page stays open. Must be shorter than the 30 minute stock reservation.
const EXPIRES = 15 * 60;

let token,
  tokenUntil = 0,
  loading;
async function read(res) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const e = Error("PhonePe " + res.status + " " + String(data.code ?? ""));
    e.http = res.status;
    throw e;
  }
  return data;
}
async function login() {
  if (token && Date.now() < tokenUntil) return token;
  loading ??= (async () => {
    const d = await read(
      await fetch(AUTH + "/v1/oauth/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: env.PHONEPE_CLIENT_ID,
          client_version: env.PHONEPE_CLIENT_VERSION,
          client_secret: env.PHONEPE_CLIENT_SECRET,
          grant_type: "client_credentials",
        }),
        signal: AbortSignal.timeout(8000),
      }),
    );
    if (!d.access_token) throw Error("PhonePe login failed");
    token = d.access_token;
    // expires_at is in seconds. Renew a minute early.
    tokenUntil = Number(d.expires_at) * 1000 - 60000;
    return token;
  })().finally(() => (loading = undefined));
  return loading;
}
async function call(path, options = {}, retried = false) {
  const auth = await login();
  try {
    return await read(
      await fetch(PAY + path, {
        ...options,
        headers: {
          "Content-Type": "application/json",
          Authorization: "O-Bearer " + auth,
        },
        signal: AbortSignal.timeout(8000),
      }),
    );
  } catch (e) {
    if (e.http !== 401 || retried) throw e;
    token = undefined;
    return call(path, options, true);
  }
}
// Returns the PhonePe page that the customer is sent to.
export async function createPayment(order) {
  const d = await call("/checkout/v2/pay", {
    method: "POST",
    body: JSON.stringify({
      merchantOrderId: order.id,
      amount: order.total,
      expireAfter: EXPIRES,
      paymentFlow: {
        type: "PG_CHECKOUT",
        merchantUrls: {
          redirectUrl: env.APP_ORIGIN + "/order/" + order.id + "/success",
        },
      },
    }),
  });
  if (!d.orderId || !String(d.redirectUrl).startsWith("https://"))
    throw Error("PhonePe did not return a payment page");
  return { id: String(d.orderId), url: String(d.redirectUrl) };
}
// Returns { state: "PENDING" | "FAILED" | "COMPLETED", amount, paymentId }.
export async function paymentStatus(order) {
  const d = await call(
    "/checkout/v2/order/" + encodeURIComponent(order.id) + "/status",
  );
  const paid = d.paymentDetails?.find((x) => x.state === "COMPLETED");
  return {
    state: d.state,
    amount: Number(d.amount),
    paymentId: String(paid?.transactionId ?? d.orderId ?? ""),
  };
}
// PhonePe sends SHA256(username:password) in the Authorization header.
export function validWebhook(header) {
  if (!env.PHONEPE_WEBHOOK_USERNAME || !env.PHONEPE_WEBHOOK_PASSWORD)
    return false;
  const given = String(header ?? "")
    .trim()
    .replace(/^SHA256\s+/i, "")
    .toLowerCase();
  return equal(
    hash(env.PHONEPE_WEBHOOK_USERNAME + ":" + env.PHONEPE_WEBHOOK_PASSWORD),
    given,
  );
}
