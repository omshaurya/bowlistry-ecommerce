import { create } from "zustand";
export const authStore = create((set) => ({
  user: null,
  token: null,
  ready: false,
  setSession: (data) =>
    set({
      user: data?.user ?? null,
      token: data?.accessToken ?? null,
      ready: true,
    }),
  setUser: (user) => set({ user }),
}));
let csrfToken = "",
  refreshPromise = null;
export async function csrf() {
  if (csrfToken)
    csrfToken =
      document.cookie
        .split("; ")
        .find((c) => c.startsWith("csrf="))
        ?.slice(5) || "";
  if (!csrfToken) {
    const r = await fetch("/api/auth/csrf", { credentials: "include" });
    const d = await r.json();
    if (!r.ok) throw Error(d.error ?? "Unable to establish session");
    hasSession = r.headers.get("X-Session-Present") === "yes";
    csrfToken = d.csrfToken;
  }
  return csrfToken;
}
async function refresh() {
  if (!refreshPromise)
    refreshPromise = (async () => {
      try {
        const t = await csrf();
        const r = await fetch("/api/auth/refresh", {
          method: "POST",
          credentials: "include",
          headers: { "x-csrf-token": t },
        });
        if (!r.ok) throw Error("No session");
        const d = await r.json();
        authStore.getState().setSession(d);
        return true;
      } catch {
        authStore.getState().setSession(null);
        return false;
      } finally {
        refreshPromise = null;
      }
    })();
  return refreshPromise;
}
let hasSession = false;
export async function initAuth() {
  try {
    await csrf();
    if (hasSession) return refresh();
  } catch {}
  authStore.getState().setSession(null);
}
export async function api(path, { method = "GET", body, retry = true, file = false } = {}) {
  const headers = {};
  if (method !== "GET") headers["x-csrf-token"] = await csrf();
  const token = authStore.getState().token;
  if (token) headers.Authorization = "Bearer " + token;
  if (body && !(body instanceof FormData)) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(body);
  }
  const r = await fetch("/api" + path, {
    method,
    body,
    headers,
    credentials: "include",
  });
  if (file && r.ok) return r.blob();
  const data = await r
    .json()
    .catch(() => ({ error: "Server returned an invalid response" }));
  if (r.status === 401 && retry && token && !path.startsWith("/auth/login")) {
    if (await refresh()) {
      if (typeof body === "string") body = JSON.parse(body);
      return api(path, { method, body, retry: false, file });
    }
  }
  if (!r.ok) throw Error(data.error ?? "Request failed");
  return data;
}
export const money = (n) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: n % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(n / 100);
