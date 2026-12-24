import { AdminLogin, Stock } from "./Manage";
import React, { useEffect, useRef, useState } from "react";
import { Button, Feedback, useLoad } from "./shared";
import { api, authStore, money } from "./api";
// The right column (Coupons) is sticky on wide screens. Its box must end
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
    // Tabs draw their box after loading, so refit whenever the page changes.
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
    [tracking, setTracking] = useState({}),
    [exporting, setExporting] = useState(false),
    [testing, setTesting] = useState(false);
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
  // Keep showing the last data for this tab while a save reloads it, so lists
  // don't vanish and lose their scroll position after every change.
  const shown = useLatest(data, tab);
  const { data: catData, error: catError } = useLoad(
    () =>
      user?.role === "admin" ? api("/admin/categories") : Promise.resolve([]),
    [rev, user?.role],
  );
  const cats = useLatest(catData, "categories") ?? [];
  if (user?.role !== "admin") return <AdminLogin />;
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
          "Orders",
          "Coupons",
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
        <>
        <section className="panel">
          <h2>Excel report</h2>
          <p>
            Every order, customer, product and coupon in one file. The
            same report is emailed to you every Monday morning.
          </p>
          <Button
            disabled={exporting}
            onClick={async () => {
              setExporting(true);
              setErr("");
              try {
                const url = URL.createObjectURL(
                  await api("/admin/report", { file: true }),
                );
                const a = document.createElement("a");
                a.href = url;
                a.download =
                  "bowlistry-report-" +
                  new Date().toLocaleDateString("en-CA") +
                  ".xlsx";
                a.click();
                setTimeout(() => URL.revokeObjectURL(url), 10000);
              } catch (e) {
                setErr(e.message);
              } finally {
                setExporting(false);
              }
            }}
          >
            {exporting ? "Preparing…" : "Download Excel"}
          </Button>
        </section>
        <section className="panel">
          <h2>Emails</h2>
          <p>
            Order, weekly report and contact emails go to{" "}
            <strong>{shown.mail.to}</strong>.
          </p>
          {shown.mail.waiting + shown.mail.failed > 0 && (
            <p className="alert">
              {shown.mail.waiting} waiting to be retried, {shown.mail.failed}{" "}
              given up. Send a test email to see what is wrong.
            </p>
          )}
          <Button
            disabled={testing}
            onClick={async () => {
              setTesting(true);
              setErr("");
              setNotice("");
              try {
                await api("/admin/test-email", { method: "POST" });
                setNotice("Test email sent. Check your inbox and spam folder.");
              } catch (e) {
                setErr(e.message);
              } finally {
                setTesting(false);
              }
            }}
          >
            {testing ? "Sending…" : "Send test email"}
          </Button>
        </section>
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
        </>
      ) : null}
      {tab === "Products" && Array.isArray(shown) && (
        <Stock rows={shown} categories={cats} task={task} />
      )}
      {tab === "Orders" && Array.isArray(shown) && (
        <section className="panel">
          {!shown.length && <p>No orders yet.</p>}
          {shown.map((o) => (
            <div className="admin-order" key={o._id}>
              <strong>{o._id}</strong> — {o.status} — {money(o.total)}
              <p>
                {o.testMode ? "Test · " : ""}
                {o.paymentStatus} · {o.method === "cod"
                  ? "Cash on delivery"
                  : o.phonepePaymentId || "No payment ID"}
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
                : o.status === "confirmed" && o.method === "cod"
                ? ["shipped", "cancelled"]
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
