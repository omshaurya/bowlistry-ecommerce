import { AdminLogin, Categories, Sortable, Upload } from "./Manage";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Button, Feedback, useLoad } from "./shared";
import { api, authStore, money } from "./api";
const emptyProduct = {
  name: "",
  slug: "",
  category: "",
  description: "",
  images: [],
  durability: [],
  material: "",
  warranty: "",
  lifespan: "",
  price: 0,
  mrp: 0,
  gstRate: 18,
  stock: 0,
  active: false,
  featured: false,
};
// The right column (Products, Coupons, Categories) is sticky on wide screens. Its box must end
// inside the screen wherever it starts, or the last rows of its list stay hidden below the fold.
function useFitRight() {
  useEffect(() => {
    let frame = 0;
    const fit = () => {
      frame = 0;
      for (const el of document.querySelectorAll(".admin-right"))
        el.style.setProperty(
          "--right-top",
          Math.round(Math.max(72, el.getBoundingClientRect().top)) + "px",
        );
    };
    const queue = () => frame || (frame = requestAnimationFrame(fit));
    // Tabs such as Categories draw their box after loading, so refit whenever the page changes.
    const watch = new MutationObserver(queue);
    watch.observe(document.body, { childList: true, subtree: true });
    addEventListener("scroll", queue, { passive: true });
    addEventListener("resize", queue);
    fit();
    return () => {
      watch.disconnect();
      removeEventListener("scroll", queue);
      removeEventListener("resize", queue);
      cancelAnimationFrame(frame);
    };
  }, []);
}

