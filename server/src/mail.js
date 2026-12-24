import nodemailer from "nodemailer";
import { env } from "./config.js";
import { Mail, Order, Product, User } from "./models.js";
import { orderMail } from "./order-mail.js";
import { reportMail } from "./report.js";
import { encrypt, decrypt } from "./security.js";
const transport = nodemailer.createTransport({
  host: env.SMTP_HOST,
  port: env.SMTP_PORT,
  secure: env.SMTP_SECURE === "true",
  auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
  requireTLS: env.SMTP_SECURE !== "true",
  connectionTimeout: 10000,
  socketTimeout: 15000,
});
const e = (x) =>
  String(x ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const templates = {
  welcome: [
    "Welcome to Bowlistry",
    "Discover everyday essentials and extraordinary finds.",
  ],
  verify: [
    "Verify your email",
    "Confirm your email address to unlock your account.",
  ],
  reset: [
    "Reset your password",
    "Use the secure link within 30 minutes. If you did not request this, ignore this message.",
  ],
  order: ["Order confirmed", "Thank you for shopping with Bowlistry."],
  payment: ["Payment received", "Your payment has been recorded successfully."],
  paymentFailed: [
    "Payment not completed",
    "Your payment was not confirmed. Please check your order status.",
  ],
  shipped: ["Your order is on the way", "Track your delivery in your account."],
  delivered: ["Your order has arrived", "We hope you love your finds."],
  admin: [
    "Payment needs review",
    "A payment arrived for an order that had already expired or been cancelled. Review it in the admin dashboard and refund or fulfil it.",
  ],
  newOrder: [
    "New paid order",
    "A customer has paid for a new order. Open the admin dashboard to fulfil it.",
  ],
  newCodOrder: [
    "New cash on delivery order",
    "A customer has placed a cash on delivery order. Payment is due on delivery. Open the admin dashboard to fulfil it.",
  ],
  cod: [
    "Confirm cash on delivery",
    "Enter the verification code to authorize your COD order.",
  ],
  cancelled: ["Order cancelled", "Your order has been cancelled."],
};
export function render(template, data) {
  const [title, body] = templates[template];
  const link = data.link
    ? '<p><a style="background:#38245b;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none" href="' +
      e(data.link) +
      '">Continue securely</a></p>'
    : "";
  return {
    subject: title,
    text:
      title +
      "\n" +
      body +
      "\n" +
      (data.code ?? data.orderId ?? "") +
      "\n" +
      (data.link ?? ""),
    html:
      '<!doctype html><html><body style="background:#fff9ee;font-family:Arial;padding:30px;color:#38245b"><div style="max-width:600px;background:white;padding:32px;margin:auto;border-radius:20px"><h1>Bowlistry</h1><hr style="border:1px solid #ffbb45"><h2>' +
      e(title) +
      "</h2><p>" +
      e(body) +
      "</p><p>" +
      e(data.code ?? data.orderId ?? "") +
      "</p>" +
      link +
      '<p style="color:#555">Everyday essentials. Extraordinary finds.</p></div></body></html>',
  };
}
// Sent straight away, so the owner sees at once whether the mail settings work.
export async function sendTest() {
  if (!env.SMTP_USER || !env.SMTP_PASS)
    throw Object.assign(Error("SMTP is not configured"), { code: "NOT_SET" });
  await transport.sendMail({
    from: env.MAIL_FROM,
    to: env.ADMIN_EMAIL,
    subject: "Bowlistry test email",
    text: "Your store can send email. Order, weekly report and contact emails will reach this inbox.",
  });
}
// Contact messages go straight to the owner's inbox and are never stored. Throws if not sent.
export async function sendContact({ email, message }) {
  if (!env.SMTP_USER || !env.SMTP_PASS) throw Error("SMTP is not configured");
  await transport.sendMail({
    from: env.MAIL_FROM,
    to: env.ADMIN_EMAIL,
    replyTo: email,
    subject: "Contact form: message from " + email,
    text: "From: " + email + "\n\n" + message + "\n\nReply to this email to answer.",
    html:
      '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;padding:24px 12px;background:#fbf5ea;font-family:Arial,Helvetica,sans-serif;color:#30243f"><div style="max-width:560px;margin:auto;background:#fff;border-radius:18px;padding:28px"><h1 style="margin:0 0 6px;font-size:21px;color:#38245b">New contact message</h1><p style="margin:0 0 18px;font-size:14px;color:#665e70">From ' +
      e(email) +
      '</p><p style="margin:0;padding:16px;background:#f1e9fd;border-radius:10px;font-size:15px;line-height:23px;white-space:pre-wrap;overflow-wrap:anywhere">' +
      e(message) +
      '</p><p style="margin:18px 0 0;font-size:13px;color:#665e70">Reply to this email to answer the customer.</p></div></body></html>',
  });
}
export async function enqueue(key, to, template, data = {}, session) {
  await Mail.updateOne(
    { key },
    {
      $setOnInsert: {
        key,
        to,
        template,
        data: encrypt(JSON.stringify(data)),
        status: "queued",
        nextRun: new Date(),
      },
    },
    { upsert: true, session },
  );
}
// Order emails carry the products, totals and address, read when the email is sent.
async function compose(template, data) {
  if (template === "report") return reportMail(data);
  const owner = ["newOrder", "newCodOrder"].includes(template);
  if (owner || ["order", "payment"].includes(template)) {
    const order = await Order.findById(data.orderId);
    if (order) {
      const products = await Product.find({
        _id: { $in: order.items.map((i) => i.product) },
      }).select("images");
      return orderMail(order, {
        images: Object.fromEntries(products.map((p) => [p.id, p.images[0]])),
        origin: env.APP_ORIGIN,
        trustFee: env.COD_FEE_PAISE,
        ...(owner
          ? {
              customer:
                (await User.findById(order.user).select("email"))?.email ?? "",
            }
          : {}),
      });
    }
  }
  return render(template, data);
}
export async function workMail() {
  if (!env.SMTP_USER || !env.SMTP_PASS) return;
  // An order queues two emails: one for the customer and one for the owner.
  for (let n = 0; n < 5; n++) if (!(await sendNext())) return;
}
// Retries wait 1 minute at first and at most 1 hour, so this covers about 3 days of trouble.
const MAX_ATTEMPTS = 75;
async function sendNext() {
  const now = new Date();
  const m = await Mail.findOneAndUpdate(
    {
      $or: [
        { status: "queued", nextRun: { $lte: now } },
        { status: "sending", leaseUntil: { $lt: now } },
      ],
    },
    {
      $set: { status: "sending", leaseUntil: new Date(Date.now() + 60000) },
      $inc: { attempts: 1 },
    },
    { returnDocument: "after" },
  );
  if (!m) return;
  try {
    await transport.sendMail({
      from: env.MAIL_FROM,
      to: m.to,
      ...(await compose(m.template, JSON.parse(decrypt(m.data)))),
      messageId: "<" + m._id + "@" + new URL(env.APP_ORIGIN).hostname + ">",
    });
    await Mail.updateOne(
      { _id: m._id, attempts: m.attempts },
      { $set: { status: "sent" }, $unset: { data: 1, to: 1, leaseUntil: 1 } },
    );
  } catch (err) {
    console.error(
      "Mail: " + m.template + " not sent, attempt " + m.attempts + ": " + (err.code ?? "error"),
    );
    await Mail.updateOne(
      { _id: m._id, attempts: m.attempts },
      {
        $set: {
          status: m.attempts >= MAX_ATTEMPTS ? "failed" : "queued",
          errorCode: String(err.code ?? "SMTP_FAILURE").slice(0, 80),
          nextRun: new Date(
            Date.now() + Math.min(3600000, 1000 * 2 ** m.attempts * 30),
          ),
        },
        $unset: { leaseUntil: 1 },
      },
    );
  }
  return true;
}
