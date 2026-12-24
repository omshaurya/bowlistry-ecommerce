// The store's Excel report: everything the owner may need from the database, one sheet each.
// Left out on purpose: password hashes, login sessions, one-time codes and queued email bodies.
import writeExcelFile from "write-excel-file/node";
import { env } from "./config.js";
import { weekEnd } from "./core.js";
import { enqueue } from "./mail.js";
import {
  Audit,
  Category,
  Coupon,
  Mail,
  Order,
  Product,
  User,
} from "./models.js";
const DAY = 86400000,
  IST = 5.5 * 3600000;
// Excel dates have no time zone, so they are written as Indian time.
const when = (d) =>
  d
    ? { value: new Date(new Date(d).getTime() + IST), format: "dd mmm yyyy hh:mm" }
    : null;
const inr = (paise) =>
  paise == null ? null : { value: paise / 100, format: "#,##0.00" };
const text = (v) =>
  v == null || v === "" ? null : { value: String(v).slice(0, 32000) };
const yes = (v) => text(v ? "Yes" : "No");
const where = (a) =>
  a
    ? [a.name, a.phone, a.line1, a.line2, a.area, a.city, a.state, a.pin]
        .filter(Boolean)
        .join(", ")
    : "";
// columns: [heading, width, row => cell]
const sheet = (name, columns, rows) => ({
  sheet: name,
  stickyRowsCount: 1,
  columns: columns.map(([, width]) => ({ width })),
  data: [
    columns.map(([value]) => ({
      value,
      fontWeight: "bold",
      textColor: "#ffffff",
      backgroundColor: "#38245b",
    })),
    ...rows.map((r) => columns.map(([, , cell]) => cell(r))),
  ],
});
const cancelled = (o) => ["cancelled", "creating", "pending"].includes(o.status);
const sum = (rows, f) => rows.reduce((n, r) => n + (f(r) || 0), 0);