export default function Admin() {
  const user = authStore((s) => s.user);
  const [tab, setTab] = useState("Dashboard"),
    [rev, setRev] = useState(0),
    [draft, setDraft] = useState(emptyProduct),
    [editId, setEditId] = useState(""),
    [coupon, setCoupon] = useState({
      code: "",
      percent: 10,
      maxDiscount: 10000,
      minSubtotal: 49900,
      expires: "",
      maxUses: 0,
      perUser: 1,
      active: true,
    }),
    [err, setErr] = useState(""),
    [notice, setNotice] = useState(""),
    [tracking, setTracking] = useState({});
  useFitRight();
  const { data, loading, error } = useLoad(
    () =>
      user?.role === "admin"
        ? api("/admin/" + tab.toLowerCase())
        : Promise.resolve(null),
    [tab, rev, user?.role],
  );
  const task = async (fn) => {
    try {
      setErr("");
      await fn();
      setNotice("Saved successfully");
      setRev((x) => x + 1);
      return true;
    } catch (e) {
      setErr(e.message);
      return false;
    }
  };
  const [scope, choose] = useState("");
  const [sort, setSort] = useState({ key: "position", dir: "asc" });
  const formRef = useRef();
  // Keep showing the last data for this tab while a save reloads it, so lists
  // don't vanish and lose their scroll position after every change.
  const shown = useLatest(data, tab);
  const { data: catData, error: catError } = useLoad(
    () =>
      user?.role === "admin" ? api("/admin/categories") : Promise.resolve([]),
    [rev, user?.role],
  );
  const cats = useLatest(catData, "categories") ?? [];
  const products = tab === "Products" && Array.isArray(shown) ? shown : null;
  const rows = useMemo(
    () => sortProducts(products ?? [], scope, sort),
    [products, scope, sort],
  );
  const manual = sort.key === "position" && sort.dir === "asc";
  if (user?.role !== "admin") return <AdminLogin />;
  const edit = (p) => {
    const {
      _id,
      createdAt,
      updatedAt,
      held,
      position,
      categoryPosition,
      ...d
    } = p;
    setEditId(_id);
    setDraft(d);
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  return (
    <main className="section">
      <span className="eyebrow">Store management</span>
      <div className="section-title">
        <h1>Admin dashboard</h1>
        <Button
          onClick={() =>
            task(async () => {
              await api("/auth/logout", { method: "POST" });
              authStore.getState().setSession(null);
            })
          }
        >
          Sign out
        </Button>
      </div>
      <nav className="admin-tabs" aria-label="Admin navigation">
        {[
          "Dashboard",
          "Products",
          "Categories",
          "Orders",
          "Coupons",
          "Inquiries",
        ].map((t) => (
          <Button
            className={tab === t ? "" : "secondary"}
            key={t}
            onClick={() => {
              setTab(t);
              setNotice("");
            }}
          >
            {t}
          </Button>
        ))}
      </nav>
      <Feedback error={err || error || catError} notice={notice} />
      {loading && shown === undefined ? (
        <p>Loading…</p>
      ) : tab === "Dashboard" && shown ? (
        <div className="metrics">
          {[
            ["Products", shown.products],
            ["Revenue", money(shown.revenue)],
            ["Orders", shown.total],
            ["Paid orders", shown.paidOrders],
            ["Low stock", shown.lowStock],
          ].map(([k, v]) => (
            <div className="panel" key={k}>
              <p>{k}</p>
              <h2>{v}</h2>
            </div>
          ))}
        </div>
      ) : null}
      {tab === "Inquiries" &&
        Array.isArray(shown) &&
        shown.map((i) => (
          <article className="panel" key={i._id}>
            <strong>{i.email}</strong>
            <p>{i.message}</p>
          </article>
        ))}
      {tab === "Categories" && Array.isArray(shown) && (
        <Categories rows={shown} task={task} />
      )}
      {tab === "Products" && (
        <div className="admin-split">
          <section className="panel admin-left" ref={formRef}>
            <h2>{editId ? "Edit product" : "Create product"}</h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                task(async () => {
                  await api("/admin/products" + (editId ? "/" + editId : ""), {
                    method: editId ? "PUT" : "POST",
                    body: {
                      ...draft,
                      durability: draft.durability.filter(Boolean),
                    },
                  });
                  setDraft(emptyProduct);
                  setEditId("");
                });
              }}
            >
              {[
                "name",
                "slug",
                "description",
                "material",
                "warranty",
                "lifespan",
              ].map((k) => (
                <label key={k}>
                  {k}
                  <input
                    required={["name", "slug", "description"].includes(k)}
                    value={draft[k]}
                    onChange={(e) =>
                      setDraft({ ...draft, [k]: e.target.value })
                    }
                  />
                </label>
              ))}
              <label>
                Category
                <select
                  value={draft.category}
                  onChange={(e) =>
                    setDraft({ ...draft, category: e.target.value })
                  }
                >
                  <option value="">Select category</option>
                  {cats
                    .map((x) => x.name)
                    .map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                </select>
              </label>
              {["price", "mrp", "gstRate", "stock"].map((k) => (
                <label key={k}>
                  {k === "price" || k === "mrp" ? k + " in INR" : k}
                  <input
                    type="number"
                    min="0"
                    step={["price", "mrp"].includes(k) ? ".01" : "1"}
                    value={
                      ["price", "mrp"].includes(k) ? draft[k] / 100 : draft[k]
                    }
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        [k]: Math.round(
                          Number(e.target.value) *
                            (["price", "mrp"].includes(k) ? 100 : 1),
                        ),
                      })
                    }
                  />
                </label>
              ))}
              <label>
                Durability points (one per line)
                <textarea
                  value={draft.durability.join("\n")}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      durability: e.target.value.split("\n"),
                    })
                  }
                />
              </label>
              <label>
                Product image paths or Cloudinary URLs (one URL per line)
                <textarea
                  value={draft.images.join("\n")}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      images: e.target.value.split("\n").filter(Boolean),
                    })
                  }
                />
              </label>
              <Upload
                slug={draft.slug}
                max={6 - draft.images.length}
                receive={(paths) =>
                  setDraft((d) => ({ ...d, images: [...d.images, ...paths] }))
                }
              />
              <div className="thumbs">
                {draft.images
                  .filter((x) => x.startsWith("/products/"))
                  .map((x) => (
                    <img key={x} alt="" width="60" src={x} />
                  ))}
              </div>
              <label className="choice">
                <input
                  type="checkbox"
                  checked={draft.active}
                  onChange={(e) =>
                    setDraft({ ...draft, active: e.target.checked })
                  }
                />{" "}
                Published
              </label>
              <label className="choice">
                <input
                  type="checkbox"
                  checked={draft.featured}
                  onChange={(e) =>
                    setDraft({ ...draft, featured: e.target.checked })
                  }
                />{" "}
                Featured
              </label>
              <Button>Save product</Button>
              <Button
                type="button"
                className="secondary"
                onClick={() => {
                  setDraft(emptyProduct);
                  setEditId("");
                }}
              >
                New product
              </Button>
            </form>
          </section>
          <section className="panel admin-right">
            <div className="admin-right-head">
              <h2>Products</h2>
              <div className="admin-sort">
                <label>
                  Collection
                  <select value={scope} onChange={(e) => choose(e.target.value)}>
                    <option value="">All shop products</option>
                    {cats.map((c) => (
                      <option key={c._id}>{c.name}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Sort by
                  <select
                    value={sort.key}
                    onChange={(e) => setSort({ key: e.target.value, dir: "asc" })}
                  >
                    <option value="position">Listing order</option>
                    <option value="name">Name</option>
                    <option value="price">Price</option>
                  </select>
                </label>
                <Button
                  type="button"
                  className="secondary"
                  aria-label={"Sort direction: " + directionLabel(sort)}
                  onClick={() =>
                    setSort({ ...sort, dir: sort.dir === "asc" ? "desc" : "asc" })
                  }
                >
                  {directionLabel(sort)}
                </Button>
              </div>
              {!manual && rows.length > 0 && (
                <p className="admin-sort-note">
                  Sorted view, so drag and arrows are off.{" "}
                  <button
                    type="button"
                    className="textlink"
                    onClick={() =>
                      task(() =>
                        api("/admin/positions", {
                          method: "POST",
                          body: {
                            scope: scope ? "category" : "products",
                            category: scope || undefined,
                            ids: rows.map((p) => p._id),
                          },
                        }),
                      ).then(
                        (ok) => ok && setSort({ key: "position", dir: "asc" }),
                      )
                    }
                  >
                    Save as {scope || "shop"} listing order
                  </button>
                </p>
              )}
            </div>
            <div className="admin-scroll" data-lenis-prevent>
              {products && (
                <Sortable
                  rows={rows}
                  locked={!manual}
                  meta={(p) => money(p.price) + " · " + p.stock + " units"}
                  category={scope || undefined}
                  scope={scope ? "category" : "products"}
                  task={task}
                >
                  {(p) => (
                    <>
                      <button onClick={() => edit(p)}>Edit</button>
                      <button
                        onClick={() => {
                          if (confirm("Delete " + p.name + " permanently?"))
                            task(() =>
                              api("/admin/products/" + p._id, {
                                method: "DELETE",
                              }),
                            );
                        }}
                      >
                        Delete
                      </button>
                    </>
                  )}
                </Sortable>
              )}
            </div>
          </section>
        </div>
      )}
      {tab === "Orders" && Array.isArray(shown) && (
        <section className="panel">
          {!shown.length && <p>No orders yet.</p>}
          {shown.map((o) => (
            <div className="admin-order" key={o._id}>
              <strong>{o._id}</strong> — {o.status} — {money(o.total)}
              <p>
                {o.testMode ? "Test · " : ""}
                {o.paymentStatus} · {o.razorpayPaymentId || "No payment ID"}
              </p>
              <p>
                {o.items.map((i) => i.name + " × " + i.quantity).join(", ")}
              </p>
              <p>
                {o.address?.name}, {o.address?.line1}, {o.address?.city},{" "}
                {o.address?.state} {o.address?.pin} · {o.address?.phone}
              </p>
              <label>
                Tracking
                <input
                  value={tracking[o._id] ?? o.tracking ?? ""}
                  onChange={(e) =>
                    setTracking({ ...tracking, [o._id]: e.target.value })
                  }
                />
              </label>
              {(o.status === "confirmed" && o.paymentStatus === "paid"
                ? ["shipped"]
                : o.status === "shipped"
                  ? ["delivered"]
                  : o.status === "pending"
                    ? ["cancelled"]
                    : []
              ).map((status) => (
                <Button
                  className="secondary"
                  key={status}
                  onClick={() =>
                    task(() =>
                      api("/admin/orders/" + o._id, {
                        method: "PATCH",
                        body: {
                          status,
                          ...(tracking[o._id]
                            ? { tracking: tracking[o._id] }
                            : {}),
                        },
                      }),
                    )
                  }
                >
                  {status}
                </Button>
              ))}
            </div>
          ))}
        </section>
      )}
      {tab === "Coupons" && (
        <div className="admin-split">
        <section className="panel admin-left">
          <h2>{coupon.code ? "Coupon " + coupon.code : "New coupon"}</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              task(() =>
                api("/admin/coupons", { method: "POST", body: coupon }),
              );
            }}
          >
            {[
              "code",
              "percent",
              "maxDiscount",
              "minSubtotal",
              "expires",
              "maxUses",
              "perUser",
            ].map(
              (k) => (
                <label key={k}>
                  {k}{" "}
                  {["maxDiscount", "minSubtotal"].includes(k)
                    ? "(paise)"
                    : ["maxUses", "perUser"].includes(k)
                      ? "(0 = unlimited)"
                      : ""}
                  <input
                    required
                    type={
                      k === "code"
                        ? "text"
                        : k === "expires"
                          ? "date"
                          : "number"
                    }
                    value={coupon[k]}
                    onChange={(e) =>
                      setCoupon({
                        ...coupon,
                        [k]: ["code", "expires"].includes(k)
                          ? e.target.value
                          : Number(e.target.value),
                      })
                    }
                  />
                </label>
              ),
            )}
            <label className="choice">
              <input
                type="checkbox"
                checked={coupon.active}
                onChange={(e) =>
                  setCoupon({ ...coupon, active: e.target.checked })
                }
              />{" "}
              Active
            </label>
            <Button>Save coupon</Button>
          </form>
        </section>
        <section className="panel admin-right">
          <div className="admin-right-head">
            <h2>Saved coupons</h2>
          </div>
          <div className="admin-scroll" data-lenis-prevent>
          {Array.isArray(shown) && !shown.length && <p>No coupons yet.</p>}
          {Array.isArray(shown) &&
            shown.map((c) => (
              <div key={c._id} className="summary-line">
                <span>
                  {c.code} — {c.percent}%
                </span>
                <button
                  className="textlink"
                  onClick={() =>
                    setCoupon({
                      code: c.code,
                      percent: c.percent,
                      maxDiscount: c.maxDiscount,
                      minSubtotal: c.minSubtotal,
                      expires: c.expires.slice(0, 10),
                      maxUses: c.maxUses ?? 0,
                      perUser: c.perUser ?? 1,
                      active: c.active,
                    })
                  }
                >
                  Edit
                </button>
              </div>
            ))}
          </div>
        </section>
        </div>
      )}
    </main>
  );
}

