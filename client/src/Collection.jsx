import { Delivery } from "./Postal";
import { requestAdd } from "./BagSession";
import React, { useRef, useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { api, money } from "./api";
import { useShop } from "./store";
import { motion, useReducedMotion, animate } from "framer-motion";
export function Photo({ p, index = 0, ...props }) {
  const [loaded, set] = useState("");
  const src = p.images?.[index];
  const url =
    !src || src.startsWith("/product-placeholder")
      ? "/products/" +
        p.slug +
        "/" +
        ["front", "side", "detail"][index] +
        ".webp"
      : src;
  return (
    <img
      width="1200"
      height="1200"
      loading="lazy"
      data-loaded={loaded === url}
      src={url}
      alt={
        p.name +
        " — " +
        (src?.endsWith("-details.webp")
          ? "product details"
          : src?.endsWith("-scene.webp")
            ? "in use"
            : ["front", "side", "detail"][index] || "view " + (index + 1))
      }
      onLoad={() => set(url)}
      onError={(e) => {
        if (!e.target.src.endsWith("/product-placeholder.png"))
          e.target.src = "/product-placeholder.png";
      }}
      {...props}
    />
  );
}
export function Gallery({ p }) {
  const [index, set] = useState(0),
    start = useRef();
  return (
    <div>
      <div
        className="zoom"
        onTouchStart={(e) => (start.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          const dx = start.current - e.changedTouches[0].clientX;
          if (Math.abs(dx) > 40)
            set((index + Math.sign(dx) + p.images.length) % p.images.length);
        }}
        onMouseMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          e.currentTarget.firstChild.style.transformOrigin =
            e.clientX - r.x + "px " + (e.clientY - r.y) + "px";
        }}
      >
        <Photo p={p} index={index} className="detail-image" />
      </div>
      <div className="thumbs">
        {p.images.map((src, i) => (
          <button key={src} aria-pressed={i === index} onClick={() => set(i)}>
            <Photo p={p} index={i} />
          </button>
        ))}
      </div>
    </div>
  );
}
export function Purchase({ p, fly }) {
  const [qty, set] = useState(1),
    [pack, setPack] = useState(1),
    maxStock = p.stock;
  const inBag = useShop(
    (s) => s.cart.find((x) => x._id === p._id)?.quantity || 0,
  );
  const available = Math.max(0, Math.min(10, p.stock) - inBag);
  const size = pack <= available ? pack : 1;
  const units = Math.min(qty, Math.floor(available / size)) * size;
  return (
    <>
      {available > 0 ? (
        <div className="pack">
          <label>
            Pack size
            <select
              value={size}
              onChange={(e) => {
                setPack(+e.target.value);
                set(1);
              }}
            >
              {[1, 2, 3]
                .filter((n) => n <= available)
                .map((n) => (
                  <option key={n} value={n}>
                    {n === 1 ? "Single" : n + " units"}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Quantity
            <select value={units / size} onChange={(e) => set(+e.target.value)}>
              {Array.from({ length: Math.floor(available / size) }, (_, i) => (
                <option key={i}>{i + 1}</option>
              ))}
            </select>
          </label>
        </div>
      ) : null}
      <div className="buy">
        <button
          className="btn"
          disabled={!units}
          onClick={(e) => {
            requestAdd(p, units, e, fly);
          }}
        >
          {units
            ? "Add to bag · " + money(p.price * units)
            : p.stock
              ? "Bag limit reached"
              : "Out of stock"}
        </button>
      </div>
      <Delivery />
    </>
  );
}
export function Rail({ title, items, Card, children }) {
  return (
    <motion.section
      className="section"
      initial={{ opacity: 0, y: 15 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
    >
      <h2>{title}</h2>
      {children}
      <div className="products">
        {items?.map((p) => (
          <Card key={p._id} p={p} />
        ))}
      </div>
    </motion.section>
  );
}
export function Related({ p, Card }) {
  const [items, set] = useState([]);
  useEffect(() => {
    let active = true;
    api("/products?category=" + encodeURIComponent(p.category))
      .then((d) => {
        if (active) set(d.items.filter((x) => x._id !== p._id).slice(0, 4));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [p]);
  return items.length ? (
    <Rail title="You might also like" items={items} Card={Card} />
  ) : null;
}
export function Highlights({ Card, items }) {
  const [data, set] = useState();
  useEffect(() => {
    api("/products/highlights")
      .then(set)
      .catch(() => {});
  }, []);
  if (!data) return null;
  const offers = items
    .filter((p) => p.stock && p.price < p.mrp)
    .sort((a, b) => a.price / a.mrp - b.price / b.mrp)
    .slice(0, 5);
  return (
    <>
      <Rail title="New arrivals" items={data.newest} Card={Card} />
      {data.popular.length > 0 && (
        <Rail title="Bestsellers" items={data.popular} Card={Card} />
      )}
      {offers.length > 0 && (
        <Rail title="Special offers" items={offers} Card={Card} />
      )}
    </>
  );
}
export function Count({ value }) {
  const ref = useRef(),
    reduced = useReducedMotion();
  useEffect(() => {
    if (reduced) return;
    const a = animate(0, value, {
      duration: 0.7,
      onUpdate: (n) => {
        if (ref.current)
          ref.current.textContent = Math.round(n).toLocaleString("en-IN");
      },
    });
    return () => a.stop();
  }, [value, reduced]);
  return <b ref={ref}>{value.toLocaleString("en-IN")}</b>;
}