export async function buildReport(from, to) {
  const newest = { createdAt: -1 };
  const [orders, users, products, categories, coupons, activity, mails] =
    await Promise.all([
      Order.find().sort(newest).select("-idempotencyKey -paymentUrl").lean(),
      User.find()
        .sort(newest)
        .select("email name role verified googleSub addresses cart wishlist createdAt")
        .lean(),
      Product.find().sort({ category: 1, name: 1 }).lean(),
      Category.find().sort({ position: 1 }).lean(),
      Coupon.find().sort(newest).lean(),
      Audit.find().sort(newest).limit(5000).lean(),
      Mail.find()
        .sort(newest)
        .limit(5000)
        .select("template status attempts errorCode createdAt")
        .lean(),
    ]);
  const email = new Map(users.map((u) => [String(u._id), u.email]));
  const spent = new Map();
  for (const o of orders) {
    if (cancelled(o) || o.testMode) continue;
    const s = spent.get(String(o.user)) ?? { count: 0, total: 0 };
    s.count++;
    s.total += o.total;
    spent.set(String(o.user), s);
  }
  const inside = (d) => d.createdAt >= from && d.createdAt < to;
  const period = orders.filter((o) => inside(o) && !o.testMode);
  const good = period.filter((o) => !cancelled(o));
  const sold = new Map();
  for (const o of good)
    for (const i of o.items) {
      const s = sold.get(i.name) ?? { units: 0, value: 0 };
      s.units += i.quantity;
      s.value += i.quantity * i.price;
      sold.set(i.name, s);
    }
  const totals = {
    orders: good.length,
    sales: sum(good, (o) => o.total),
    online: sum(
      good.filter((o) => o.paymentStatus === "paid"),
      (o) => o.total,
    ),
    codDue: sum(
      good.filter((o) => o.paymentStatus === "cod_pending"),
      (o) => o.total,
    ),
    codCollected: sum(
      good.filter((o) => o.paymentStatus === "cod_collected"),
      (o) => o.total,
    ),
    cancelled: period.length - good.length,
    customers: users.filter((u) => inside(u) && u.role !== "admin").length,
    lowStock: products.filter((p) => p.active && p.stock < 5).length,
  };
  const bold = (value) => ({ value, fontWeight: "bold" });
  const summary = {
    sheet: "Summary",
    columns: [{ width: 44 }, { width: 20 }, { width: 16 }],
    data: [
      [{ value: "Bowlistry report", fontWeight: "bold", fontSize: 16 }],
      [text("From (IST)"), when(from)],
      [text("To (IST)"), when(to)],
      [],
      [bold("In this period"), bold("Value")],
      [text("Orders"), { value: totals.orders }],
      [text("Sales (₹)"), inr(totals.sales)],
      [text("Paid online (₹)"), inr(totals.online)],
      [text("Cash on delivery, still to collect (₹)"), inr(totals.codDue)],
      [text("Cash on delivery, collected (₹)"), inr(totals.codCollected)],
      [text("Unfinished or cancelled orders"), { value: totals.cancelled }],
      [text("New customers"), { value: totals.customers }],
      [text("Products low on stock now (under 5)"), { value: totals.lowStock }],
      [],
      [bold("Best sellers in this period"), bold("Units"), bold("Value (₹)")],
      ...[...sold]
        .sort((a, b) => b[1].units - a[1].units)
        .slice(0, 10)
        .map(([name, s]) => [text(name), { value: s.units }, inr(s.value)]),
      [],
      [text("Test orders are left out above. The other sheets hold the full records.")],
    ],
  };
  const items = orders.flatMap((o) => o.items.map((i) => ({ o, i })));
  const content = await writeExcelFile([
    summary,
    sheet(
      "Orders",
      [
        ["Placed (IST)", 19, (o) => when(o.createdAt)],
        ["Order ID", 27, (o) => text(o._id)],
        ["Status", 14, (o) => text(o.status)],
        ["Method", 10, (o) => text(o.method)],
        ["Payment", 15, (o) => text(o.paymentStatus)],
        ["Customer email", 30, (o) => text(email.get(String(o.user)))],
        ["Name", 22, (o) => text(o.address?.name)],
        ["Phone", 14, (o) => text(o.address?.phone)],
        [
          "Address",
          46,
          (o) =>
            text(
              [o.address?.line1, o.address?.line2, o.address?.area]
                .filter(Boolean)
                .join(", "),
            ),
        ],
        ["City", 16, (o) => text(o.address?.city)],
        ["State", 18, (o) => text(o.address?.state)],
        ["PIN", 9, (o) => text(o.address?.pin)],
        [
          "Products",
          50,
          (o) => text(o.items.map((i) => i.quantity + " x " + i.name).join("; ")),
        ],
        ["Subtotal (₹)", 13, (o) => inr(o.subtotal)],
        ["Discount (₹)", 13, (o) => inr(o.discount)],
        ["Coupon", 12, (o) => text(o.coupon)],
        ["Included GST (₹)", 16, (o) => inr(o.gst)],
        ["Shipping (₹)", 13, (o) => inr(o.shipping)],
        ["COD fee (₹)", 12, (o) => inr(o.codFee)],
        ["Total (₹)", 13, (o) => inr(o.total)],
        ["PhonePe reference", 26, (o) => text(o.phonepePaymentId)],
        ["Tracking", 20, (o) => text(o.tracking)],
        ["Test order", 11, (o) => yes(o.testMode)],
        ["Last change (IST)", 19, (o) => when(o.updatedAt)],
      ],
      orders,
    ),
    sheet(
      "Order items",
      [
        ["Placed (IST)", 19, ({ o }) => when(o.createdAt)],
        ["Order ID", 27, ({ o }) => text(o._id)],
        ["Order status", 14, ({ o }) => text(o.status)],
        ["Product", 50, ({ i }) => text(i.name)],
        ["Product ID", 27, ({ i }) => text(i.product)],
        ["Quantity", 10, ({ i }) => ({ value: i.quantity })],
        ["Price (₹)", 12, ({ i }) => inr(i.price)],
        ["Line total (₹)", 14, ({ i }) => inr(i.price * i.quantity)],
        ["GST %", 8, ({ i }) => (i.gstRate == null ? null : { value: i.gstRate })],
      ],
      items,
    ),
    sheet(
      "Customers",
      [
        ["Joined (IST)", 19, (u) => when(u.createdAt)],
        ["Email", 32, (u) => text(u.email)],
        ["Name", 22, (u) => text(u.name)],
        ["Role", 11, (u) => text(u.role)],
        ["Email verified", 14, (u) => yes(u.verified)],
        ["Google sign-in", 14, (u) => yes(u.googleSub)],
        ["Orders", 9, (u) => ({ value: spent.get(String(u._id))?.count ?? 0 })],
        ["Spent (₹)", 13, (u) => inr(spent.get(String(u._id))?.total ?? 0)],
        ["Items in bag", 12, (u) => ({ value: sum(u.cart ?? [], (x) => x.quantity) })],
        ["Wishlist", 10, (u) => ({ value: u.wishlist?.length ?? 0 })],
        ["Saved addresses", 60, (u) => text((u.addresses ?? []).map(where).join(" | "))],
      ],
      users,
    ),
    sheet(
      "Products",
      [
        ["Name", 50, (p) => text(p.name)],
        ["Category", 22, (p) => text(p.category)],
        ["Price (₹)", 12, (p) => inr(p.price)],
        ["MRP (₹)", 12, (p) => inr(p.mrp)],
        ["Stock", 8, (p) => (p.stock == null ? null : { value: p.stock })],
        ["Held for open payments", 22, (p) => ({ value: p.held ?? 0 })],
        ["On sale", 9, (p) => yes(p.active)],
        ["Featured", 10, (p) => yes(p.featured)],
        ["GST %", 8, (p) => (p.gstRate == null ? null : { value: p.gstRate })],
        ["Material", 20, (p) => text(p.material)],
        ["Warranty", 20, (p) => text(p.warranty)],
        ["Page", 50, (p) => text(env.APP_ORIGIN + "/product/" + p.slug)],
        ["Description", 60, (p) => text(p.description)],
        ["Product ID", 27, (p) => text(p._id)],
      ],
      products,
    ),
    sheet(
      "Categories",
      [
        ["Name", 28, (c) => text(c.name)],
        ["Slug", 28, (c) => text(c.slug)],
        ["Shown in store", 15, (c) => yes(c.active)],
      ],
      categories,
    ),
    sheet(
      "Coupons",
      [
        ["Code", 16, (c) => text(c.code)],
        ["Percent", 9, (c) => ({ value: c.percent ?? 0 })],
        ["Max discount (₹)", 16, (c) => inr(c.maxDiscount)],
        ["Min subtotal (₹)", 16, (c) => inr(c.minSubtotal)],
        ["Expires (IST)", 19, (c) => when(c.expires)],
        ["Active", 8, (c) => yes(c.active)],
        ["Max uses (0 = unlimited)", 24, (c) => ({ value: c.maxUses ?? 0 })],
        ["Per customer (0 = unlimited)", 27, (c) => ({ value: c.perUser ?? 0 })],
      ],
      coupons,
    ),
    sheet(
      "Admin activity",
      [
        ["Time (IST)", 19, (a) => when(a.createdAt)],
        ["By", 32, (a) => text(email.get(String(a.actor)))],
        ["Action", 24, (a) => text(a.action)],
        ["Record", 30, (a) => text(a.target)],
      ],
      activity,
    ),
    sheet(
      "Emails",
      [
        ["Queued (IST)", 19, (m) => when(m.createdAt)],
        ["Type", 16, (m) => text(m.template)],
        ["Status", 11, (m) => text(m.status)],
        ["Attempts", 10, (m) => ({ value: m.attempts ?? 0 })],
        ["Error", 24, (m) => text(m.errorCode)],
      ],
      mails,
    ),
  ]).toBuffer();
  return { content, totals };
}
export const reportName = (to) =>
  "bowlistry-report-" + new Date(to.getTime() + IST).toISOString().slice(0, 10) + ".xlsx";

