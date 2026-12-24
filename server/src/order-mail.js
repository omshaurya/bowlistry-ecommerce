// The "order placed" email. The moving picture is a GIF because Gmail and Outlook strip CSS
// animation; its first frame is the finished scene, so a still still makes sense.
const e = (x) =>
  String(x ?? "").replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
const money = (paise) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: paise % 100 ? 2 : 0,
  }).format(paise / 100);
const absolute = (origin, src) => new URL(src, origin + "/").href;

// images: product id -> image path. trustFee: the waived amount, in paise.
// customer: set for the copy that goes to the store owner.
export function orderMail(
  order,
  { images = {}, origin, trustFee = 0, customer },
) {
  const owner = customer !== undefined;
  const cod = order.method === "cod";
  const link = origin + (owner ? "/admin" : "/order/" + order.id + "/track");
  const action = owner ? "Open admin" : "Track your order";
  const a = order.address ?? {};
  const placed = new Date(order.createdAt ?? Date.now()).toLocaleString(
    "en-IN",
    { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" },
  );
  const title = owner
    ? "New order: " + money(order.total)
    : "Order placed successfully!";
  const lead = owner
    ? cod
      ? "Cash on delivery. Collect " + money(order.total) + " on delivery."
      : "Paid online through PhonePe. Ready to pack."
    : cod
    ? "Your order is confirmed. Pay " +
      money(order.total) +
      " when it reaches you. We trust you. No pressure."
    : "Your payment of " +
      money(order.total) +
      " went through and your order is confirmed.";
  const waived = cod && !order.codFee && trustFee > 0;
  // [label, amount, crossed-out amount]
  const totals = [
    ["Subtotal", money(order.subtotal)],
    ...(order.discount
      ? [
          [
            "Discount" + (order.coupon ? " (" + order.coupon + ")" : ""),
            "−" + money(order.discount),
          ],
        ]
      : []),
    ["Shipping", order.shipping ? money(order.shipping) : "Free"],
    ...(order.codFee ? [["Cash on delivery fee", money(order.codFee)]] : []),
    ...(waived ? [["Trust fee", money(0), money(trustFee)]] : []),
  ];
  const address = [
    a.name,
    a.line1,
    a.line2,
    a.area,
    [a.city, a.state, a.pin].filter(Boolean).join(", "),
    a.phone && "Phone: " + a.phone,
  ].filter(Boolean);
  const paid = cod ? "Cash on delivery" : "Paid online through PhonePe";
  const font = "font-family:Arial,Helvetica,sans-serif;";
  const row = (label, value, was) =>
    '<tr><td style="' + font + 'padding:6px 0;font-size:14px;color:#665e70">' +
    e(label) +
    '</td><td align="right" style="' + font + 'padding:6px 0;font-size:14px;color:#30243f">' +
    (was ? '<s style="color:#665e70">' + e(was) + "</s> " : "") +
    (was ? '<strong style="color:#1b7a4d">' + e(value) + "</strong>" : e(value)) +
    "</td></tr>";
  const items = order.items
    .map((i, n) => {
      const src = images[String(i.product)];
      return (
        '<tr class="item" style="animation-delay:' + (0.15 + n * 0.12).toFixed(2) + 's">' +
        '<td width="76" valign="top" style="padding:12px 0;border-bottom:1px solid #e6ded2">' +
        (src
          ? '<img src="' + e(absolute(origin, src)) + '" width="64" height="64" alt="" style="display:block;width:64px;height:64px;border-radius:10px;object-fit:cover;background:#f1e9fd">'
          : "") +
        '</td><td valign="top" style="' + font + 'padding:12px 0;border-bottom:1px solid #e6ded2;font-size:15px;line-height:21px;color:#30243f"><strong>' +
        e(i.name) +
        '</strong><br><span style="font-size:13px;color:#665e70">' +
        e(i.quantity) + " × " + e(money(i.price)) +
        '</span></td><td align="right" valign="top" style="' + font + 'padding:12px 0 12px 12px;border-bottom:1px solid #e6ded2;font-size:15px;line-height:21px;color:#30243f;white-space:nowrap"><strong>' +
        e(money(i.price * i.quantity)) +
        "</strong></td></tr>"
      );
    })
    .join("");
  const heading = (text) =>
    '<h2 style="' + font + 'margin:28px 0 8px;font-size:17px;color:#38245b">' + e(text) + "</h2>";
  const html =
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' +
    e(title) +
    "</title><style>@keyframes rise{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}@media (prefers-reduced-motion:no-preference){.item{animation:rise .5s ease-out both}}@media (max-width:480px){.pad{padding-left:20px!important;padding-right:20px!important}}</style></head>" +
    '<body style="margin:0;padding:0;background:#fbf5ea"><div style="display:none;max-height:0;overflow:hidden">' +
    e(lead) +
    '</div><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fbf5ea"><tr><td align="center" style="padding:24px 12px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:18px;overflow:hidden">' +
    (owner
      ? ""
      : '<tr><td style="background:#38245b"><img src="' +
        e(origin + "/email/order-placed.gif") +
        '" width="600" alt="Your parcel, packed and ticked off" style="' + font + 'display:block;width:100%;height:auto;border:0;color:#ffffff;font-size:15px"></td></tr>') +
    '<tr><td class="pad" style="padding:28px 32px 32px"><h1 style="' + font + 'margin:0 0 10px;font-size:26px;line-height:32px;color:#38245b">' +
    e(title) +
    '</h1><p style="' + font + 'margin:0 0 14px;font-size:15px;line-height:23px;color:#30243f">' +
    e(lead) +
    "</p>" +
    (order.testMode
      ? '<p style="' + font + 'margin:0 0 14px;padding:10px 14px;background:#fff1d6;border-radius:8px;font-size:14px;color:#5c3d00">Test order. No money was charged.</p>'
      : "") +
    '<p style="' + font + 'margin:0;font-size:13px;line-height:20px;color:#665e70">Order ' +
    e(order.id) + "<br>" + e(placed) +
    "</p>" +
    heading(owner ? "Products" : "What you ordered") +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0">' + items + "</table>" +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:12px">' +
    totals.map((t) => row(...t)).join("") +
    '<tr><td style="' + font + 'padding:12px 0 0;border-top:2px solid #ffbb45;font-size:17px;color:#38245b"><strong>' +
    (cod ? "To pay on delivery" : "Total paid") +
    '</strong></td><td align="right" style="' + font + 'padding:12px 0 0;border-top:2px solid #ffbb45;font-size:17px;color:#38245b"><strong>' +
    e(money(order.total)) +
    "</strong></td></tr></table>" +
    heading("Payment") +
    '<p style="' + font + 'margin:0;font-size:14px;line-height:22px;color:#30243f">' + e(paid) +
    (!cod && order.phonepePaymentId ? "<br>Reference: " + e(order.phonepePaymentId) : "") +
    "</p>" +
    (owner
      ? heading("Customer") +
        '<p style="' + font + 'margin:0;font-size:14px;line-height:22px;color:#30243f">' +
        e(customer || "Account deleted") +
        "</p>"
      : "") +
    heading("Delivering to") +
    '<p style="' + font + 'margin:0 0 26px;font-size:14px;line-height:22px;color:#30243f">' +
    address.map(e).join("<br>") +
    '</p><a href="' + e(link) + '" style="' + font + 'display:inline-block;background:#38245b;color:#ffffff;padding:14px 26px;border-radius:999px;font-size:15px;font-weight:bold;text-decoration:none">' + e(action) + "</a>" +
    '</td></tr></table><p style="' + font + 'margin:18px 0 0;font-size:12px;color:#665e70">Bowlistry. Everyday essentials. Extraordinary finds.</p></td></tr></table></body></html>';
  const text = [
    title,
    lead,
    ...(order.testMode ? ["Test order. No money was charged."] : []),
    "",
    "Order " + order.id,
    placed,
    "",
    ...order.items.map(
      (i) => i.quantity + " x " + i.name + ": " + money(i.price * i.quantity),
    ),
    "",
    ...totals.map(
      ([k, v, was]) => k + ": " + v + (was ? " (was " + was + ")" : ""),
    ),
    (cod ? "To pay on delivery: " : "Total paid: ") + money(order.total),
    "Payment: " + paid,
    "",
    ...(owner ? ["Customer: " + (customer || "Account deleted"), ""] : []),
    "Delivering to:",
    ...address,
    "",
    action + ": " + link,
  ].join("\n");
  const more = order.items.length - 1;
  return {
    subject: owner
      ? "New order " +
        money(order.total) +
        (cod ? " (COD): " : " (paid): ") +
        order.items[0]?.name +
        (more > 0 ? " + " + more + " more" : "")
      : "Your Bowlistry order is placed",
    text,
    html,
  };
}