// Last loaded value for `key`: kept while a save reloads it, reset when key changes.
function useLatest(value, key) {
  const ref = useRef({ key, value });
  if (ref.current.key !== key) ref.current = { key, value: undefined };
  if (value !== undefined) ref.current.value = value;
  return ref.current.value;
}
const byNumber = (a, b) =>
  (Number.isFinite(a) ? a : Number.MAX_SAFE_INTEGER) -
  (Number.isFinite(b) ? b : Number.MAX_SAFE_INTEGER);
const byText = (a, b) =>
  String(a ?? "").localeCompare(String(b ?? ""), "en-IN", {
    sensitivity: "base",
    numeric: true,
  });
// Always returns a new array (never sorts loaded data in place) so React re-renders.
function sortProducts(list, scope, { key, dir }) {
  const compare = {
    position: (a, b) =>
      scope
        ? byNumber(a.categoryPosition, b.categoryPosition)
        : byNumber(a.position, b.position),
    name: (a, b) => byText(a.name, b.name),
    price: (a, b) => byNumber(Number(a.price), Number(b.price)),
  }[key];
  const sign = dir === "desc" ? -1 : 1;
  return (scope ? list.filter((p) => p.category === scope) : [...list]).sort(
    (a, b) =>
      sign * (compare(a, b) || byText(a.name, b.name)) || byText(a._id, b._id),
  );
}
function directionLabel({ key, dir }) {
  const up = dir === "asc";
  if (key === "name") return up ? "A → Z" : "Z → A";
  if (key === "price") return up ? "Low → High" : "High → Low";
  return up ? "First → Last" : "Last → First";
}
