import React, { useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { useSeo } from "./Seo.jsx";
import { routeMeta } from "../../shared/seo.js";
const labels = {
  faq: "FAQ",
  register: "Create account",
  login: "Sign in",
  verify: "Verify email",
  reset: "Reset password",
  forgot: "Forgot password",
  track: "Order tracking",
  success: "Order confirmation",
  terms: "Terms of use",
  privacy: "Privacy and cookies",
  returns: "Returns and refunds",
  admin: "Admin dashboard",
};
export function Trail() {
  const { pathname, search } = useLocation();
  const [root, leaf] = pathname.split("/").filter(Boolean);
  const last = pathname.split("/").filter(Boolean).at(-1) || "";
  const known =
    "shop product category search cart checkout wishlist order account admin login register forgot reset verify forgot-password journal offers gift-cards about contact faq shipping returns privacy terms"
      .split(" ")
      .includes(root);
  let text = last;
  try {
    text = decodeURIComponent(last);
  } catch {}
  const title = !root
    ? "Everyday essentials. Extraordinary finds."
    : !known
      ? "Page not found"
      : labels[last] ||
        (root === "order"
          ? "Order status"
          : text.replaceAll("-", " ").replace(/^./, (s) => s.toUpperCase()));
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname, search]);
  // Route defaults; product and category pages refine them once their data loads.
  useSeo(routeMeta(pathname, location.origin, known ? title : ""));
  if (!root) return null;
  return (
    <nav aria-label="Breadcrumb" className="trail">
      <Link to="/">Home</Link>
      {["category", "product", "search"].includes(root) && (
        <Link to="/shop">Shop</Link>
      )}
      {((root === "account" && leaf) || root === "order") && (
        <Link to="/account">Account</Link>
      )}
      {root === "order" && <Link to="/account/orders">Orders</Link>}
      <span aria-current="page">{title}</span>
    </nav>
  );
}
