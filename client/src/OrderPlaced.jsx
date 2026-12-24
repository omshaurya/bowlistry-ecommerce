import React from "react";
import { money } from "./api";
// Fixed values, so the confetti looks the same on every render.
const confetti = Array.from({ length: 36 }, (_, i) => {
  const r = (n) => ((Math.sin(i * 12.9898 + n * 78.233) * 43758.5453) % 1 + 1) % 1;
  return {
    "--x": Math.round((r(1) - 0.5) * 520) + "px",
    "--up": -Math.round(70 + r(2) * 110) + "px",
    "--turn": Math.round(r(3) * 900 - 450) + "deg",
    "--wait": (0.95 + r(4) * 0.15).toFixed(2) + "s",
    background: ["#ffbb45", "#bda0ff", "#ff7a8a", "#6fe0b0", "#fffaf1"][i % 5],
  };
});
// Parcel drops in, gets its tick, confetti. Without motion it is simply the finished picture.
export function OrderPlaced({ order }) {
  return (
    <div className="placed">
      <div className="placed-stage" aria-hidden="true">
        <div className="placed-confetti">
          {confetti.map((style, i) => (
            <i key={i} style={style} />
          ))}
        </div>
        <svg viewBox="0 0 400 200" width="400" height="200">
          <circle cx="200" cy="108" r="88" fill="#442e6b" />
          <path d="M60 170H340" stroke="#ffbb45" strokeWidth="3" strokeLinecap="round" />
          <g className="placed-box">
            <rect x="142" y="78" width="116" height="92" rx="7" fill="#d9a066" />
            <rect x="137" y="72" width="126" height="24" rx="6" fill="#c28a50" />
            <rect x="189" y="72" width="22" height="46" fill="#fff1d6" />
            <rect x="154" y="144" width="34" height="14" rx="3" fill="#38245b" />
          </g>
          <g className="placed-badge">
            <circle cx="258" cy="78" r="31" fill="#38245b" />
            <circle cx="258" cy="78" r="26" fill="#2fb679" />
            <path
              className="placed-tick"
              d="M247 79l8 8 15-17"
              pathLength="1"
              fill="none"
              stroke="#fff"
              strokeWidth="6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        </svg>
      </div>
      <h1>Order placed successfully!</h1>
      <p>
        {order.method === "cod"
          ? `Keep ${money(order.total)} ready for the courier. We trust you. No pressure.`
          : "Payment received. Your parcel is next in line."}
      </p>
      <p className="muted">We are emailing you the order details.</p>
    </div>
  );
}
