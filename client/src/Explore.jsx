import React from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { api } from "./api";
import { useLoad, Feedback } from "./shared";
function Offers({ Card }) {
  const [params] = useSearchParams();
  const page = params.get("page") || "1";
  const { data, error, loading } = useLoad(
    () => api("/products/offers?page=" + encodeURIComponent(page)),
    [page],
  );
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
      ) : data.items.length ? (
        <div className="products">
          {data.items.map((p) => (
            <Card key={p._id} p={p} />
          ))}
        </div>
      ) : (
        <p>
          No discounts today. <Link to="/shop">Shop all finds</Link>
        </p>
      )}
      {data?.pages > 1 && (
        <nav className="pagination" aria-label="Offer pages">
          {data.page > 1 && (
            <Link to={"?page=" + (data.page - 1)}>Previous</Link>
          )}
          <span>
            Page {data.page} of {data.pages}
          </span>
          {data.page < data.pages && (
            <Link to={"?page=" + (data.page + 1)}>Next</Link>
          )}
        </nav>
      )}
    </>
  );
}
function Viral({ Card }) {
  const { data, error, loading } = useLoad(() => api("/products/viral"), []);
  return (
    <>
      <p>
        The finds that make a thumb stop mid-scroll. Picked by us, best shared
        in the family group.
      </p>
      {loading ? (
        <p role="status">Rounding them up…</p>
      ) : error ? (
        <Feedback error={error} />
      ) : (
        <div className="products">
          {data.items.map((p) => (
            <Card key={p._id} p={p} />
          ))}
        </div>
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
    "Travel",
  ],
  [
    "A desk you can clear in a minute",
    "foldable-phone-stand",
    "Start with a phone stand beside the monitor. Route the charging cable to that spot, then put spare adapters in one pouch. At the end of the day, fold the stand and slip it into the pouch too.",
    "Tech",
    "Mobile Holders & Stands",
  ],
  [
    "Make a rainy afternoon a game",
    "magnetic-building-tiles",
    "Pick a shape and build it together. Take turns changing just one tile, then guess what the new creation could be. Check the age guidance on the box before playing.",
    "Toys & Games",
    "Toys",
  ],
];
export default function Explore({ Card, categories = [] }) {
  const path = useLocation().pathname;
  const title = {
    "/journal": "Bowlistry journal",
    "/offers": "Offers",
    "/viral": "Viral products",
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
      ) : path === "/viral" ? (
        <Viral Card={Card} />
      ) : (
        <div className="stories">
          {stories.map(([title, slug, body, c, fallback]) => {
            const category =
              categories.find((item) => item.name === c) ??
              categories.find((item) => item.name === fallback);
            return (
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
                  to={category ? "/category/" + category.slug : "/shop"}
                >
                  Explore {category?.name ?? "all finds"} →
                </Link>
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}
