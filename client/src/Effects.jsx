import React, { useEffect, useState, useRef } from "react";
import { MousePointer2, Snowflake, WandSparkles } from "lucide-react";
import { useReducedMotion } from "framer-motion";
import gsap from "gsap";
import Lenis from "lenis";
import "lenis/dist/lenis.css";
import { useShop } from "./store";
// Santa sleigh cursor (the default) or the normal pointer. Only shown where there is a mouse.
// The setting was called "cursor" before; the new name starts every visitor with Santa once.
export function CursorToggle() {
  const [santa, set] = useState(localStorage.pointer !== "normal");
  return (
    <button
      className="cursor-toggle"
      aria-label="Santa cursor"
      aria-pressed={santa}
      title={santa ? "Switch to the normal cursor" : "Switch to the Santa cursor"}
      onClick={() => {
        localStorage.pointer = santa ? "normal" : "santa";
        set(!santa);
        window.dispatchEvent(new Event("cursor"));
      }}
    >
      {santa ? <WandSparkles /> : <MousePointer2 />}
    </button>
  );
}
export function FestiveToggle() {
  const [on, set] = useState(localStorage.festive !== "off");
  return (
    <button
      className="festive"
      aria-label="Festive snow"
      aria-pressed={on}
      onClick={() => {
        localStorage.festive = on ? "off" : "on";
        set(!on);
        window.dispatchEvent(new Event("festive"));
      }}
    >
      <Snowflake />
    </button>
  );
}
export function SantaSleigh(props) {
  return (
      <svg
        viewBox="0 0 72 48"
        {...props}
        fill="#bb6631"
        stroke="#572c28"
        strokeWidth="1.4"
        strokeLinecap="round"
      >
        <path
          d="M4 41h24q6 0 7-5M10 36v5m15-5v5M29 29Q39 34 51 22"
          fill="none"
          stroke="#b98323"
          strokeWidth="2"
        />
        <circle cx="8" cy="24" r="7" fill="#297861" />
        <path
          fill="#d82c3c"
          d="M10 30q0-17 13-10l7 10M2 26q14 6 30-1l-4 12H9z"
        />
        <circle cx="19" cy="15" r="8" fill="#ffcb95" />
        <path d="M10 14q0 16 12 11l6-8-7 1-5-2z" fill="white" />
        <circle cx="22" cy="14" r="1" />
        <path d="M5 11Q13-6 26 10l-15 2z" fill="#dc2034" />
        <path d="M11 12l15-2" stroke="white" strokeWidth="4" />
        <circle cx="5" cy="11" r="3" fill="white" />
        <path
          d="M42 26l-7 9m10-8-2 10m10-12 7 7m-9-7 3 10M40 23l-5-4M56 12l-5-8m3 5-6-1m12 5 3-10m-2 6 6-3"
          fill="none"
          strokeWidth="2.6"
        />
        <ellipse cx="47" cy="24" rx="10" ry="6" />
        <path d="M49 23l5-11 6 3-5 12" />
        <ellipse cx="60" cy="15" rx="8" ry="6" />
        <circle cx="61" cy="13" r="1" />
        <circle className="nose" cx="68" cy="16" r="3" fill="#f22" />
      </svg>
  );
}
function Sleigh() {
  const ref = useRef();
  useEffect(() => {
    const el = ref.current,
      root = document.documentElement,
      svg = el.firstChild;
    const to = (key) =>
      gsap.quickTo(el, key, { duration: 0.23, ease: "back.out(1.12)" });
    const x = to("x"),
      y = to("y"),
      tilt = to("rotation");
    let last = 0,
      flip = 1;
    function spark(e, burst) {
      const star = document.createElement("i");
      star.className = "glint";
      star.textContent = "✦";
      document.body.append(star);
      gsap.fromTo(
        star,
        { x: e.clientX, y: e.clientY },
        {
          x: e.clientX + Math.random() * 48 - 24,
          y: e.clientY + (burst ? Math.random() * 70 - 35 : 24),
          opacity: 0,
          scale: 0,
          duration: 0.52,
          onComplete: () => star.remove(),
        },
      );
    }
    function move(e) {
      const visible = !e.target.closest(
        "input,textarea,[contenteditable],dialog",
      );
      root.classList.toggle("magic", visible);
      el.hidden = !visible;
      if (!visible) return;
      const hover = !!e.target.closest("a,button,summary,select");
      el.classList.toggle("glow", hover);
      if (Math.abs(e.movementX) > 1) flip = Math.sign(e.movementX);
      svg.style.transform =
        "scaleX(" + flip + ") scale(" + (hover ? 1.17 : 1) + ")";
      x(e.clientX - 32);
      y(e.clientY - 22);
      tilt(Math.max(-18, Math.min(18, e.movementY * flip)));
      if (e.timeStamp - last > 60) {
        spark(e);
        last = e.timeStamp;
      }
      const b = e.target.closest(".hero .btn");
      if (b) {
        const r = b.getBoundingClientRect();
        gsap.to(b, {
          x: (e.clientX - r.x - r.width / 2) * 0.08,
          y: (e.clientY - r.y - r.height / 2) * 0.14,
          overwrite: true,
          duration: 0.2,
        });
        b.onmouseleave = () => gsap.to(b, { x: 0, y: 0 });
      }
    }
    function jump(e) {
      if (el.hidden) return;
      gsap.fromTo(
        svg,
        { y: 0 },
        { y: -12, duration: 0.14, repeat: 1, yoyo: true, overwrite: true },
      );
      for (let i = 0; i < 9; i++) spark(e, true);
    }
    function hide() {
      el.hidden = true;
      root.classList.remove("magic");
    }
    document.addEventListener("mousemove", move);
    document.addEventListener("mousedown", jump);
    document.addEventListener("mouseleave", hide);
    return () => {
      hide();
      document.removeEventListener("mousemove", move);
      document.removeEventListener("mousedown", jump);
      document.removeEventListener("mouseleave", hide);
      gsap.killTweensOf([svg, el]);
    };
  }, []);
  return (
    <div aria-hidden="true" className="winter">
      <div hidden className="sleigh" ref={ref}>
        <div>
          <SantaSleigh width="64" />
        </div>
      </div>
    </div>
  );
}
// Canvas snowfall covering the whole viewport on every device. Sized from the canvas's own
// box, so it follows resizes, rotation and devicePixelRatio changes (zoom, moving screens).
function Snow() {
  const ref = useRef();
  useEffect(() => {
    const canvas = ref.current,
      ctx = canvas.getContext("2d"),
      root = document.documentElement;
    const rand = (a, b) => a + Math.random() * (b - a);
    function sprite(color) {
      const c = document.createElement("canvas");
      c.width = c.height = 48;
      const g = c.getContext("2d");
      g.translate(24, 24);
      g.strokeStyle = color;
      g.lineWidth = 3.2;
      g.lineCap = "round";
      for (let i = 0; i < 6; i++) {
        g.rotate(Math.PI / 3);
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(0, -20);
        g.moveTo(0, -11);
        g.lineTo(-6, -16);
        g.moveTo(0, -11);
        g.lineTo(6, -16);
        g.stroke();
      }
      return c;
    }
    const looks = {
      light: { color: "#a586c3", sprite: sprite("#a586c3") },
      dark: { color: "#e6dcff", sprite: sprite("#e6dcff") },
    };
    let w = 0,
      h = 0,
      dpr = 1,
      raf = 0,
      last = 0,
      density;
    const flakes = [];
    // Golden-ratio steps spread new flakes evenly across the width without visible
    // patterns, so they never bunch into columns the way purely random positions can.
    let spread = Math.random();
    const nextX = () => ((spread = (spread + 0.618034) % 1) * (w + 60)) - 30;
    // Small flakes are common, large ones rare; larger ones fall faster.
    function spawn(f, atTop) {
      f.r = 1 + Math.random() ** 2 * 3.4;
      f.x = nextX();
      f.y = atTop ? -f.r * 4 : rand(-h * 0.1, h);
      f.vy = 24 + f.r * 11 + rand(0, 14);
      f.amp = rand(5, 20);
      f.freq = rand(0.4, 1.1);
      f.phase = rand(0, Math.PI * 2);
      f.rot = rand(0, Math.PI * 2);
      f.spin = rand(-0.6, 0.6);
      f.alpha = rand(0.35, 0.75);
      return f;
    }
    function resize() {
      const box = canvas.getBoundingClientRect();
      const nw = Math.max(1, Math.round(box.width)),
        nh = Math.max(1, Math.round(box.height)),
        nd = Math.min(window.devicePixelRatio || 1, 2);
      if (nw === w && nh === h && nd === dpr) return;
      // Keep flakes where they were, in proportion, so rotation doesn't bunch them up.
      if (w && h)
        for (const f of flakes) {
          f.x *= nw / w;
          f.y *= nh / h;
        }
      w = nw;
      h = nh;
      dpr = nd;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // About one flake per 11,000 px²: ~24 on a phone, ~90 on a laptop.
      const want = Math.max(24, Math.min(120, Math.round((w * h) / 11000)));
      while (flakes.length < want) flakes.push(spawn({}, false));
      flakes.length = want;
      density?.removeEventListener("change", resize);
      density = matchMedia("(resolution: " + window.devicePixelRatio + "dppx)");
      density.addEventListener("change", resize);
    }
    function frame(now) {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - (last || now)) / 1000);
      last = now;
      const look = root.classList.contains("dark") ? looks.dark : looks.light;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = look.color;
      for (const f of flakes) {
        f.y += f.vy * dt;
        f.x += 6 * dt;
        f.phase += f.freq * dt;
        f.rot += f.spin * dt;
        if (f.y - f.r * 4 > h) spawn(f, true);
        if (f.x > w + 30) f.x -= w + 60;
        const x = f.x + Math.sin(f.phase) * f.amp;
        ctx.globalAlpha = f.alpha;
        if (f.r < 2.3) {
          ctx.beginPath();
          ctx.arc(x, f.y, f.r, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const s = f.r * 3.2;
          ctx.save();
          ctx.translate(x, f.y);
          ctx.rotate(f.rot);
          ctx.drawImage(look.sprite, -s / 2, -s / 2, s, s);
          ctx.restore();
        }
      }
      ctx.globalAlpha = 1;
    }
    function start() {
      cancelAnimationFrame(raf);
      last = 0;
      if (!document.hidden) raf = requestAnimationFrame(frame);
    }
    const settle = () => requestAnimationFrame(resize);
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    window.addEventListener("resize", resize);
    window.addEventListener("orientationchange", settle);
    document.addEventListener("visibilitychange", start);
    resize();
    start();
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      density?.removeEventListener("change", resize);
      window.removeEventListener("resize", resize);
      window.removeEventListener("orientationchange", settle);
      document.removeEventListener("visibilitychange", start);
    };
  }, []);
  return <canvas ref={ref} className="snow-layer" aria-hidden="true" />;
}
export function Effects() {
  const reduced = useReducedMotion(),
    [show, set] = useState(false),
    [snow, setSnow] = useState(false),
    [toast, say] = useState("");
  const wish = useShop((s) => s.wishlist),
    prev = useRef(wish),
    cursorToast = useRef();
  useEffect(() => {
    if (prev.current !== wish) {
      say(
        wish.length > prev.current.length
          ? "Saved to wishlist"
          : "Removed from wishlist",
      );
      prev.current = wish;
      const t = setTimeout(() => say(""), 1800);
      return () => clearTimeout(t);
    }
  }, [wish]);
  useEffect(() => {
    const mq = matchMedia("(pointer:fine) and (hover:hover)");
    // The snowflake controls the snow and the cursor button controls the sleigh, separately.
    function sync() {
      setSnow(localStorage.festive !== "off" && !reduced);
      set(localStorage.pointer !== "normal" && !reduced && mq.matches);
    }
    function cursorChanged() {
      sync();
      say(
        localStorage.pointer === "normal"
          ? "Normal cursor on"
          : "Santa cursor on",
      );
      clearTimeout(cursorToast.current);
      cursorToast.current = setTimeout(() => say(""), 1800);
    }
    function scroll() {
      document.documentElement.classList.toggle("compact", scrollY > 60);
    }
    sync();
    mq.addEventListener("change", sync);
    window.addEventListener("festive", sync);
    window.addEventListener("cursor", cursorChanged);
    window.addEventListener("scroll", scroll);
    const lenis =
      !reduced && mq.matches
        ? new Lenis({ autoRaf: true, duration: 0.75, allowNestedScroll: true })
        : null;
    return () => {
      mq.removeEventListener("change", sync);
      window.removeEventListener("festive", sync);
      window.removeEventListener("cursor", cursorChanged);
      window.removeEventListener("scroll", scroll);
      clearTimeout(cursorToast.current);
      lenis?.destroy();
    };
  }, [reduced]);
  return (
    <>
      {snow && <Snow />}
      {show && <Sleigh />}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </>
  );
}
