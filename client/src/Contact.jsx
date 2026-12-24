import React, { useEffect, useRef, useState } from "react";
import { api } from "./api";
import { SantaSleigh } from "./Effects";
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
// Fixed values, so the stars look the same on every render.
const stars = [
  [34, 30], [70, 74], [112, 24], [150, 52], [262, 22],
  [300, 60], [338, 32], [372, 82], [22, 118], [384, 128],
];
const trail = Array.from({ length: 12 }, (_, i) => i);
// Sending: the letter slips into the envelope, the flap closes and gets a wax seal.
// Sent: Santa flies in, picks it up and leaves a glitter trail, then the tick appears.
// "Sent" starts only after the mail server has accepted the message.
export function Contact() {
  const [stage, setStage] = useState("form"),
    [error, setError] = useState("");
  const title = useRef(null),
    form = useRef(null);
  useEffect(() => {
    if (stage === "sent") title.current?.focus({ preventScroll: true });
  }, [stage]);
  async function submit(e) {
    e.preventDefault();
    if (stage !== "form") return;
    const body = Object.fromEntries(new FormData(form.current));
    setError("");
    setStage("sending");
    try {
      // Long enough for the letter to be sealed.
      await Promise.all([
        api("/contact", { method: "POST", body }),
        wait(1900),
      ]);
      form.current.reset();
      setStage("sent");
    } catch (e) {
      // The form was only hidden, so the message is still there.
      setError(e.message);
      setStage("form");
    }
  }
  return (
    <>
      <form
        className="panel"
        ref={form}
        onSubmit={submit}
        hidden={stage !== "form"}
      >
        <label>
          Email
          <input
            type="email"
            name="email"
            autoComplete="email"
            maxLength={254}
            required
          />
        </label>
        <label>
          Message
          <textarea name="message" minLength={5} maxLength={2000} required />
        </label>
        {error && (
          <p className="alert" role="alert">
            {error}
          </p>
        )}
        <button className="btn">Send message</button>
      </form>
      {stage !== "form" && (
        <div className={"panel mail-box " + stage}>
          <div className="sent-stage" aria-hidden="true">
            <svg viewBox="0 0 400 220" width="480" height="264">
              <g className="mail-stars" fill="#ffe6a8">
                {stars.map(([x, y], i) => (
                  <circle
                    key={i}
                    cx={x}
                    cy={y}
                    r={i % 3 ? 1.6 : 2.4}
                    style={{ animationDelay: i * 0.17 + "s" }}
                  />
                ))}
              </g>
              <circle cx="200" cy="112" r="84" fill="#442e6b" />
              <path d="M-500 204q120-26 250-8t250 10q60-22 130-10t140-4 130 6 250-6 250 6v40H-500z" fill="#f4ecff" />
              <g className="mail-trail" fill="#ffd36b">
                {trail.map((i) => (
                  <path
                    key={i}
                    d="M0-6 1.6-1.6 6 0 1.6 1.6 0 6-1.6 1.6-6 0-1.6-1.6z"
                    style={{
                      "--x": 176 + i * 19 + "px",
                      "--y": 104 - i * i * 0.75 + (i % 2 ? 9 : -5) + "px",
                      animationDelay: 0.95 + i * 0.05 + "s",
                    }}
                  />
                ))}
              </g>
              <g className="mail-envelope">
                <rect x="140" y="84" width="120" height="84" rx="8" fill="#e09a1f" />
                <path className="mail-flap-open" d="M144 88l56-46 56 46z" fill="#ffbb45" />
                <g className="mail-letter">
                  <rect x="152" y="92" width="96" height="70" rx="5" fill="#fffaf1" />
                  <path
                    d="M164 106h72M164 119h72M164 132h46"
                    stroke="#bda0ff"
                    strokeWidth="5"
                    strokeLinecap="round"
                  />
                </g>
                <path
                  d="M140 94l60 44 60-44v66a8 8 0 0 1-8 8H148a8 8 0 0 1-8-8z"
                  fill="#ffd488"
                />
                <path className="mail-flap" d="M140 90l60 48 60-48q-2-6-8-6H148q-6 0-8 6z" fill="#ffbb45" />
                <g className="mail-seal">
                  <circle cx="200" cy="134" r="13" fill="#d82c3c" />
                  <path
                    d="M200 141s-7-4-7-9q0-4 3.500-4 2.500 0 3.500 2.500 1-2.500 3.500-2.500 3.500 0 3.500 4 0 5-7 9z"
                    fill="#fff"
                  />
                </g>
              </g>
              <g className="mail-santa">
                <SantaSleigh x="112" y="34" width="150" height="100" />
              </g>
              <g className="sent-tick">
                <circle cx="200" cy="112" r="48" fill="#2fb679" />
                <path
                  d="M178 113l15 15 29-32"
                  pathLength="1"
                  fill="none"
                  stroke="#fff"
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </g>
            </svg>
          </div>
          <div role="status">
            <h2 ref={title} tabIndex={-1}>
              {stage === "sent" ? "Message sent successfully!" : "Sealing your letter…"}
            </h2>
            {stage === "sent" && (
              <p>Santa’s express delivered it to our inbox. We will reply to your email address.</p>
            )}
          </div>
          {stage === "sent" && (
            <button
              type="button"
              className="btn secondary"
              onClick={() => setStage("form")}
            >
              Send another message
            </button>
          )}
        </div>
      )}
    </>
  );
}
