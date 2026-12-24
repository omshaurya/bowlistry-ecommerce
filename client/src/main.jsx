import { pay } from "./payment";
import { OrderPlaced } from "./OrderPlaced";
import Postal from "./Postal";
import { requestAdd, BagSession } from "./BagSession";
import { Google } from "./Google";
import { Navigate } from "react-router-dom";
import Music from "./Music";
import { Trail } from "./Trail";
import React, { useEffect, useState, useRef, useCallback } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Routes,
  Route,
  Link,
  NavLink,
  useNavigate,
  useLocation,
  useParams,
  useSearchParams,
} from "react-router-dom";
import {
  motion,
  AnimatePresence,
  MotionConfig,
  useReducedMotion,
} from "framer-motion";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import {
  ShoppingBag,
  Search,
  Heart,
  User,
  Sun,
  Moon,
  Menu,
  X,
  ArrowUpRight,
  ArrowRight,
  ArrowUp,
  Truck,
  ShieldCheck,
  Sparkles,
  Star,
  ChevronRight,
  Minus,
  Plus,
  Package,
  Settings,
  LogOut,
  MapPin,
  LayoutGrid,
  UserRound,
  BadgeCheck,
  KeyRound,
  Download,
  Trash2,
} from "lucide-react";
import { api, authStore, initAuth, money } from "./api";
import { useShop } from "./store";
import "./styles.css";
import "@fontsource-variable/dm-sans/index.css";
import "@fontsource-variable/playfair-display/index.css";
import "./premium.css";
import "./pages.css";
import {
  Photo,
  Gallery,
  Purchase,
  Related,
  Highlights,
  Count,
} from "./Collection";
import { CursorToggle, Effects, FestiveToggle } from "./Effects";
import { Consent, ConsentSettings } from "./Consent";
// After a deploy, a tab opened on the old version asks for page files that no longer exist.
// Reload once to pick up the new version instead of showing a broken page.
window.addEventListener("vite:preloadError", (e) => {
  const last = Number(sessionStorage.getItem("updateReload") || 0);
  if (Date.now() - last < 30000) return;
  e.preventDefault();
  sessionStorage.setItem("updateReload", String(Date.now()));
  location.reload();
});
const Explore = React.lazy(() => import("./Explore"));
const Info = React.lazy(() => import("./Info"));

