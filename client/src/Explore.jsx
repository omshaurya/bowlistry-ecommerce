import React from "react";
import { Link, useLocation } from "react-router-dom";
import { api } from "./api";
import { useLoad, Feedback } from "./shared";
function Offers({ Card }) {
  const { data, error, loading } = useLoad(async () => {
    const first = await api("/products");
    const rest = await Promise.all(
      Array.from({ length: first.pages - 1 }, (_, i) =>
        api("/products?page=" + (i + 2)),
      ),
    );
    return [first, ...rest]
      .flatMap((r) => r.items)
      .filter((p) => p.stock && p.mrp > p.price)
      .sort((a, b) => a.price / a.mrp - b.price / b.mrp);
  }, []);
  return (
    <>
      <p>
        In-stock finds below MRP, starting with the biggest percentage savings.
        Apply any coupon in your bag to check the final total.
      </p>
      {loading ? (
        <p role="status">Checking prices…</p>
      ) : error ? (
        <Feedback error={error} />
      ) : data.length ? (
        <div className="products">
          {data.map((p) => (
            <Card key={p._id} p={p} />
          ))}
        </div>
      ) : (
        <p>
          No discounts today. <Link to="/shop">Shop all finds</Link>
        </p>
      )}
    </>
  );
}
const stories = [
  [
    "A weekend in one bag",
    "travel-packing-cubes",
    "Put tomorrow’s outfit in a small packing cube. Roll the remaining clothes into a second one and keep a folded tote handy for the return trip. You can unpack the first night without opening every zip.",
    "Accessories",
  ],
  [
    "A desk you can clear in a minute",
    "foldable-phone-stand",
    "Start with a phone stand beside the monitor. Route the charging cable to that spot, then put spare adapters in one pouch. At the end of the day, fold the stand and slip it into the pouch too.",
    "Tech",
  ],
  [
    "Make a rainy afternoon a game",
    "magnetic-building-tiles",
    "Pick a shape and build it together. Take turns changing just one tile, then guess what the new creation could be. Check the age guidance on the box before playing.",
    "Toys & Games",
  ],
];
export default function Explore({ Card }) {
  const path = useLocation().pathname;
  const title = {
    "/journal": "Bowlistry journal",
    "/offers": "Offers",
  }[path];
  return (
    <main className="section">
      <span className="eyebrow">Bowlistry India</span>
      <h1>{title || "Page not found"}</h1>
      {!title ? (
        <div className="panel">
          <span className="eyebrow">404</span>
          <h2>Let’s find your way back.</h2>
          <p>
            This address may have changed. Try searching above or browse the
            collection.
          </p>
          <Link className="btn" to="/shop">
            Shop all finds
          </Link>{" "}
          <Link className="textlink" to="/">
            Return home
          </Link>
        </div>
      ) : path === "/offers" ? (
        <Offers Card={Card} />
      ) : (
        <div className="stories">
          {stories.map(([title, slug, body, c]) => (
            <article key={slug} className="panel">
              <img
                loading="lazy"
                width="1200"
                height="1200"
                src={"/products/" + slug + "/front.webp"}
                alt={slug.replaceAll("-", " ")}
              />
              <h2>{title}</h2>
              <p>{body}</p>
              <Link
                className="textlink"
                to={"/category/" + encodeURIComponent(c)}
              >
                Explore {c} →
              </Link>
            </article>
          ))}
        </div>
      )}
    </main>
  );
}
