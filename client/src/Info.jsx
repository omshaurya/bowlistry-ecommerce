import React, { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { api } from "./api";
const pages = {
  about: [
    "About Bowlistry",
    "Everyday essentials. Extraordinary finds.",
    "We curate practical upgrades for Indian homes, from a desk light for late evenings to packing cubes for the next family trip. Explore six collections and compare materials, prices and product features.",
    "Explore Health and Beauty for personal routines, Lifestyle and Accessories for home and travel, or Tech and Toys & Games for a little weekend fun. We put the useful details together so you can compare before you decide.",
  ],
  shipping: [
    "Shipping across India",
    "Delivery costs ₹69 below ₹999 after discounts and is free from ₹999. Check the summary after applying a coupon.",
    "Use a six-digit Indian PIN, a ten-digit mobile number and a complete street address. A valid PIN format does not confirm courier coverage. Test orders do not ship. To check an earlier shipment, open Account → Orders and select your order.",
  ],
  returns: [
    "Returns & refunds",
    "If something arrives damaged, incomplete or different from your order, keep the packaging and contact us with your order reference.",
    "We’ll review the issue and confirm eligibility, pickup instructions and any refund details. Please wait for instructions before shipping anything back.",
    "There is nothing to return or refund on a test order. For an earlier paid purchase, include the item name and order date in your request. We will confirm the applicable return window and refund method after reviewing the order. Never send a UPI PIN or OTP.",
  ],
  terms: [
    "Store terms",
    "Check the item, quantity, address and final amount before placing an order. Prices are displayed in Indian rupees. Stock and discounts are checked again at checkout.",
    "Test orders are simulations. No payment is collected or delivery arranged. Catalogue imagery is illustrative.",
    "Use an account you control. Keep login and verification codes private. Coupons are subject to expiry, minimum spend and a discount cap. Stock is held temporarily while payment is pending.",
  ],
  faq: ["Frequently asked questions"],
  contact: [
    "Contact us",
    "Include your order reference if you have one. Never include passwords or payment details.",
  ],
};
export default function Info() {
  const path = useLocation().pathname.slice(1),
    [title, ...copy] = pages[path],
    [status, set] = useState("");
  async function submit(e) {
    e.preventDefault();
    const form = e.currentTarget;
    set("Saving…");
    try {
      await api("/contact", {
        method: "POST",
        body: Object.fromEntries(new FormData(form)),
      });
      form.reset();
      set("Message saved for the store team.");
    } catch (e) {
      set(e.message);
    }
  }
  return (
    <main className="section policy">
      <span className="eyebrow">Bowlistry</span>
      <h1>{title}</h1>
      {copy.map((s) => (
        <p key={s}>{s}</p>
      ))}
      {path === "faq" &&
        [
          [
            "Will my card or UPI account be charged?",
            "Test mode simulates payment. In live mode, payments are processed through Razorpay.",
          ],
          [
            "How much is shipping?",
            "Test mode uses ₹69 below ₹999 after discounts. At ₹999 or more, shipping is free.",
          ],
          [
            "What PIN should I enter?",
            "Use a six-digit Indian PIN beginning with 1–9. The postal directory suggests your district and state.",
          ],
          [
            "Can I check out as a guest?",
            "Sign in to add products and check out. Your orders appear under Account → Orders.",
          ],
          [
            "Can I use Google?",
            "When available, select Continue with Google on the sign-in page. If you first registered with a password, keep using that method.",
          ],
          [
            "How do I change a saved address?",
            "Open Account → Addresses, add the new address and remove the previous one. Existing orders are unchanged.",
          ],
          [
            "What happens to my wishlist?",
            "Guest favourites stay in this browser. Signed-in favourites are saved to your account.",
          ],
          [
            "How do I turn off the bells?",
            "Press the speaker button. The cursor button beside it switches between the Santa cursor and a normal cursor, and the snowflake turns the snow on or off.",
          ],
          [
            "Where is my order?",
            "Open My account and select your order to check the latest status and tracking reference.",
          ],
          [
            "How do I use a coupon?",
            "Enter your code in the bag and select Apply. Review the discount before checkout.",
          ],
          [
            "Can I shop without signing in?",
            "Browse and save favourites as a guest. Sign in to add items and check out.",
          ],
          [
            "How can I request a return?",
            "Contact the store with your order reference and a description of the issue.",
          ],
        ].map(([q, a]) => (
          <details key={q}>
            <summary>{q}</summary>
            <p>{a}</p>
          </details>
        ))}
      {path === "contact" && (
        <form className="panel" onSubmit={submit}>
          <label>
            Email
            <input type="email" name="email" required />
          </label>
          <label>
            Message
            <textarea name="message" minLength={5} maxLength={2000} required />
          </label>
          <button disabled={status === "Saving…"} className="btn">
            Send message
          </button>
          <p role="status">{status}</p>
        </form>
      )}
      <Link className="textlink" to={path === "contact" ? "/shop" : "/contact"}>
        {path === "contact" ? "Browse the shop" : "Contact us"} →
      </Link>
    </main>
  );
}