gsap.registerPlugin(ScrollTrigger);
import { Button, Feedback, useLoad } from "./shared";
import { useSeo } from "./Seo.jsx";
import {
  productMeta,
  categoryMeta,
  notFoundMeta,
  SOCIAL,
} from "../../shared/seo.js";
const Admin = React.lazy(() => import("./Admin"));
function Skeleton() {
  return (
    <div className="products">
      {Array.from({ length: 8 }, (_, i) => (
        <div key={i} className="skeleton" aria-label="Loading product" />
      ))}
    </div>
  );
}
const Catalog = React.createContext([]);
function Header() {
  const categories = React.useContext(Catalog);
  const location = useLocation();
  useEffect(() => {
    setMenu(false);
  }, [location]);
  const { cart, dark, toggleDark, setDrawer } = useShop();
  const user = authStore((s) => s.user);
  const [q, setQ] = useState(""),
    [menu, setMenu] = useState(false);
  const navigate = useNavigate();
  return (
    <>
      <div className="topline">
        BOWLISTRY · EVERYDAY ESSENTIALS. EXTRAORDINARY FINDS.
      </div>
      <header>
        <Link className="brand" to="/">
          <img src="/brand-logo.webp" width="37" height="37" alt="" />
          Bowlistry<span>.</span>
        </Link>
        <button
          className="browse"
          aria-expanded={menu}
          onClick={() => setMenu(!menu)}
        >
          Collections ⌄
        </button>
        <nav aria-label="Main navigation" className={menu ? "nav open" : "nav"}>
          <Link to="/shop">Shop all</Link>
          <Link to="/offers">Offers</Link>
          <Link to="/journal">Journal</Link>
          {categories.map((c) => (
            <NavLink
              key={c._id}
              onClick={() => setMenu(false)}
              to={"/category/" + encodeURIComponent(c.slug)}
            >
              {c.name}
            </NavLink>
          ))}
        </nav>
        <form
          className="search"
          onSubmit={(e) => {
            e.preventDefault();
            navigate("/search?q=" + encodeURIComponent(q));
            setMenu(false);
          }}
        >
          <Search size={18} />
          <input
            aria-label="Search products"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Find your next favourite"
          />
        </form>
        <div className="actions">
          <CursorToggle />
          <Music />
          <FestiveToggle />
          <button aria-label="Toggle colour mode" onClick={toggleDark}>
            {dark ? <Sun /> : <Moon />}
          </button>
          <Link aria-label="Wishlist" to="/wishlist">
            <Heart />
          </Link>
          <Link to="/account" aria-label={user ? "My account" : "Sign in"}>
            <User />
          </Link>
          <button
            aria-label="Open shopping cart"
            id="cart-target"
            onClick={() => setDrawer(true)}
            className="cart-trigger"
          >
            <ShoppingBag />
            <span key={cart.reduce((a, b) => a + b.quantity, 0)}>
              {cart.reduce((a, b) => a + b.quantity, 0)}
            </span>
          </button>
          <button
            className="mobile-menu"
            aria-label="Toggle navigation"
            aria-expanded={menu}
            onClick={() => setMenu(!menu)}
          >
            <Menu />
          </button>
        </div>
      </header>
    </>
  );
}
function fly(e) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const img = e.currentTarget.closest(".product,.detail")?.querySelector("img"),
    cart = document.querySelector("#cart-target");
  if (!img || !cart) return;
  const a = img.getBoundingClientRect(),
    b = cart.getBoundingClientRect();
  const clone = img.cloneNode();
  Object.assign(clone.style, {
    position: "fixed",
    left: a.left + "px",
    top: a.top + "px",
    width: a.width + "px",
    height: a.height + "px",
    zIndex: 2000,
    borderRadius: "50%",
    pointerEvents: "none",
  });
  document.body.append(clone);
  gsap.to(clone, {
    x: b.left - a.left,
    y: b.top - a.top,
    scale: 0.12,
    opacity: 0.2,
    duration: 0.6,
    ease: "power2.inOut",
    onComplete: () => clone.remove(),
  });
}
function Card({ p }) {
  const { add, wishlist, toggleWish } = useShop();
  const user = authStore((s) => s.user);
  const selected = user
    ? user.wishlist?.includes(p._id)
    : wishlist.includes(p._id);
  const [err, setErr] = useState("");
  const wish = async () => {
    if (!user) return toggleWish(p._id);
    try {
      authStore
        .getState()
        .setUser(await api("/auth/wishlist/" + p._id, { method: "POST" }));
    } catch (e) {
      setErr(e.message);
    }
  };
  return (
    <article className="product">
      <div className="product-media">
        <Link to={"/product/" + p.slug}>
          <Photo p={p} />
          {p.images.length > 1 && (
            <Photo p={p} index={1} className="alternate" />
          )}
        </Link>
        {p.mrp > p.price && (
          <motion.span
            initial={{ scale: 0.8 }}
            animate={{ scale: 1 }}
            className="discount"
          >
            {Math.round(100 * (1 - p.price / p.mrp))}% OFF
          </motion.span>
        )}
        <button
          className={"heart " + (selected ? "selected" : "")}
          onClick={wish}
          aria-label={selected ? "Remove from wishlist" : "Add to wishlist"}
          aria-pressed={selected}
        >
          <Heart size={19} fill={selected ? "currentColor" : "none"} />
        </button>
      </div>
      <div className="product-body">
        <span className="eyebrow">{p.category}</span>
        <Link className="product-name" to={"/product/" + p.slug}>
          {p.name}
        </Link>
        <div className="price">
          <strong>{money(p.price)}</strong>
          {p.mrp > p.price && <del>{money(p.mrp)}</del>}
        </div>
        {p.stock ? (
          <Button
            className="mini"
            onClick={(e) => {
              requestAdd(p, 1, e, fly);
            }}
          >
            Add to bag
            <Plus size={16} />
          </Button>
        ) : (
          <Link className="btn mini" to={"/product/" + p.slug}>
            View details <ArrowUpRight size={16} />
          </Link>
        )}
        <Feedback error={err} />
      </div>
    </article>
  );
}
function Home() {
  const categories = React.useContext(Catalog);
  const [allCategories, setAllCategories] = useState(false);
  const { data, loading, error } = useLoad(
    () => api("/products?sort=featured"),
    [],
  );
  const ref = useRef();
  const reduced = useReducedMotion();
  useEffect(() => {
    if (reduced) return;
    const ctx = gsap.context(() => {
      gsap.from(".hero-copy>*", {
        opacity: 0,
        y: 24,
        duration: 0.7,
        stagger: 0.1,
      });
      gsap.to(".hero-visual img", {
        yPercent: -4,
        ease: "none",
        scrollTrigger: {
          trigger: ".hero",
          start: "top top",
          end: "bottom top",
          scrub: true,
        },
      });
      gsap.utils.toArray(".reveal").forEach((el) =>
        gsap.from(el, {
          opacity: 0,
          y: 24,
          duration: 0.6,
          scrollTrigger: { trigger: el, start: "top 95%" },
        }),
      );
    }, ref);
    return () => ctx.revert();
  }, [reduced]);
  return (
    <main ref={ref}>
      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow hero-label">
            <Sparkles size={15} /> THE GOOD STUFF, ALL IN ONE PLACE
          </div>
          <h1>
            Little upgrades.
            <br />
            <em>Big everyday joy.</em>
          </h1>
          <p>
            Thoughtful finds for your home, self-care, everyday adventures and
            the little ones.
          </p>
          <Link className="btn" to="/shop">
            Explore the collection <ArrowUpRight size={20} />
          </Link>
        </div>
        <div className="hero-visual">
          <img
            src="/cover.webp"
            width="1400"
            height="732"
            fetchpriority="high"
            alt="Bowlistry collection of lifestyle, beauty, accessories and toys"
          />
        </div>
      </section>
      <section className="value-strip">
        <span>
          <Truck /> Easy delivery across India
        </span>
        <span>
          <ShieldCheck /> Secure payments
        </span>
        <span>
          <Heart /> Curated everyday finds
        </span>
      </section>
      <section className="section reveal" id="collections">
        <div className="section-title">
          <div>
            <span className="eyebrow">Find your favourites</span>
            <h2>Shop by category</h2>
          </div>
          {categories.length > 6 && (
            <button
              className="textlink"
              aria-expanded={allCategories}
              aria-controls="category-grid"
              onClick={() => setAllCategories(!allCategories)}
            >
              {allCategories ? "Show fewer" : "View all " + categories.length}
            </button>
          )}
        </div>
        <div className="category-grid" id="category-grid">
          {(allCategories ? categories : categories.slice(0, 6)).map((c, i) => (
            <Link
              to={"/category/" + encodeURIComponent(c.slug)}
              key={c._id}
              className={"cat cat" + (i % 6)}
            >
              <img width="64" height="64" loading="lazy" src={c.image} alt="" />
              <strong>{c.name}</strong>
              <ArrowUpRight size={17} />
            </Link>
          ))}
        </div>
      </section>
      <section className="section reveal">
        <div className="section-title">
          <div>
            <span className="eyebrow">Curated collection</span>
            <h2>Featured finds</h2>
          </div>
          <Link to="/shop" className="textlink">
            View all <ArrowRight size={17} />
          </Link>
        </div>
        <Feedback error={error} />
        {loading ? (
          <Skeleton />
        ) : (
          <div className="products">
            {data?.items.slice(0, 8).map((p) => (
              <Card key={p._id} p={p} />
            ))}
          </div>
        )}
      </section>
      {data && <Highlights items={data.items} Card={Card} />}
    </main>
  );
}
function Shop({ onlyWish = false }) {
  const categories = React.useContext(Catalog);
  const [raw, setRaw] = useSearchParams();
  const { category } = useParams();
  const nav = useNavigate();
  const sheet = useRef();
  const [mobile, setMobile] = useState(
    () => matchMedia("(max-width:650px)").matches,
  );
  useEffect(() => {
    const m = matchMedia("(max-width:650px)");
    function sync() {
      setMobile(m.matches);
    }
    m.addEventListener("change", sync);
    return () => m.removeEventListener("change", sync);
  }, []);
  const FilterPanel = mobile ? "dialog" : "div";
  const params = new URLSearchParams(raw);
  if (category) params.set("category", category);
  const current = category && categories.find((c) => c.slug === category);
  useSeo(current ? categoryMeta(current, location.origin) : null);
  function setParams(next) {
    if (category) nav("/shop?" + new URLSearchParams(next));
    else setRaw(next);
  }
  const wishlist = useShop((s) => s.wishlist);
  const user = authStore((s) => s.user);
  const [q, setQ] = useState(params.get("q") ?? "");
  useEffect(() => {
    setQ(params.get("q") || "");
  }, [raw]);
  const filter = Object.fromEntries(params.entries());
  if (filter.category)
    filter.category =
      categories.find((c) => c.slug === filter.category)?.name ||
      filter.category;
  const savedIds = (user ? user.wishlist : wishlist) ?? [];
  const { data, error, loading } = useLoad(
    () =>
      api(
        onlyWish
          ? "/products/saved?ids=" + encodeURIComponent(savedIds.join(","))
          : "/products?" + params,
      ),
    [params.toString(), onlyWish, savedIds.join(",")],
  );
  const items = (data?.items ?? []).filter(
    (p) => !onlyWish || (user ? user.wishlist : wishlist)?.includes(p._id),
  );
  function change(k, v) {
    const next = { ...filter, [k]: v };
    delete next.page;
    if (!v) delete next[k];
    setParams(next);
  }
  return (
    <main className="section">
      <div className="section-title">
        <div>
          <span className="eyebrow">The Bowlistry collection</span>
          <h1>
            {onlyWish
              ? "Your wishlist"
              : filter.category ||
                (filter.q ? "Results for “" + filter.q + "”" : "All finds")}
          </h1>
        </div>
      </div>
      {!onlyWish && (
        <>
          <button
            className="btn filterOpen"
            onClick={() => sheet.current.showModal()}
          >
            Filters
          </button>
          <FilterPanel ref={sheet} className="filterSheet" aria-label="Filters">
            <button
              className="filterOpen"
              onClick={() => sheet.current.close?.()}
            >
              Done ×
            </button>
            <form
              className="filters"
              onSubmit={(e) => {
                e.preventDefault();
                change("q", q);
                sheet.current.close?.();
              }}
            >
              <div className="query">
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  aria-label="Search collection"
                  placeholder="Search products"
                />
                <Button>Search</Button>
              </div>
              <select
                aria-label="Category"
                value={filter.category ?? ""}
                onChange={(e) => change("category", e.target.value)}
              >
                <option value="">All categories</option>
                {categories.map((c) => (
                  <option key={c._id}>{c.name}</option>
                ))}
              </select>
              <select
                aria-label="Sort"
                value={filter.sort ?? "featured"}
                onChange={(e) => change("sort", e.target.value)}
              >
                <option value="featured">Featured</option>
                <option value="latest">Newest</option>
                <option value="price-asc">Price: low to high</option>
                <option value="price-desc">Price: high to low</option>
              </select>
              <select
                aria-label="Maximum price"
                value={filter.max ?? ""}
                onChange={(e) => change("max", e.target.value)}
              >
                <option value="">Any price</option>
                <option value="50000">Under ₹500</option>
                <option value="100000">Under ₹1,000</option>
                <option value="200000">Under ₹2,000</option>
                <option value="210000">Up to ₹2,100</option>
                <option value="220000">Up to ₹2,200</option>
                <option value="250000">Up to ₹2,500</option>
                <option value="300000">Up to ₹3,000</option>
                <option value="500000">Up to ₹5,000</option>
              </select>
            </form>
          </FilterPanel>
        </>
      )}
      <Feedback error={error} />
      {loading ? (
        <Skeleton />
      ) : (
        <>
          <p className="muted">
            <Count value={onlyWish ? items.length : (data?.count ?? 0)} />{" "}
            products
          </p>
          <div className="products">
            {items.map((p) => (
              <Card key={p._id} p={p} />
            ))}
          </div>
          {items.length === 0 && (
            <div className="empty">
              No products found. <Link to="/shop">Browse all products</Link>
            </div>
          )}
          <div className="pagination">
            <Button
              disabled={Number(filter.page ?? 1) <= 1}
              onClick={() =>
                setParams({
                  ...filter,
                  page: String(Number(filter.page ?? 1) - 1),
                })
              }
            >
              Previous
            </Button>
            {data?.pages > 1 ? (
              <select
                aria-label="Go to page"
                value={data.page}
                onChange={(e) => setParams({ ...filter, page: e.target.value })}
              >
                {Array.from({ length: data.pages }, (_, i) => (
                  <option key={i} value={i + 1}>
                    {i + 1} of {data.pages}
                  </option>
                ))}
              </select>
            ) : (
              <span>Page {filter.page ?? 1} of 1</span>
            )}
            <Button
              disabled={Number(filter.page ?? 1) >= (data?.pages ?? 1)}
              onClick={() =>
                setParams({
                  ...filter,
                  page: String(Number(filter.page ?? 1) + 1),
                })
              }
            >
              Next
            </Button>
          </div>
        </>
      )}
    </main>
  );
}
function Detail() {
  const { slug } = useParams();
  const { data, error, loading } = useLoad(
    () => api("/products/detail/" + slug),
    [slug],
  );
  useSeo(
    data?.product?.slug === slug
      ? productMeta(data.product, location.origin)
      : error
        ? notFoundMeta()
        : null,
  );
  if (loading)
    return (
      <main className="section">
        <Skeleton />
      </main>
    );
  if (error)
    return (
      <main className="section">
        <Feedback error={error} />
      </main>
    );
  const p = data.product;
  return (
    <main className="section">
      <Link to="/shop" className="textlink">
        Collection <ChevronRight size={14} />
      </Link>
      <div className="detail">
        <Gallery p={p} key={slug} />
        <div className="detail-copy">
          <span className="eyebrow">{p.category}</span>
          <h1>{p.name}</h1>
          <div className="price big">
            <strong>{money(p.price)}</strong>
            {p.mrp > p.price && (
              <>
                <del>{money(p.mrp)}</del>
                <span>{Math.round((1 - p.price / p.mrp) * 100)}% off</span>
              </>
            )}
          </div>
          <p>{p.description}</p>
          <p className={p.stock ? "notice" : "alert"}>
            {p.stock ? "In stock" : "Out of stock"}
          </p>
          {p.stock > 0 && <Purchase p={p} fly={fly} />}
          {(p.material ||
            p.warranty ||
            p.lifespan ||
            p.durability?.length > 0) && (
            <>
              <h2>Material & durability</h2>
              <dl>
                {p.material && (
                  <>
                    <dt>Material</dt>
                    <dd>{p.material}</dd>
                  </>
                )}
                {p.warranty && (
                  <>
                    <dt>Warranty</dt>
                    <dd>{p.warranty}</dd>
                  </>
                )}
                {p.lifespan && (
                  <>
                    <dt>Expected lifespan</dt>
                    <dd>{p.lifespan}</dd>
                  </>
                )}
              </dl>
              <ul>
                {p.durability?.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            </>
          )}
          <p className="muted">
            {p.images[0]?.endsWith("-studio.webp")
              ? "AI-generated product images. Colours and details may vary."
              : "Catalogue images are illustrative."}
          </p>
        </div>
      </div>
      <Related p={p} Card={Card} />
    </main>
  );
}
function CartDrawer({ page = false }) {
  const { drawer, setDrawer, cart, remove, quantity } = useShop();
  const ref = useRef();
  useEffect(() => {
    if (!drawer || page) return;
    const previous = document.activeElement;
    const onKey = (e) => {
      if (e.key === "Escape") setDrawer(false);
      if (e.key === "Tab") {
        const els = ref.current?.querySelectorAll(
          "button:not(:disabled), a[href], input",
        );
        if (!els?.length) return;
        const a = els[0],
          b = els[els.length - 1];
        if (e.shiftKey && document.activeElement === a) {
          e.preventDefault();
          b.focus();
        } else if (!e.shiftKey && document.activeElement === b) {
          e.preventDefault();
          a.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    ref.current?.querySelector("button")?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      previous?.focus();
    };
  }, [drawer]);
  const contents = (
    <>
      <div className="section-title">
        {page ? <h1>Shopping bag</h1> : <h2>Shopping bag</h2>}
        {!page && (
          <button onClick={() => setDrawer(false)} aria-label="Close cart">
            <X />
          </button>
        )}
      </div>
      {cart.length ? (
        cart.map((p) => (
          <div className="cart-line" key={p._id}>
            <Photo p={p} />
            <div>
              <Link to={"/product/" + p.slug} onClick={() => setDrawer(false)}>
                {p.name}
              </Link>
              <p>{money(p.price)}</p>
              <div className="qty">
                <button
                  aria-label="Decrease quantity"
                  onClick={() => quantity(p._id, p.quantity - 1)}
                >
                  <Minus size={15} />
                </button>
                <span>{p.quantity}</span>
                <button
                  aria-label="Increase quantity"
                  onClick={() => quantity(p._id, p.quantity + 1)}
                >
                  <Plus size={15} />
                </button>
                <button className="textlink" onClick={() => remove(p._id)}>
                  Remove
                </button>
              </div>
            </div>
          </div>
        ))
      ) : (
        <p>Your bag is empty.</p>
      )}
      <div className="drawer-bottom">
        {page ? (
          <Coupon />
        ) : (
          <Link
            className="textlink"
            to="/cart"
            onClick={() => setDrawer(false)}
          >
            View bag &amp; apply coupon →
          </Link>
        )}
        <div className="section-title">
          <span>Estimated subtotal</span>
          <strong>
            {money(cart.reduce((s, x) => s + x.price * x.quantity, 0))}
          </strong>
        </div>
        <Link className="btn" to="/checkout" onClick={() => setDrawer(false)}>
          Go to checkout <ArrowRight size={18} />
        </Link>
        <p className="muted">Final prices confirmed by server.</p>
      </div>
    </>
  );
  if (page) return <main className="section policy">{contents}</main>;
  return (
    <AnimatePresence>
      {drawer && (
        <motion.div
          key="backdrop"
          className="scrim"
          onClick={() => setDrawer(false)}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        />
      )}
      {drawer && (
        <motion.aside
          data-lenis-prevent
          ref={ref}
          key="bag"
          className="drawer"
          role="dialog"
          aria-modal="true"
          aria-label="Shopping bag"
          initial={{ x: "100%" }}
          animate={{ x: 0 }}
          exit={{ x: "100%" }}
          transition={{ type: "spring", damping: 31, stiffness: 300 }}
        >
          {contents}
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
function Coupon() {
  const cart = useShop((s) => s.cart),
    [msg, set] = useState("");
  useEffect(() => {
    set("");
  }, [cart]);
  if (!cart.length) return null;
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const coupon = e.target.code.value.trim().toUpperCase();
        sessionStorage.removeItem("coupon");
        try {
          const q = await api("/orders/quote", {
            method: "POST",
            body: {
              lines: cart.map((p) => ({
                product: p._id,
                quantity: p.quantity,
              })),
              method: "online",
              ...(coupon ? { coupon } : {}),
            },
          });
          sessionStorage.setItem("coupon", coupon);
          set(
            "Discount " +
              money(q.discount) +
              " · Total with shipping " +
              money(q.total),
          );
        } catch (e) {
          set(e.message);
        }
      }}
    >
      <label>
        Coupon
        <input
          name="code"
          defaultValue={sessionStorage.getItem("coupon") || ""}
        />
      </label>
      <Button>Apply</Button>
      <p role="status">{msg}</p>
    </form>
  );
}

const blankAddress = {
  name: "",
  phone: "",
  line1: "",
  line2: "",
  city: "",
  state: "",
  pin: "",
};
function AddressFields({ value, set }) {
  return (
    <div className="form-grid">
      {[
        ["name", "Full name"],
        ["phone", "Mobile number"],
        ["line1", "Address"],
        ["line2", "Apartment / landmark (optional)"],
      ].map(([k, label]) => (
        <label className="floating" key={k}>
          <input
            placeholder=" "
            required={k !== "line2"}
            value={value[k] ?? ""}
            onChange={(e) => set({ ...value, [k]: e.target.value })}
            pattern={
              k === "phone" ? "[6-9][0-9]{9}" : k === "line2" ? ".*" : ".*\\S.*"
            }
            maxLength={k === "phone" ? 10 : k === "name" ? 80 : 160}
            inputMode={k === "phone" ? "numeric" : "text"}
          />
          <span>{label}</span>
        </label>
      ))}
      <Postal value={value} set={set} />
    </div>
  );
}
function Checkout() {
  const {
    data: options,
    error: optionError,
    loading: checking,
  } = useLoad(() => api("/orders/options"), []);
  const syncing = useShop((s) => s.syncing);
  const user = authStore((s) => s.user),
    { cart, clear } = useShop();
  const [address, setAddress] = useState(blankAddress),
    [choice, setChoice] = useState("online"),
    [coupon, setCoupon] = useState(sessionStorage.getItem("coupon") || ""),
    [quote, setQuote] = useState(null),
    [err, setErr] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false);
  const key = useRef(crypto.randomUUID());
  const nav = useNavigate();
  const lines = cart.map((x) => ({ product: x._id, quantity: x.quantity }));
  // Fall back to cash on delivery when online payment is not set up.
  const method = options && !options.configured ? "cod" : choice;
  const codBlocked = method === "cod" && !user?.verified;
  const overCod =
    method === "cod" && !!quote && !!options && quote.total > options.cod.max;
  const body = { lines, method, ...(coupon ? { coupon } : {}) };
  // Only the newest quote counts: an older reply may be for the other payment method.
  const asked = useRef(0);
  const getQuote = async () => {
    const turn = ++asked.current;
    try {
      setErr("");
      const q = await api("/orders/quote", { method: "POST", body });
      if (turn === asked.current) setQuote(q);
    } catch (e) {
      if (turn !== asked.current) return;
      setErr(e.message);
      setQuote(null);
    }
  };
  useEffect(() => {
    setQuote(null);
    if (lines.length) void getQuote();
    key.current = crypto.randomUUID();
  }, [JSON.stringify(lines), method]);
  // Coming back with the browser's Back button can restore this page with the button still busy.
  useEffect(() => {
    const restored = (e) => e.persisted && window.location.reload();
    window.addEventListener("pageshow", restored);
    return () => window.removeEventListener("pageshow", restored);
  }, []);
  async function place(e) {
    e.preventDefault();
    if (!quote || busy) return;
    setBusy(true);
    setErr("");
    try {
      const outcome = await pay(
        { ...body, address, idempotencyKey: key.current },
        quote.total,
      );
      const done = ["paid", "cod_pending"].includes(outcome.status);
      if (done) {
        clear();
        sessionStorage.removeItem("coupon");
      }
      nav(
        "/order/" +
          outcome.id +
          (done ? "/success" : "/track"),
      );
    } catch (e) {
      setErr(e.message);
      // Keep the key for cash on delivery, so retrying after a lost connection cannot
      // place the same order twice.
      if (method !== "cod") key.current = crypto.randomUUID();
    } finally {
      setBusy(false);
    }
  }
  if (syncing)
    return (
      <main className="section">
        <h1>Checkout</h1>
        <p>Loading bag…</p>
      </main>
    );
  if (!cart.length)
    return (
      <main className="section">
        <h1>Your bag is empty</h1>
        <Link to="/shop" className="btn">
          Shop now
        </Link>
      </main>
    );
  return (
    <main className="section">
      <h1>Checkout</h1>
      <form className="checkout-grid" onSubmit={place}>
        <div className="panel">
          <h2>Delivery address</h2>
          {user?.addresses?.length > 0 && (
            <select
              aria-label="Saved address"
              onChange={(e) => {
                const a = user.addresses.find((x) => x._id === e.target.value);
                if (a) {
                  const { _id, ...rest } = a;
                  setAddress(rest);
                }
              }}
            >
              <option>Choose saved address</option>
              {user.addresses.map((a) => (
                <option key={a._id} value={a._id}>
                  {a.name} — {a.pin}
                </option>
              ))}
            </select>
          )}
          <AddressFields value={address} set={setAddress} />
          <h2>Payment method</h2>
          {checking ? (
            <p>Checking payment options…</p>
          ) : (
            <>
              <Feedback error={optionError} />
              {options && (
                <div className="pay-options" role="radiogroup" aria-label="Payment method">
                  <label className="pay-option">
                    <input
                      type="radio"
                      name="method"
                      checked={method === "cod"}
                      disabled={busy}
                      onChange={() => setChoice("cod")}
                    />
                    <span>
                      <strong>Cash on delivery</strong>
                      {!!options.cod.trustFee && (
                        <span className="trust-line">
                          Trust fee{" "}
                          <s className="fee-cut">
                            {money(options.cod.trustFee)}
                          </s>
                          <span className="fee-zero">{money(0)}</span>
                        </span>
                      )}
                      <small>
                        “I'll pay when it arrives.” Sure, nobody has ever said
                        that and vanished. We trust you anyway, free of charge.
                      </small>
                      <small>Orders up to {money(options.cod.max)}</small>
                    </span>
                  </label>
                  <label className="pay-option">
                    <input
                      type="radio"
                      name="method"
                      checked={method === "online"}
                      disabled={busy || !options.configured}
                      onChange={() => setChoice("online")}
                    />
                    <span>
                      <strong>Pay online</strong>
                      <small>
                        {options.configured
                          ? "Opens the secure PhonePe payment page"
                          : "Not available right now"}
                      </small>
                      {options.configured && (
                        <span className="pay-chips">
                          {[
                            "UPI apps",
                            "UPI QR code",
                            "Credit card",
                            "Debit card",
                            "Netbanking",
                            "Wallet",
                          ].map((x) => (
                            <span key={x}>{x}</span>
                          ))}
                        </span>
                      )}
                      {options.configured && options.test && (
                        <span className="notice">Test mode</span>
                      )}
                    </span>
                  </label>
                </div>
              )}
              {codBlocked && (
                <p className="notice">
                  Verify your email to use cash on delivery.
                </p>
              )}
              {overCod && (
                <p className="notice">
                  This order is above the cash on delivery limit. Please pay
                  online.
                </p>
              )}
            </>
          )}
        </div>
        <aside className="panel">
          <h2>Order summary</h2>
          {cart.map((p) => (
            <div className="summary-line" key={p._id}>
              <span>
                {p.name} × {p.quantity}
              </span>
              <strong>{money(p.price * p.quantity)}</strong>
            </div>
          ))}
          <label>
            Coupon
            <input
              value={coupon}
              onChange={(e) => {
                setQuote(null);
                setCoupon(e.target.value.toUpperCase());
              }}
            />
          </label>
          <Button type="button" className="secondary" onClick={getQuote}>
            Apply / refresh quote
          </Button>
          {quote &&
            [
              ["Subtotal", quote.subtotal],
              ["Discount", -quote.discount],
              ["Included GST", quote.gst],
              ["Shipping", quote.shipping],
              ...(method === "cod" && options?.cod.trustFee
                ? [["Trust fee", 0, options.cod.trustFee]]
                : []),
              ["Total", quote.total],
            ].map(([k, v, was]) => (
              <div key={k} className="summary-line">
                <span>{k}</span>
                <strong>
                  {was && (
                    <>
                      <s className="fee-cut">{money(was)}</s>{" "}
                    </>
                  )}
                  {money(v)}
                </strong>
              </div>
            ))}
          <Feedback error={err} notice={notice} />
          <Button
            disabled={busy || !quote || !options || codBlocked || overCod}
          >
            {busy
              ? "Preparing order…"
              : method === "cod"
                ? "Place order"
                : "Pay with PhonePe"}{" "}
            <ArrowRight size={16} />
          </Button>
          <p className="muted">
            GST is included in item prices; server recalculates your final
            total.
          </p>
        </aside>
      </form>
    </main>
  );
}
function AuthPage({ mode = "login", modal = false }) {
  const location = useLocation();
  useEffect(() => {
    if (location.state?.from)
      sessionStorage.setItem("returnTo", location.state.from);
  }, [location]);
  function complete(data) {
    authStore.getState().setSession(data);
    if (!modal) {
      const target = sessionStorage.getItem("returnTo");
      sessionStorage.removeItem("returnTo");
      nav(
        target?.startsWith("/") && !target.startsWith("//")
          ? target
          : "/account",
        { replace: true },
      );
    }
  }
  const { data: providers } = useLoad(
    () =>
      ["login", "register"].includes(mode)
        ? api("/auth/providers")
        : Promise.resolve(null),
    [mode],
  );
  const [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [name, setName] = useState(""),
    [err, setErr] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false);
  const [params] = useSearchParams();
  const nav = useNavigate();
  const titles = {
    login: "Welcome back",
    register: "Create your account",
    forgot: "Reset your password",
    reset: "Choose a new password",
    verify: "Verify your email",
  };
  async function submit(e) {
    e.preventDefault();
    setErr("");
    setBusy(true);
    try {
      let body =
        mode === "login"
          ? { email, password }
          : mode === "register"
            ? { email, password, name }
            : mode === "forgot"
              ? { email }
              : mode === "reset"
                ? { token: params.get("token"), password }
                : { token: params.get("token") };
      const d = await api("/auth/" + mode, {
        method: "POST",
        body,
        retry: false,
      });
      if (mode === "login") {
        complete(d);
      } else if (mode === "register") {
        setNotice(d.message + " Sign in to continue.");
      } else {
        setNotice(d.message ?? "Success. You can now sign in.");
      }
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }
  // Inside the add-to-bag sheet this sits on another page, so it must not add a second main or h1.
  const Wrap = modal ? "div" : "main",
    Title = modal ? "h2" : "h1";
  return (
    <Wrap className="auth-layout">
      <div className="panel auth-panel">
        <span className="eyebrow">Your Bowlistry account</span>
        <Title>{titles[mode]}</Title>
        <form onSubmit={submit}>
          {mode === "register" && (
            <label>
              Full name
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </label>
          )}
          {["login", "register", "forgot"].includes(mode) && (
            <label>
              Email
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
              />
            </label>
          )}
          {["login", "register", "reset"].includes(mode) && (
            <label>
              Password
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={mode === "login" ? 1 : 12}
                maxLength="72"
                autoComplete={
                  mode === "login" ? "current-password" : "new-password"
                }
              />
            </label>
          )}
          <Feedback error={err} notice={notice} />
          <Button disabled={busy}>
            {busy
              ? "Please wait…"
              : mode === "login"
                ? "Sign in"
                : mode === "register"
                  ? "Register"
                  : mode === "verify"
                    ? "Verify email"
                    : "Continue"}
          </Button>
        </form>
        {["login", "register"].includes(mode) && (
          <>
            <Google clientId={providers?.google} complete={complete} />
            {providers?.apple && (
              <a className="btn secondary" href="/api/auth/oauth/apple/start">
                Continue with Apple
              </a>
            )}
          </>
        )}
        <div className="auth-links">
          {mode !== "login" && <Link to="/login">Sign in</Link>}
          {mode !== "register" && <Link to="/register">Create account</Link>}
          <Link to="/forgot-password">Forgot password?</Link>
        </div>
      </div>
    </Wrap>
  );
}
const orderStatus = {
  creating: ["Processing", "wait"],
  pending: ["Awaiting payment", "wait"],
  payment_review: ["Payment under review", "wait"],
  confirmed: ["Confirmed", "ok"],
  shipped: ["Shipped", "info"],
  delivered: ["Delivered", "ok"],
  cancelled: ["Cancelled", "bad"],
};
const shortDate = (d) =>
  d
    ? new Date(d).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "";
function OrderRow({ o }) {
  const [label, tone] = orderStatus[o.status] ?? [o.status, "wait"];
  const count = o.items.reduce((n, i) => n + (i.quantity || 1), 0);
  return (
    <Link className="order-row account-order" to={"/order/" + o._id + "/track"}>
      <span className="order-icon" aria-hidden="true">
        <Package size={20} />
      </span>
      <div>
        <strong>{o.items.map((i) => i.name).join(", ")}</strong>
        <p>
          {shortDate(o.createdAt)} · {count} {count === 1 ? "item" : "items"} ·{" "}
          {money(o.total)}
        </p>
      </div>
      <span className={"status-chip " + tone}>{label}</span>
      <ChevronRight aria-hidden="true" />
    </Link>
  );
}
function AddressCard({ a, remove }) {
  return (
    <div className="address-card">
      <MapPin size={18} aria-hidden="true" />
      <div>
        <strong>{a.name}</strong>
        <p>
          {[a.line1, a.line2, a.area, a.city, a.state]
            .filter(Boolean)
            .join(", ")}
          {a.pin ? " – " + a.pin : ""}
        </p>
        {a.phone && <p className="muted">{a.phone}</p>}
      </div>
      {remove && (
        <button className="textlink" onClick={remove}>
          Remove
        </button>
      )}
    </div>
  );
}
function Account() {
  const part = useLocation().pathname.split("/")[2] || "overview";
  const heading = {
    profile: "Profile",
    addresses: "Saved addresses",
    orders: "Order history",
    overview: "Your account",
  }[part];
  const overview = part === "overview";
  const user = authStore((s) => s.user);
  const localWish = useShop((s) => s.wishlist.length);
  const [address, setAddress] = useState(blankAddress),
    [adding, setAdding] = useState(false),
    [notice, setNotice] = useState(""),
    [err, setErr] = useState("");
  const {
    data,
    loading,
    error: orderError,
  } = useLoad(async () => {
    if (!user || (!overview && part !== "orders")) return [];
    const orders = await api("/orders");
    return [...orders].sort(
      (a, b) => new Date(b.createdAt) - new Date(a.createdAt),
    );
  }, [user?.id, part]);
  const nav = useNavigate();
  const act = async (fn) => {
    try {
      setErr("");
      setNotice("");
      await fn();
    } catch (e) {
      setErr(e.message);
    }
  };
  if (!user)
    return (
      <main className="section account-page">
        <div className="panel account-signedout">
          <span className="eyebrow">Your Bowlistry account</span>
          <h1>{heading}</h1>
          <p>
            Sign in to see your orders, saved addresses and wishlist on every
            device.
          </p>
          <div className="account-actions">
            <Link className="btn" to="/login">
              Sign in
            </Link>
            <Link className="btn secondary" to="/register">
              Create account
            </Link>
          </div>
          <Link className="textlink" to="/forgot-password">
            Forgot password?
          </Link>
        </div>
      </main>
    );
  const first = (user.name || "there").trim().split(/\s+/)[0];
  const initials =
    (user.name || user.email)
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0])
      .join("")
      .toUpperCase() || "B";
  const wishCount = user.wishlist?.length ?? localWish;
  const addresses = user.addresses ?? [];
  const orders = data ?? [];
  const removeAddress = (a) => () =>
    act(async () => {
      await api("/auth/address/" + a._id, { method: "DELETE" });
      authStore.getState().setUser(await api("/auth/me"));
    });
  const signOut = () =>
    act(async () => {
      await api("/auth/logout", { method: "POST" });
      authStore.getState().setSession(null);
      nav("/");
    });
  const ordersList = (list) =>
    loading ? (
      <p className="muted">Loading your orders…</p>
    ) : orderError ? (
      <Feedback error={orderError} />
    ) : list.length ? (
      list.map((o) => <OrderRow key={o._id} o={o} />)
    ) : (
      <div className="account-empty">
        <ShoppingBag aria-hidden="true" />
        <p>No orders yet. Your purchases will appear here.</p>
        <Link className="btn" to="/shop">
          Start shopping
        </Link>
      </div>
    );
  const tabs = [
    ["overview", "Overview", LayoutGrid, "/account"],
    ["orders", "Orders", Package, "/account/orders"],
    ["addresses", "Addresses", MapPin, "/account/addresses"],
    ["profile", "Profile", UserRound, "/account/profile"],
  ];
  return (
    <main className="section account-page">
      <section className="panel account-hero">
        <span className="account-avatar" aria-hidden="true">
          {initials}
        </span>
        <div className="account-who">
          <span className="eyebrow">My account</span>
          <h1>{overview ? "Hello, " + first : heading}</h1>
          <p>
            {user.email}
            {user.verified ? (
              <span className="status-chip ok">
                <BadgeCheck size={14} /> Verified
              </span>
            ) : (
              <span className="status-chip wait">Not verified</span>
            )}
          </p>
          {user.since && (
            <p className="muted">Member since {shortDate(user.since)}</p>
          )}
        </div>
        <div className="account-actions">
          {user.role === "admin" && (
            <Link className="btn" to="/admin">
              <Settings size={18} /> Admin dashboard
            </Link>
          )}
          <Button className="secondary" onClick={signOut}>
            <LogOut size={18} /> Sign out
          </Button>
        </div>
      </section>
      {!user.verified && (
        <p className="alert account-verify">
          Please verify your email to place orders.{" "}
          <button
            className="textlink"
            onClick={() =>
              act(async () => {
                await api("/auth/resend", {
                  method: "POST",
                  body: { email: user.email },
                });
                setNotice("Verification email sent. Check your inbox.");
              })
            }
          >
            Resend verification email
          </button>
        </p>
      )}
      <nav className="account-tabs" aria-label="Account">
        {tabs.map(([key, label, Icon, to]) => (
          <Link
            key={key}
            to={to}
            className={part === key ? "active" : ""}
            aria-current={part === key ? "page" : undefined}
          >
            <Icon size={18} aria-hidden="true" /> {label}
          </Link>
        ))}
      </nav>
      <Feedback notice={notice} error={err} />
      {overview && (
        <>
          <div className="account-stats">
            <Link className="panel account-stat" to="/account/orders">
              <Package aria-hidden="true" />
              <strong>{loading ? "…" : orders.length}</strong>
              <span>{orders.length === 1 ? "Order" : "Orders"}</span>
            </Link>
            <Link className="panel account-stat" to="/wishlist">
              <Heart aria-hidden="true" />
              <strong>{wishCount}</strong>
              <span>Wishlist</span>
            </Link>
            <Link className="panel account-stat" to="/account/addresses">
              <MapPin aria-hidden="true" />
              <strong>{addresses.length}</strong>
              <span>
                Saved {addresses.length === 1 ? "address" : "addresses"}
              </span>
            </Link>
          </div>
          <div className="account-grid">
            <section className="panel">
              <div className="panel-head">
                <h2>Recent orders</h2>
                {orders.length > 3 && (
                  <Link className="textlink" to="/account/orders">
                    View all <ArrowRight size={14} />
                  </Link>
                )}
              </div>
              {ordersList(orders.slice(0, 3))}
            </section>
            <section className="panel">
              <div className="panel-head">
                <h2>Delivery address</h2>
                <Link className="textlink" to="/account/addresses">
                  Manage <ArrowRight size={14} />
                </Link>
              </div>
              {addresses[0] ? (
                <AddressCard a={addresses[0]} />
              ) : (
                <div className="account-empty">
                  <MapPin aria-hidden="true" />
                  <p>Save an address for faster checkout.</p>
                  <Link className="btn secondary" to="/account/addresses">
                    Add address
                  </Link>
                </div>
              )}
            </section>
          </div>
        </>
      )}
      {part === "orders" && (
        <section className="panel">
          <h2>All orders</h2>
          {ordersList(orders)}
        </section>
      )}
      {part === "addresses" && (
        <section className="panel">
          <div className="panel-head">
            <h2>Saved addresses</h2>
            {!adding && (
              <Button className="secondary" onClick={() => setAdding(true)}>
                <Plus size={16} /> Add address
              </Button>
            )}
          </div>
          {!addresses.length && !adding && (
            <p className="muted">No addresses saved yet.</p>
          )}
          <div className="address-grid">
            {addresses.map((a) => (
              <AddressCard key={a._id} a={a} remove={removeAddress(a)} />
            ))}
          </div>
          {(adding || !addresses.length) && (
            <form
              className="address-form"
              onSubmit={(e) => {
                e.preventDefault();
                act(async () => {
                  authStore.getState().setUser(
                    await api("/auth/address", {
                      method: "POST",
                      body: address,
                    }),
                  );
                  setAddress(blankAddress);
                  setAdding(false);
                  setNotice("Address saved");
                });
              }}
            >
              <h3>New address</h3>
              <AddressFields value={address} set={setAddress} />
              <div className="account-actions">
                <Button>Save address</Button>
                {addresses.length > 0 && (
                  <Button
                    type="button"
                    className="secondary"
                    onClick={() => setAdding(false)}
                  >
                    Cancel
                  </Button>
                )}
              </div>
            </form>
          )}
        </section>
      )}
      {part === "profile" && (
        <div className="account-grid">
          <form
            className="panel"
            onSubmit={(e) => {
              e.preventDefault();
              const name = e.target.displayName.value;
              act(async () => {
                authStore.getState().setUser(
                  await api("/auth/profile", {
                    method: "POST",
                    body: { name },
                  }),
                );
                setNotice("Profile saved");
              });
            }}
          >
            <h2>Personal details</h2>
            <label>
              Full name
              <input
                name="displayName"
                defaultValue={user.name}
                maxLength={80}
                required
                autoComplete="name"
              />
            </label>
            <label>
              Email
              <input value={user.email} readOnly disabled />
            </label>
            <Button>Save changes</Button>
          </form>
          <section className="panel">
            <h2>Sign-in &amp; security</h2>
            <div className="account-setting">
              <KeyRound size={18} aria-hidden="true" />
              <div>
                <strong>
                  {user.google ? "Google account" : "Email and password"}
                </strong>
                <p className="muted">
                  {user.google
                    ? "You sign in with Google. Manage your password in your Google account."
                    : "We'll email you a secure link to choose a new password."}
                </p>
              </div>
            </div>
            {!user.google && (
              <Button
                className="secondary"
                onClick={() =>
                  act(async () => {
                    await api("/auth/forgot", {
                      method: "POST",
                      body: { email: user.email },
                    });
                    setNotice("Password reset link sent to " + user.email);
                  })
                }
              >
                Send password reset link
              </Button>
            )}
          </section>
          <section className="panel">
            <h2>Your data</h2>
            <p className="muted">
              Download a copy of your profile and orders
              {user.role === "admin" ? "." : ", or delete your profile."}
            </p>
            <div className="account-actions">
              <Button
                className="secondary"
                onClick={() =>
                  act(async () => {
                    const d = await api("/privacy/export");
                    const u = URL.createObjectURL(
                      new Blob([JSON.stringify(d, null, 2)], {
                        type: "application/json",
                      }),
                    );
                    const a = document.createElement("a");
                    a.href = u;
                    a.download = "bowlistry-data.json";
                    a.click();
                    URL.revokeObjectURL(u);
                  })
                }
              >
                <Download size={16} /> Export my data
              </Button>
              {user.role !== "admin" && (
                <Button
                  className="secondary danger"
                  onClick={() => {
                    if (
                      confirm(
                        "Delete your profile? Transaction records may be retained for accounting.",
                      )
                    )
                      act(async () => {
                        await api("/privacy/account", { method: "DELETE" });
                        authStore.getState().setSession(null);
                        nav("/");
                      });
                  }}
                >
                  <Trash2 size={16} /> Delete my profile
                </Button>
              )}
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
function OrderPage() {
  const tracking = useLocation().pathname.endsWith("/track");
  const account = authStore((s) => s.user);
  const { id } = useParams();
  const {
    data: o,
    loading,
    error,
  } = useLoad(
    () =>
      account
        ? api("/orders/" + id)
        : Promise.reject(Error("Sign in to view this order.")),
    [id, account?.id],
  );
  const waiting = o?.method === "online" && o.paymentStatus === "pending";
  const [checks, setChecks] = useState(0),
    [cancelError, setCancelError] = useState("");
  // Back from PhonePe: check the payment every 4 seconds for up to 2 minutes.
  useEffect(() => {
    if (!waiting || checks >= 30) return;
    let alive = true;
    const timer = setTimeout(
      async () => {
        const r = await api("/orders/" + id + "/confirm", {
          method: "POST",
        }).catch(() => null);
        if (!alive) return;
        if (r && r.status !== "pending") {
          if (r.status === "paid") sessionStorage.removeItem("coupon");
          // A full load also refreshes the bag.
          window.location.replace("/order/" + id + "/success");
        } else setChecks((n) => n + 1);
      },
      checks ? 4000 : 0,
    );
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [waiting, checks, id]);
  return (
    <main className="section">
      <div className="panel success">
        {!tracking && o?.status === "confirmed" ? (
          <OrderPlaced order={o} />
        ) : (
          <>
            <Package size={44} />
            <h1>{tracking ? "Order tracking" : "Order status"}</h1>
          </>
        )}
        <Feedback error={error} />
        {loading ? (
          <p>Loading…</p>
        ) : (
          o && (
            <>
              <p>Order: {o._id}</p>
              {o.testMode && <span className="notice">Test mode</span>}
              {o.paymentStatus === "failed" && (
                <Link className="btn" to="/checkout">
                  Retry checkout
                </Link>
              )}
              {o.paymentStatus === "pending" && (
                <p>
                  {checks < 30
                    ? "Checking your payment with PhonePe…"
                    : "Your payment is not confirmed yet. If money was deducted, do not pay again. Reload this page in a few minutes."}
                </p>
              )}
              {waiting && (
                <>
                  <Feedback error={cancelError} />
                  <Button
                    className="secondary"
                    onClick={() =>
                      api("/orders/" + id + "/cancel", { method: "POST" })
                        .then(() => window.location.reload())
                        .catch((e) => setCancelError(e.message))
                    }
                  >
                    I did not pay, cancel this order
                  </Button>
                </>
              )}
              <p className="notice">
                {o.status} · Payment:{" "}
                {{
                  cod_pending: "cash on delivery",
                  cod_collected: "collected on delivery",
                }[o.paymentStatus] || o.paymentStatus}
              </p>
              {o.items.map((i) => (
                <div className="summary-line" key={i.product}>
                  <span>
                    {i.name} × {i.quantity}
                  </span>
                  <strong>{money(i.price * i.quantity)}</strong>
                </div>
              ))}
              <div className="summary-line">
                <strong>Total</strong>
                <strong>{money(o.total)}</strong>
              </div>
              <p>Tracking: {o.tracking || "Not assigned yet"}</p>
              {!tracking && (
                <Link className="textlink" to={"/order/" + id + "/track"}>
                  Track this order →
                </Link>
              )}
              {tracking && <p>Check back here for updates from the store.</p>}
            </>
          )
        )}
        <Link className="btn" to="/account/orders">
          My orders
        </Link>
      </div>
    </main>
  );
}
function Privacy() {
  return (
    <main className="section policy">
      <h1>Privacy & cookies</h1>
      <p>
        At Bowlistry, we use account details, delivery addresses and order
        records to operate the store, deliver purchases, prevent abuse and meet
        legal obligations. PhonePe processes online payments. Our courier
        partners receive your name, phone, address and order
        details to deliver your order. We store your order,
        address, payment reference and status. We never store card details or
        UPI PINs. We send only the PIN code to the postal lookup service for
        location suggestions.
      </p>
      <h2>Data and vendors</h2>
      <p>
        We store records and contact messages in MongoDB. The live store can use
        local WebP product images, SMTP delivery for transactional emails, and
        identity providers when you choose social sign-in. Service providers
        receive only information required for their role. We use necessary
        session and CSRF cookies and local storage for shopping preferences,
        including your bag, wishlist, colour mode, festive effects and music
        settings. Google sign-in, when configured, shares your verified email
        and basic profile. Contact messages are stored for the store team. We do
        not use advertising cookies.
      </p>
      <h2>Analytics cookies</h2>
      <p>
        Only if you accept, we load Google Tag Manager and Google Analytics to
        measure visits and how the store is used. They set cookies and send
        usage data, such as pages viewed and device type, to Google. We do not
        send your name, email, phone or address to analytics.
      </p>
      <ConsentSettings />
      <h2>Your choices</h2>
      <p>
        Access, update, export or request deletion of your profile through your
        account. Transaction records may be retained for statutory accounting,
        dispute resolution and fraud prevention. For privacy questions,{" "}
        <Link className="textlink" to="/contact">
          contact the store
        </Link>
        .
      </p>
      <h2>Security and retention</h2>
      <p>
        We limit access and retain information only as necessary for specified
        purposes. Do not provide unnecessary sensitive data. Changes to this
        notice will be displayed here.
      </p>
    </main>
  );
}
function Footer() {
  const categories = React.useContext(Catalog);
  const reduced = useReducedMotion();
  const help = [
    ["/faq", "FAQ"],
    ["/shipping", "Shipping"],
    ["/returns", "Returns & refunds"],
    ["/account/orders", "Track an order"],
    ["/contact", "Contact us"],
  ];
  const company = [
    ["/about", "About Bowlistry"],
    ["/journal", "Journal"],
    ["/terms", "Terms"],
    ["/privacy", "Privacy & cookies"],
  ];
  return (
    <footer className="site-footer">
      <section className="footer-cta" aria-label="Shop Bowlistry">
        <div>
          <span className="eyebrow">Bowlistry India</span>
          <p className="footer-cta-title">
            Everyday essentials. <em>Extraordinary finds.</em>
          </p>
          <p>
            Free delivery on orders from ₹999, with secure checkout on every
            order.
          </p>
        </div>
        <Link className="btn" to="/shop">
          Shop all finds <ArrowRight aria-hidden="true" />
        </Link>
      </section>
      <div className="footer-main">
        <div className="footer-brand">
          <Link className="brand" to="/">
            <img src="/brand-logo.webp" width="37" height="37" alt="" />
            Bowlistry<span>.</span>
          </Link>
          <p>
            Health, beauty, lifestyle, accessories, toys & games and tech finds,
            delivered across India.
          </p>
          <ul className="footer-perks">
            <li>
              <Truck aria-hidden="true" /> Delivery across India
            </li>
            <li>
              <ShieldCheck aria-hidden="true" /> Secure payments
            </li>
            <li>
              <Heart aria-hidden="true" /> Curated everyday finds
            </li>
          </ul>
          {SOCIAL.length > 0 && (
            <nav
              aria-label="Bowlistry on social media"
              className="footer-social"
            >
              {SOCIAL.map((s) => (
                <a key={s.url} href={s.url} rel="me noopener" target="_blank">
                  {s.name}
                </a>
              ))}
            </nav>
          )}
        </div>
        <nav aria-label="Shop" className="footer-col">
          <h2>Shop</h2>
          <Link to="/shop">Shop all</Link>
          <Link to="/offers">Offers</Link>
          <Link to="/wishlist">Wishlist</Link>
          <Link to="/account">My account</Link>
        </nav>
        {categories.length > 0 && (
          <nav aria-label="Collections" className="footer-col">
            <h2>Collections</h2>
            {categories.slice(0, 6).map((c) => (
              <Link key={c.slug} to={"/category/" + c.slug}>
                {c.name}
              </Link>
            ))}
            {categories.length > 6 && <Link to="/shop">All categories</Link>}
          </nav>
        )}
        <nav aria-label="Help" className="footer-col">
          <h2>Help</h2>
          {help.map(([to, label]) => (
            <Link key={to} to={to}>
              {label}
            </Link>
          ))}
        </nav>
        <nav aria-label="Bowlistry" className="footer-col">
          <h2>Bowlistry</h2>
          {company.map(([to, label]) => (
            <Link key={to} to={to}>
              {label}
            </Link>
          ))}
        </nav>
      </div>
      <div className="footer-bottom">
        <small>
          © {new Date().getFullYear()} Bowlistry · Prices in Indian rupees
        </small>
        <button
          type="button"
          className="to-top"
          onClick={() =>
            window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" })
          }
        >
          Back to top <ArrowUp aria-hidden="true" />
        </button>
      </div>
      <div className="footer-wordmark" aria-hidden="true">
        Bowlistry<span>.</span>
      </div>
    </footer>
  );
}
function Protected({ children }) {
  const user = authStore((s) => s.user),
    location = useLocation();
  if (user) return children;
  if (location.pathname === "/account") return <AuthPage />;
  return (
    <Navigate
      replace
      to="/login"
      state={{ from: location.pathname + location.search }}
    />
  );
}
function Layout() {
  const isAdmin = useLocation().pathname === "/admin";
  const { data: categories = [], error: categoryError } = useLoad(
    () => api("/products/categories"),
    [isAdmin],
  );
  const dark = useShop((s) => s.dark);
  const ready = authStore((s) => s.ready);
  const location = useLocation();
  useEffect(() => {
    initAuth();
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", dark ? "#191522" : "#38245b");
  }, [dark]);
  return (
    <Catalog.Provider value={categories}>
      <MotionConfig reducedMotion="user">
        <a href="#content" className="skip">
          Skip to content
        </a>
        {isAdmin ? (
          <header>
            <Link to="/" className="brand">
              <img src="/brand-logo.webp" width="37" height="37" alt="" />
              Bowlistry
            </Link>
            <Link className="textlink" to="/">
              Storefront
            </Link>
            <button
              aria-label="Toggle colour mode"
              onClick={useShop.getState().toggleDark}
            >
              {dark ? <Sun /> : <Moon />}
            </button>
          </header>
        ) : (
          <Header />
        )}
        <Feedback error={categoryError} />
        <Effects />
        <BagSession Login={AuthPage} />
        <Trail />
        <div id="content" tabIndex="-1">
          {!ready &&
          (location.pathname.startsWith("/account") ||
            ["/admin", "/checkout"].includes(location.pathname) ||
            location.pathname.startsWith("/order/")) ? (
            <main className="section">
              <Skeleton />
            </main>
          ) : (
            <AnimatePresence mode="wait">
              <motion.div
                key={location.pathname}
                initial={{ opacity: 0.5, y: 5 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0.5 }}
                transition={{ duration: 0.2 }}
              >
                <React.Suspense fallback={<Skeleton />}>
                  <Routes location={location}>
                    <Route path="/category/:category" element={<Shop />} />
                    <Route path="/search" element={<Shop />} />
                    <Route path="/cart" element={<CartDrawer page />} />
                    {[
                      "about",
                      "contact",
                      "faq",
                      "shipping",
                      "returns",
                      "terms",
                    ].map((path) => (
                      <Route key={path} path={"/" + path} element={<Info />} />
                    ))}
                    <Route path="/" element={<Home />} />
                    <Route path="/shop" element={<Shop />} />
                    <Route path="/wishlist" element={<Shop onlyWish />} />
                    <Route path="/product/:slug" element={<Detail />} />
                    <Route
                      path="/checkout"
                      element={
                        <Protected>
                          <Checkout />
                        </Protected>
                      }
                    />
                    <Route path="/order/:id" element={<OrderPage />} />
                    <Route
                      path="/account"
                      element={
                        <Protected>
                          <Account />
                        </Protected>
                      }
                    />
                    {["profile", "addresses", "orders"].map((x) => (
                      <Route
                        key={x}
                        path={"/account/" + x}
                        element={
                          <Protected>
                            <Account />
                          </Protected>
                        }
                      />
                    ))}
                    {["success", "track"].map((x) => (
                      <Route
                        key={x}
                        path={"/order/:id/" + x}
                        element={<OrderPage />}
                      />
                    ))}
                    <Route
                      path="/forgot-password"
                      element={<AuthPage mode="forgot" />}
                    />
                    {["journal", "offers"].map((x) => (
                      <Route
                        key={x}
                        path={"/" + x}
                        element={
                          <Explore Card={Card} categories={categories} />
                        }
                      />
                    ))}
                    {["login", "register", "forgot", "reset", "verify"].map(
                      (mode) => (
                        <Route
                          key={mode}
                          path={"/" + mode}
                          element={<AuthPage key={mode} mode={mode} />}
                        />
                      ),
                    )}
                    <Route path="/admin" element={<Admin />} />
                    <Route path="/privacy" element={<Privacy />} />
                    <Route path="*" element={<Explore Card={Card} />} />
                  </Routes>
                </React.Suspense>
              </motion.div>
            </AnimatePresence>
          )}
        </div>
        {!isAdmin && <Footer />}
        {!isAdmin && <Consent />}
        <CartDrawer />
      </MotionConfig>
    </Catalog.Provider>
  );
}
createRoot(document.getElementById("root")).render(
  <BrowserRouter>
    <Layout />
  </BrowserRouter>,
);
