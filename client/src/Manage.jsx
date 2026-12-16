import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { api, authStore } from "./api";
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
// Large photos are re-encoded in the browser (the server resizes to 1200 px anyway).
async function shrink(file) {
  if (file.size <= 3500000) return file;
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 2400 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise((done) =>
    canvas.toBlob(done, "image/jpeg", 0.9),
  );
  return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", {
    type: "image/jpeg",
  });
}
export function Upload({ slug, receive, max = 1 }) {
  const [busy, set] = useState(false),
    [error, fail] = useState("");
  async function upload(e) {
    const files = [...e.target.files];
    e.target.value = "";
    if (!files.length) return;
    if (files.length > max || files.some((f) => f.size > 5242880))
      return fail("Select up to " + max + " files, 5 MB each.");
    set(true);
    fail("");
    try {
      // One file per request keeps each upload under the host's 4.5 MB request limit.
      const paths = [];
      for (const f of files) {
        const form = new FormData();
        form.append("images", await shrink(f));
        const r = await api("/admin/images/" + slug, {
          method: "POST",
          body: form,
        });
        paths.push(...r.paths);
      }
      receive(paths);
    } catch (e) {
      fail(e.message);
    } finally {
      set(false);
    }
  }
  return (
    <label>
      Upload WebP, JPEG or PNG · 5 MB each
      <input
        type="file"
        disabled={
          busy || !max || !/^[a-z0-9][a-z0-9-]{1,98}[a-z0-9]$/.test(slug)
        }
        multiple={max > 1}
        accept="image/jpeg,image/png,image/webp"
        onChange={upload}
      />
      {busy ? "Converting…" : !slug ? "Enter a slug first." : ""}
      <Feedback error={error} />
    </label>
  );
}
export function Sortable({
  rows: loaded,
  scope,
  category,
  task,
  locked,
  meta,
  children,
}) {
  const start = useRef(null),
    [target, highlight] = useState(null),
    // Order shown right away after a move, until the saved list comes back.
    [pending, setPending] = useState(null);
  useEffect(() => setPending(null), [loaded]);
  const byId = new Map(loaded.map((r) => [r._id, r]));
  const rows = pending
    ? pending.map((id) => byId.get(id)).filter(Boolean)
    : loaded;
  function hit(e) {
    const row = document
      .elementFromPoint(e.clientX, e.clientY)
      ?.closest("[data-position]");
    return row ? Number(row.dataset.position) : null;
  }
  function drop(e) {
    const to = hit(e);
    if (to !== null) move(start.current, to);
    start.current = null;
    highlight(null);
  }
  function move(from, to) {
    if (locked || from == null || from === to || to < 0 || to >= rows.length)
      return;
    const ids = rows.map((r) => r._id);
    ids.splice(to, 0, ...ids.splice(from, 1));
    setPending(ids);
    Promise.resolve(
      task(() =>
        api("/admin/positions", {
          method: "POST",
          body: { scope, category, ids },
        }),
      ),
    ).then((ok) => ok === false && setPending(null));
  }
  if (!rows.length) return <p>No entries yet.</p>;
  return (
    <>
      {rows.map((r, i) => (
        <article
          data-position={i}
          className={
            (target === i ? "sortRow dropping" : "sortRow") +
            (locked ? " locked" : "")
          }
          draggable={!locked}
          key={r._id}
          onDragStart={(e) => {
            e.dataTransfer.setData("text/plain", r._id);
            start.current = i;
          }}
          onDragEnd={() => (start.current = null)}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            move(start.current, i);
            start.current = null;
          }}
        >
          <div>
            <span
              className="grip"
              title={locked ? "Switch to listing order to drag" : "Drag to reorder"}
              aria-hidden="true"
              onPointerDown={(e) => {
                if (locked) return;
                e.preventDefault();
                start.current = i;
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerMove={(e) => {
                if (e.currentTarget.hasPointerCapture(e.pointerId))
                  highlight(hit(e));
              }}
              onPointerUp={drop}
              onPointerCancel={() => {
                start.current = null;
                highlight(null);
              }}
            >
              ⠿
            </span>
            <strong>{r.name}</strong>
            {meta ? (
              <small className="sort-meta">
                {(r.active ? "Published" : "Draft") + " · " + meta(r)}
              </small>
            ) : (
              <small> · {r.active ? "Published" : "Draft"}</small>
            )}
          </div>
          <div>
            <button
              disabled={locked || !i}
              aria-label={"Move " + r.name + " up"}
              onClick={() => move(i, i - 1)}
            >
              ↑
            </button>
            <button
              disabled={locked || i === rows.length - 1}
              aria-label={"Move " + r.name + " down"}
              onClick={() => move(i, i + 1)}
            >
              ↓
            </button>
            {children(r)}
          </div>
        </article>
      ))}
    </>
  );
}
export function Categories({ rows, task }) {
  const empty = { name: "", slug: "", image: "", active: false };
  const [draft, set] = useState(empty);
  const { _id, ...body } = draft;
  return (
    <div className="admin-split">
      <form
        className="panel admin-left"
        onSubmit={(e) => {
          e.preventDefault();
          task(async () => {
            await api("/admin/categories" + (_id ? "/" + _id : ""), {
              method: _id ? "PUT" : "POST",
              body,
            });
            set(empty);
          });
        }}
      >
        <h2>{_id ? "Edit category" : "New category"}</h2>
        <label>
          Name
          <input
            required
            maxLength={60}
            value={draft.name}
            onChange={(e) => set({ ...draft, name: e.target.value })}
          />
        </label>
        <label>
          Slug
          <input
            required
            pattern="[a-z0-9][a-z0-9\-]{1,98}[a-z0-9]"
            value={draft.slug}
            onChange={(e) => set({ ...draft, slug: e.target.value })}
          />
        </label>
        <Upload
          slug={draft.slug}
          receive={([image]) => set((d) => ({ ...d, image }))}
        />
        <label>
          Image path
          <input
            required
            value={draft.image}
            onChange={(e) => set({ ...draft, image: e.target.value })}
          />
        </label>
        {draft.image.startsWith("/products/") && (
          <img src={draft.image} alt="" width="90" />
        )}
        <label className="choice">
          <input
            type="checkbox"
            checked={draft.active}
            onChange={(e) => set({ ...draft, active: e.target.checked })}
          />
          Published
        </label>
        <Button>Save category</Button>{" "}
        <Button type="button" className="secondary" onClick={() => set(empty)}>
          Clear
        </Button>
      </form>
      <section className="panel admin-right">
        <div className="admin-right-head">
          <h2>Home page order</h2>
        </div>
        <div className="admin-scroll" data-lenis-prevent>
        <Sortable rows={rows} scope="categories" task={task}>
          {(c) => (
            <>
              <button
                onClick={() => {
                  const { name, slug, _id, image, active } = c;
                  set({ name, slug, _id, image, active });
                }}
              >
                Edit
              </button>
              <button
                onClick={() => {
                  if (c.count)
                    return alert(
                      "Move the " +
                        c.count +
                        " products in this category before deleting it.",
                    );
                  if (confirm("Delete " + c.name + "?"))
                    task(async () => {
                      await api("/admin/categories/" + c._id, {
                        method: "DELETE",
                      });
                      set(empty);
                    });
                }}
              >
                Delete
              </button>
            </>
          )}
        </Sortable>
        </div>
      </section>
    </div>
  );
}