let queued = "";
// Runs with the background work. The key makes sure each week is queued once.
export async function queueWeeklyReport() {
  if (!env.SMTP_USER || !env.SMTP_PASS) return;
  const to = weekEnd();
  const key = "report:" + to.toISOString();
  if (queued === key) return;
  await enqueue(key, env.ADMIN_EMAIL, "report", { to: to.toISOString() });
  queued = key;
}
const rupees = (paise) =>
  "₹" + new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(paise / 100);
export async function reportMail({ to: end }) {
  const to = new Date(end),
    from = new Date(to.getTime() - 7 * DAY);
  const { content, totals: t } = await buildReport(from, to);
  const day = (d) =>
    d.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" });
  const title = "Weekly report: " + day(from) + " to " + day(to);
  const lines = [
    ["Orders", t.orders],
    ["Sales", rupees(t.sales)],
    ["Paid online", rupees(t.online)],
    ["Cash on delivery, still to collect", rupees(t.codDue)],
    ["Cash on delivery, collected", rupees(t.codCollected)],
    ["Unfinished or cancelled orders", t.cancelled],
    ["New customers", t.customers],
    ["Products low on stock", t.lowStock],
  ];
  const note =
    "The attached Excel file holds the full records: orders, customers, products and coupons. It contains customers' personal details, so keep it private.";
  return {
    subject: "Bowlistry " + title.replace("Weekly", "weekly"),
    text: [title, "", ...lines.map((l) => l.join(": ")), "", note].join("\n"),
    html:
      '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;padding:24px 12px;background:#fbf5ea;font-family:Arial,Helvetica,sans-serif;color:#30243f"><div style="max-width:560px;margin:auto;background:#fff;border-radius:18px;padding:28px"><h1 style="margin:0 0 16px;font-size:21px;color:#38245b">' +
      title +
      '</h1><table role="presentation" width="100%" cellpadding="0" cellspacing="0">' +
      lines
        .map(
          ([k, v]) =>
            '<tr><td style="padding:9px 0;border-bottom:1px solid #e6ded2;font-size:14px">' +
            k +
            '</td><td align="right" style="padding:9px 0;border-bottom:1px solid #e6ded2;font-size:15px"><strong>' +
            v +
            "</strong></td></tr>",
        )
        .join("") +
      '</table><p style="margin:18px 0 0;font-size:13px;line-height:20px;color:#665e70">' +
      note +
      "</p></div></body></html>",
    attachments: [{ filename: reportName(to), content }],
  };
}
