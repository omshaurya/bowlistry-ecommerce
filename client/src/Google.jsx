import React, { useEffect, useRef, useState } from "react";
import { api, csrf } from "./api";
import { useShop } from "./store";
let sdk;
function load() {
  if (window.google?.accounts) return Promise.resolve();
  return (sdk ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.onload = resolve;
    script.onerror = () => {
      sdk = null;
      reject(Error("Google sign-in unavailable. Use email instead."));
    };
    document.head.append(script);
  }));
}
export function Google({ clientId, complete }) {
  const ref = useRef(),
    [ready, setReady] = useState(false),
    [error, fail] = useState("");
  const dark = useShop((s) => s.dark);
  useEffect(() => {
    if (!clientId) return;
    let active = true;
    async function start() {
      const [, nonce] = await Promise.all([load(), csrf()]);
      if (!active) return;
      window.google.accounts.id.initialize({
        client_id: clientId,
        nonce,
        auto_select: false,
        callback: async ({ credential }) => {
          if (!active) return;
          try {
            complete(
              await api("/auth/google", {
                method: "POST",
                body: { credential },
                retry: false,
              }),
            );
          } catch (e) {
            fail(e.message);
          }
        },
      });
      setReady(true);
    }
    start().catch((e) => active && fail(e.message));
    return () => {
      active = false;
    };
  }, [clientId]);
  // Google draws the button at a fixed pixel width (200–400), so match the form and redraw on resize or theme change.
  useEffect(() => {
    if (!ready || !ref.current) return;
    let width = 0,
      frame;
    function draw() {
      const next = Math.round(
        Math.max(200, Math.min(400, ref.current.parentElement.clientWidth)),
      );
      if (next === width) return;
      width = next;
      ref.current.replaceChildren();
      window.google.accounts.id.renderButton(ref.current, {
        type: "standard",
        theme: dark ? "filled_black" : "outline",
        size: "large",
        shape: "pill",
        text: "continue_with",
        logo_alignment: "center",
        width,
      });
    }
    draw();
    const watch = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(draw);
    });
    watch.observe(ref.current.parentElement);
    return () => {
      watch.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [ready, dark]);
  return clientId ? (
    <>
      <div className="auth-divider">or</div>
      <div className="google-signin">
        <div ref={ref} />
      </div>
      {error && <p role="alert">{error}</p>}
    </>
  ) : (
    <p className="muted">
      Continue with Google is unavailable until the store connects Google
      sign-in.
    </p>
  );
}
