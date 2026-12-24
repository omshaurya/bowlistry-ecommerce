import React, { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  BadgePercent,
  ChevronDown,
  Flame,
  IndianRupee,
  NotebookPen,
  Search,
  Sparkles,
} from "lucide-react";
import { api, money } from "./api";

const collections = [
  ["/viral", "Viral products", "Our scroll-stopping picks", Flame],
  ["/shop?sort=latest", "New arrivals", "The latest finds first", Sparkles],
  ["/offers", "Offers", "In-stock finds below MRP", BadgePercent],
  ["/shop?max=50000", "Under ₹500", "Little treats", IndianRupee],
  ["/shop?max=100000", "Under ₹1,000", "Easy gifts and upgrades", IndianRupee],
  ["/journal", "Journal", "Ideas for home, travel and play", NotebookPen],
];
// `menu` is "", "categories", "collections" or "all" (the phone menu, which shows both).
export function Nav({ categories, menu, setMenu }) {
  const [filter, setFilter] = useState("");
  const box = useRef(null);
  useEffect(() => {
    if (!menu) {
      setFilter("");
      return;
    }
    const key = (e) => {
      if (e.key !== "Escape") return;
      setMenu("");
      document.querySelector('header [data-menu="' + menu + '"]')?.focus();
    };
    const outside = (e) => {
      if (!e.target.closest("header")) setMenu("");
    };
    document.addEventListener("keydown", key);
    document.addEventListener("pointerdown", outside);
    return () => {
      document.removeEventListener("keydown", key);
      document.removeEventListener("pointerdown", outside);
    };
  }, [menu]);
  const show = (name) => menu === name || menu === "all";
  const q = filter.trim().toLowerCase();
  const list = categories.filter((c) => c.name.toLowerCase().includes(q));
  const trigger = (name, label) => (
    <button
      data-menu={name}
      aria-expanded={menu === name}
      aria-controls="site-menu"
      onClick={() => setMenu(menu === name ? "" : name)}
    >
      {label} <ChevronDown size={16} aria-hidden="true" />
    </button>
  );
  return (
    <>
      <nav className="site-nav" aria-label="Main navigation">
        {trigger("categories", "Categories")}
        {trigger("collections", "Collections")}
        <Link to="/viral">
          <Flame size={16} aria-hidden="true" /> Viral products
        </Link>
      </nav>
      <div
        id="site-menu"
        className="site-menu"
        hidden={!menu}
        ref={box}
        data-lenis-prevent
        onClick={(e) => e.target.closest("a") && setMenu("")}
      >
        {show("collections") && (
          <section aria-label="Collections">
            <h2>Collections</h2>
            <div className="menu-collections">
              {collections.map(([to, name, note, Icon]) => (
                <Link key={to} to={to}>
                  <Icon aria-hidden="true" />
                  <span>
                    <strong>{name}</strong>
                    <small>{note}</small>
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}
        {show("categories") && (
          <section aria-label="Categories">
            <div className="menu-title">
              <h2>Categories</h2>
              {categories.length > 18 && (
                <input
                  type="search"
                  aria-label="Find a category"
                  placeholder="Find a category"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                />
              )}
              <Link to="/shop">Shop everything →</Link>
            </div>
            <div className="menu-categories">
              {list.map((c) => (
                <Link key={c._id} to={"/category/" + encodeURIComponent(c.slug)}>
                  <img src={c.image} alt="" width="48" height="48" loading="lazy" />
                  {c.name}
                </Link>
              ))}
            </div>
            {!list.length && <p>No category matches.</p>}
          </section>
        )}
      </div>
    </>
  );
}
export function SearchBox({ onOpen }) {
  const [q, setQ] = useState(""),
    [found, setFound] = useState(null),
    [open, setOpen] = useState(false),
    [active, setActive] = useState(-1);
  const turn = useRef(0),
    box = useRef(null);
  const nav = useNavigate();
  const term = q.trim();
  useEffect(() => {
    const mine = ++turn.current;
    setActive(-1);
    if (term.length < 2) {
      setFound(null);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const r = await api("/products/suggest?q=" + encodeURIComponent(term));
        // A slower, older reply must not replace a newer one.
        if (mine === turn.current) setFound(r.items);
      } catch {
        if (mine === turn.current) setFound(null);
      }
    }, 180);
    return () => clearTimeout(timer);
  }, [term]);
  useEffect(() => {
    const outside = (e) => !box.current?.contains(e.target) && setOpen(false);
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, []);
  function go(to) {
    setOpen(false);
    setQ("");
    document.activeElement?.blur();
    nav(to);
  }
  const shown = open && found !== null && term.length >= 2;
  return (
    <form
      className="search"
      role="search"
      ref={box}
      onBlur={(e) =>
        e.relatedTarget && !box.current.contains(e.relatedTarget) && setOpen(false)
      }
      onSubmit={(e) => {
        e.preventDefault();
        if (shown && found[active]) go("/product/" + found[active].slug);
        else if (term) go("/search?q=" + encodeURIComponent(term));
      }}
    >
      <Search size={18} aria-hidden="true" />
      <input
        role="combobox"
        aria-label="Search products"
        aria-expanded={shown}
        aria-controls="search-results"
        aria-autocomplete="list"
        aria-activedescendant={shown && active >= 0 ? "hit-" + active : undefined}
        autoComplete="off"
        maxLength={80}
        placeholder="Search products"
        value={q}
        onFocus={() => {
          setOpen(true);
          onOpen();
        }}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") setOpen(false);
          if (!shown || !found.length) return;
          const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
          if (!step) return;
          e.preventDefault();
          // -1 is "no suggestion chosen", so Enter then searches for the typed words.
          setActive(((active + 1 + step + found.length + 1) % (found.length + 1)) - 1);
        }}
      />
      {shown && (
        <div className="search-results">
          <div id="search-results" role="listbox" aria-label="Suggestions">
            {found.map((p, i) => (
              <Link
                key={p.slug}
                id={"hit-" + i}
                role="option"
                aria-selected={i === active}
                tabIndex={-1}
                to={"/product/" + p.slug}
                onClick={(e) => {
                  e.preventDefault();
                  go("/product/" + p.slug);
                }}
              >
                <img src={p.image} alt="" width="44" height="44" />
                <span>
                  <strong>{p.name}</strong>
                  <small>{p.category}</small>
                </span>
                <b>{money(p.price)}</b>
              </Link>
            ))}
          </div>
          <button type="submit">
            {found.length
              ? "See all results for “" + term + "”"
              : "No quick match. Search for “" + term + "”"}
          </button>
        </div>
      )}
    </form>
  );
}
