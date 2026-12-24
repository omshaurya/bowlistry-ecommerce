import React, { useEffect, useRef, useState } from "react";
import { api } from "./api";
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
// The letter goes into the envelope while sending, then the envelope flies off and a tick
// appears. "Sent" is only shown after the mail server has accepted the message.
export function Contact() {
  const [stage, setStage] = useState("form"),
    [error, setError] = useState("");
  const title = useRef(null),
    form = useRef(null);
  useEffect(() => {
    if (stage === "sent") title.current?.focus();
  }, [stage]);
  async function submit(e) {
    e.preventDefault();
    if (stage !== "form") return;
    const body = Object.fromEntries(new FormData(form.current));
    setError("");
    setStage("sending");
    try {
      // Long enough for the letter to be seen going in.
      await Promise.all([
        api("/contact", { method: "POST", body }),
        wait(1100),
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
            <svg viewBox="0 0 400 200" width="400" height="200">
              <circle cx="200" cy="104" r="84" fill="#442e6b" />
              <g className="sent-mail">
                <path
                  className="sent-trail"
                  d="M96 118h34M84 136h40M100 154h26"
                  stroke="#bda0ff"
                  strokeWidth="4"
                  strokeLinecap="round"
                />
                <rect x="140" y="78" width="120" height="84" rx="8" fill="#ffbb45" />
                <g className="sent-letter">
                  <rect x="152" y="58" width="96" height="80" rx="5" fill="#fffaf1" />
                  <path
                    d="M164 76h72M164 90h72M164 104h46"
                    stroke="#bda0ff"
                    strokeWidth="5"
                    strokeLinecap="round"
                  />
                </g>
                <path
                  d="M140 90l60 42 60-42v64a8 8 0 0 1-8 8H148a8 8 0 0 1-8-8z"
                  fill="#ffd488"
                />
                <path
                  d="M144 160l44-36M256 160l-44-36"
                  stroke="#e09a1f"
                  strokeWidth="3"
                  strokeLinecap="round"
                />
              </g>
              <g className="sent-tick">
                <circle cx="200" cy="104" r="46" fill="#2fb679" />
                <path
                  d="M179 105l15 15 28-31"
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
              {stage === "sent" ? "Message sent successfully!" : "Sending…"}
            </h2>
            {stage === "sent" && (
              <p>It is in our inbox. We will reply to your email address.</p>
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
