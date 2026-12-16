import { AdminLogin, Categories, Sortable, Upload } from "./Manage";
import React, { useState } from "react";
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
    } catch (e) {
      setErr(e.message);
    }
  };
  const [scope, choose] = useState("");
  const { data: cats = [], error: catError } = useLoad(
    () =>
      user?.role === "admin" ? api("/admin/categories") : Promise.resolve([]),
    [rev, user?.role],
  );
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
          "Demos",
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
      {loading ? (
        <p>Loading…</p>
      ) : tab === "Dashboard" && data ? (
        <div className="metrics">
          {[
            ["Products", data.products],
            ["Revenue", money(data.revenue)],
            ["Orders", data.total],
            ["Paid orders", data.paidOrders],
            ["Low stock", data.lowStock],
          ].map(([k, v]) => (
            <div className="panel" key={k}>
              <p>{k}</p>
              <h2>{v}</h2>
            </div>
          ))}
        </div>
      ) : null}
      {tab === "Inquiries" &&
        Array.isArray(data) &&
        data.map((i) => (
          <article className="panel" key={i._id}>
            <strong>{i.email}</strong>
            <p>{i.message}</p>
          </article>
        ))}
      {tab === "Categories" && Array.isArray(data) && (
        <Categories rows={data} task={task} />
      )}
      {tab === "Products" && (
        <div className="account-grid">
          <section className="panel">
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
          <section className="panel">
            <h2>Products</h2>
            <label>
              Listing order
              <select value={scope} onChange={(e) => choose(e.target.value)}>
                <option value="">All shop products</option>
                {cats.map((c) => (
                  <option key={c._id}>{c.name}</option>
                ))}
              </select>
            </label>
            {Array.isArray(data) && (
              <Sortable
                rows={
                  scope
                    ? data
                        .filter((p) => p.category === scope)
                        .sort((a, b) => a.categoryPosition - b.categoryPosition)
                    : data
                }
                category={scope || undefined}
                scope={scope ? "category" : "products"}
                task={task}
              >
                {(p) => (
                  <>
                    <span>{p.stock} units</span>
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
          </section>
        </div>
      )}
      {tab === "Demos" && Array.isArray(data) && (
        <section className="panel">
          <h2>Demo orders</h2>
          {!data.length && <p>No signed-in demo orders yet.</p>}
          {!data.length && <p>No orders yet.</p>}
          {data.map((o) => (
            <article key={o._id} className="admin-order">
              <strong>
                {o._id} · {money(o.total)}
              </strong>
              <p>
                {new Date(o.createdAt).toLocaleString("en-IN")} ·{" "}
                {o.items.map((i) => i.name + " × " + i.quantity).join(", ")}
              </p>
              <p>No payment or shipment</p>
            </article>
          ))}
        </section>
      )}
      {tab === "Orders" && Array.isArray(data) && (
        <section className="panel">
          {!data.length && <p>No orders yet.</p>}
          {data.map((o) => (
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
        <section className="panel">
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
          {Array.isArray(data) &&
            data.map((c) => (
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
        </section>
      )}
    </main>
  );
}
