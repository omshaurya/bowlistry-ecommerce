import React, { useState } from "react";
import { Link } from "react-router-dom";
import { api, authStore, money } from "./api";
import { Button, Feedback } from "./shared";
export function AdminLogin() {
  const [error, set] = useState(""),
    [busy, wait] = useState(false);
  async function login(e) {
    e.preventDefault();
    wait(true);
    const body = Object.fromEntries(new FormData(e.currentTarget));
    try {
      authStore
        .getState()
        .setSession(
          await api("/auth/admin-login", {
            method: "POST",
            body,
            retry: false,
          }),
        );
    } catch (e) {
      set(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <main className="auth-layout">
      <form className="panel auth-panel" onSubmit={login}>
        <span className="eyebrow">Store management</span>
        <h1>Owner sign in</h1>
        <label>
          Username
          <input required autoComplete="username" name="username" />
        </label>
        <label>
          Password
          <input
            required
            name="password"
            type="password"
            autoComplete="current-password"
          />
        </label>
        <Feedback error={error} />
        <Button disabled={busy}>
          {busy ? "Signing in…" : "Sign in"}
        </Button>
        <Link className="textlink" to="/">
          Back to shop
        </Link>
      </form>
    </main>
  );
}
const PAGE = 100;
// Details and photos come from GitHub, so stock is the only thing to edit here.
export function Stock({ rows, categories, task }) {
  const [query, setQuery] = useState(""),
    [category, setCategory] = useState(""),
    [low, setLow] = useState(false),
    [shown, setShown] = useState(PAGE),
    [draft, setDraft] = useState({});
  const q = query.trim().toLowerCase();
  const list = rows.filter(
    (p) =>
      (!q || p.name.toLowerCase().includes(q) || p.slug.includes(q)) &&
      (!category || p.category === category) &&
      (!low || p.stock < 5),
  );
  return (
    <section className="panel">
      <h2>Stock</h2>
      <p>
        Product details and photos are changed on GitHub, in the{" "}
        <code>catalog</code> folder. Its README explains how.
      </p>
      <div className="stock-filters">
        <label>
          Search
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <label>
          Category
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option value="">All</option>
            {categories.map((c) => (
              <option key={c._id}>{c.name}</option>
            ))}
          </select>
        </label>
        <label className="choice">
          <input
            type="checkbox"
            checked={low}
            onChange={(e) => setLow(e.target.checked)}
          />{" "}
          Under 5 left
        </label>
      </div>
      <p className="muted">{list.length} products</p>
      {list.slice(0, shown).map((p) => {
        const value = draft[p._id] ?? String(p.stock);
        const changed = value !== "" && Number(value) !== p.stock;
        return (
          <form
            className="stock-row"
            key={p._id}
            onSubmit={(e) => {
              e.preventDefault();
              task(() =>
                api("/admin/products/" + p._id + "/stock", {
                  method: "PUT",
                  body: { stock: Number(value), was: p.stock },
                }),
              ).then((ok) => {
                if (ok) setDraft(({ [p._id]: _, ...rest }) => rest);
              });
            }}
          >
            <img src={p.images[0]} alt="" width="48" height="48" loading="lazy" />
            <span>
              <strong>{p.name}</strong>
              <small>
                {p.active ? "" : "Hidden · "}
                {p.category} · {money(p.price)}
                {p.held > 0 && " · " + p.held + " held for payment"}
              </small>
            </span>
            <input
              type="number"
              min="0"
              max="100000"
              step="1"
              required
              aria-label={"Stock of " + p.name}
              value={value}
              onChange={(e) =>
                setDraft({ ...draft, [p._id]: e.target.value })
              }
            />
            <Button className="secondary" disabled={!changed}>
              Save
            </Button>
          </form>
        );
      })}
      {list.length > shown && (
        <Button
          type="button"
          className="secondary"
          onClick={() => setShown(shown + PAGE)}
        >
          Show more
        </Button>
      )}
    </section>
  );
}
