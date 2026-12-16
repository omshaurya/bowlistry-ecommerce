import { validatePin } from "./postal.js";
import express from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { createRemoteJWKSet, jwtVerify, SignJWT, importPKCS8 } from "jose";
import rateLimit from "express-rate-limit";
import { env, prod } from "./config.js";
import { User, Token, Refresh, OAuth, Product, mongoose } from "./models.js";
import {
  issue,
  rotate,
  requireUser,
  csrfToken,
  cookieOpts,
  passwordOK,
  userView,
} from "./security.js";
import { random, hash, assert, equal, wrap } from "./core.js";
import { parse, email, password, str, address, id } from "./validate.js";
import { enqueue } from "./mail.js";
export const auth = express.Router();
const limit = rateLimit({
  windowMs: 15 * 60000,
  limit: 15,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Try again later" },
});
const tokenSchema = z.object({ token: z.string().min(40).max(100) }).strict();
async function sendToken(u, purpose) {
  const raw = random();
  await Token.deleteMany({ user: u._id, purpose });
  await Token.create({
    user: u._id,
    purpose,
    hash: hash(raw),
    expires: new Date(Date.now() + (purpose === "verify" ? 86400000 : 1800000)),
  });
  await enqueue(purpose + ":" + hash(raw), u.email, purpose, {
    link:
      env.APP_ORIGIN +
      "/" +
      (purpose === "verify" ? "verify" : "reset") +
      "?token=" +
      encodeURIComponent(raw),
  });
}
auth.get("/csrf", csrfToken);
auth.post(
  "/register",
  limit,
  wrap(async (req, res) => {
    const d = parse(
      z.object({ email, password, name: str(80) }).strict(),
      req.body,
    );
    const hashed = await bcrypt.hash(d.password, 12);
    try {
      const u = await User.create({
        email: d.email,
        name: d.name,
        password: hashed,
      });
      await sendToken(u, "verify");
    } catch (err) {
      if (err.code !== 11000) throw err;
    }
    res
      .status(202)
      .json({ message: "If registration is available, check your email." });
  }),
);
auth.post(
  "/login",
  limit,
  wrap(async (req, res) => {
    const d = parse(
      z
        .object({
          email,
          password: z.string().max(72),
        })
        .strict(),
      req.body,
    );
    const u = await User.findOne({ email: d.email }).select(
      "+password +failed +lockedUntil",
    );
    const good = await passwordOK(d.password, u?.password);
    if (
      !u ||
      u.role === "admin" ||
      !good ||
      !u.password ||
      u.lockedUntil > new Date()
    ) {
      if (u && u.role !== "admin" && !(u.lockedUntil > new Date()))
        await User.updateOne(
          { _id: u._id },
          [
            { $set: { failed: { $add: [{ $ifNull: ["$failed", 0] }, 1] } } },
            {
              $set: {
                lockedUntil: {
                  $cond: [
                    { $gte: ["$failed", 5] },
                    new Date(Date.now() + 900000),
                    null,
                  ],
                },
              },
            },
          ],
          { updatePipeline: true },
        );
      assert(false, 401, "Invalid credentials or temporary lockout");
    }
    await User.updateOne(
      { _id: u._id },
      { $set: { failed: 0, lockedUntil: null } },
    );
    res.json(await issue(u, res));
  }),
);
auth.post(
  "/refresh",
  wrap(async (req, res) => res.json(await rotate(req.cookies.refresh, res))),
);
auth.post(
  "/logout",
  wrap(async (req, res) => {
    const raw = req.cookies.refresh;
    if (raw) {
      const t = await Refresh.findOne({ hash: hash(raw) });
      if (t)
        await Refresh.updateMany(
          { family: t.family },
          { $set: { revoked: true } },
        );
    }
    res.clearCookie("refresh", cookieOpts);
    res.json({ ok: true });
  }),
);
auth.post(
  "/verify",
  limit,
  wrap(async (req, res) => {
    const d = parse(tokenSchema, req.body);
    await mongoose.connection.transaction(async (session) => {
      const t = await Token.findOneAndDelete(
        {
          hash: hash(d.token),
          purpose: "verify",
          expires: { $gt: new Date() },
        },
        { session },
      );
      assert(t, 400, "Invalid or expired link");
      const u = await User.findByIdAndUpdate(
        t.user,
        { $set: { verified: true } },
        { session, new: true },
      );
      if (u) await enqueue("welcome:" + u._id, u.email, "welcome", {}, session);
    });
    res.json({ ok: true });
  }),
);
auth.post(
  "/resend",
  limit,
  wrap(async (req, res) => {
    const { email: e } = parse(z.object({ email }).strict(), req.body);
    const u = await User.findOne({ email: e, verified: false });
    if (u) await sendToken(u, "verify");
    res.json({ message: "If eligible, check your email." });
  }),
);
auth.post(
  "/forgot",
  limit,
  wrap(async (req, res) => {
    const { email: e } = parse(z.object({ email }).strict(), req.body);
    const u = await User.findOne({ email: e }).select("+password");
    if (u?.password) await sendToken(u, "reset");
    res.json({ message: "If eligible, check your email." });
  }),
);
auth.post(
  "/reset",
  limit,
  wrap(async (req, res) => {
    const d = parse(tokenSchema.extend({ password }), req.body);
    const hashed = await bcrypt.hash(d.password, 12);
    await mongoose.connection.transaction(async (session) => {
      const t = await Token.findOneAndDelete(
        { hash: hash(d.token), purpose: "reset", expires: { $gt: new Date() } },
        { session },
      );
      assert(t, 400, "Invalid or expired link");
      await User.updateOne(
        { _id: t.user },
        { $set: { password: hashed, failed: 0, lockedUntil: null } },
        { session },
      );
      await Refresh.updateMany(
        { user: t.user },
        { $set: { revoked: true } },
        { session },
      );
    });
    res.json({ ok: true });
  }),
);
auth.get("/me", requireUser, (req, res) => res.json(userView(req.user)));
auth.post(
  "/address",
  requireUser,
  wrap(async (req, res) => {
    const a = parse(address, req.body);
    await validatePin(a);
    assert(req.user.addresses.length < 10, 400, "Address limit reached");
    req.user.addresses.push(a);
    await req.user.save();
    res.json(userView(req.user));
  }),
);
auth.delete(
  "/address/:id",
  requireUser,
  wrap(async (req, res) => {
    const a = parse(id, req.params.id);
    await User.updateOne(
      { _id: req.user._id },
      { $pull: { addresses: { _id: a } } },
    );
    res.json({ ok: true });
  }),
);
auth.post(
  "/wishlist/:id",
  requireUser,
  wrap(async (req, res) => {
    const p = parse(id, req.params.id);
    const exists = req.user.wishlist.some((x) => String(x) === p);
    if (!exists) {
      assert(req.user.wishlist.length < 100, 400, "Wishlist limit reached");
      assert(await Product.exists({ _id: p }), 404, "Product not found");
    }
    await User.updateOne(
      { _id: req.user._id },
      exists ? { $pull: { wishlist: p } } : { $addToSet: { wishlist: p } },
    );
    res.json(userView(await User.findById(req.user._id)));
  }),
);
const googleKeys = createRemoteJWKSet(
    new URL("https://www.googleapis.com/oauth2/v3/certs"),
  ),
  appleKeys = createRemoteJWKSet(
    new URL("https://appleid.apple.com/auth/keys"),
  );
auth.get(
  "/oauth/:provider/start",
  limit,
  wrap(async (req, res) => {
    const p = parse(z.enum(["google", "apple"]), req.params.provider);
    const state = random(),
      browser = random(),
      verifier = random(),
      nonce = random();
    await OAuth.create({
      hash: hash(state),
      browserHash: hash(browser),
      provider: p,
      verifier,
      nonce,
      expires: new Date(Date.now() + 600000),
    });
    res.cookie("oauth_browser", browser, {
      httpOnly: true,
      secure: prod,
      sameSite: p === "apple" ? "none" : "lax",
      path: "/api/auth/oauth",
      maxAge: 600000,
    });
    const redirect = env.API_ORIGIN + "/api/auth/oauth/" + p + "/callback";
    const params = new URLSearchParams({
      client_id: p === "google" ? env.GOOGLE_CLIENT_ID : env.APPLE_CLIENT_ID,
      redirect_uri: redirect,
      response_type: "code",
      scope: p === "google" ? "openid email profile" : "name email",
      state,
      nonce,
    });
    if (p === "google") {
      params.set(
        "code_challenge",
        Buffer.from(hash(verifier), "hex").toString("base64url"),
      );
      params.set("code_challenge_method", "S256");
    } else {
      assert(
        prod || env.API_ORIGIN.startsWith("https://"),
        400,
        "Apple requires an HTTPS domain",
      );
      params.set("response_mode", "form_post");
    }
    res.redirect(
      (p === "google"
        ? "https://accounts.google.com/o/oauth2/v2/auth"
        : "https://appleid.apple.com/auth/authorize") +
        "?" +
        params,
    );
  }),
);
async function oauthCallback(req, res) {
  const p = parse(z.enum(["google", "apple"]), req.params.provider);
  const d = parse(
    z
      .object({
        state: z.string().min(40).max(100),
        code: z.string().min(1).max(3000),
      })
      .passthrough(),
    req.method === "POST" ? req.body : req.query,
  );
  assert(req.cookies.oauth_browser, 400, "OAuth session expired");
  const entry = await OAuth.findOneAndDelete({
    provider: p,
    hash: hash(d.state),
    browserHash: hash(req.cookies.oauth_browser),
    expires: { $gt: new Date() },
  });
  assert(entry, 400, "OAuth session expired");
  res.clearCookie("oauth_browser", {
    path: "/api/auth/oauth",
    secure: prod,
    sameSite: p === "apple" ? "none" : "lax",
  });
  const cid = p === "google" ? env.GOOGLE_CLIENT_ID : env.APPLE_CLIENT_ID;
  const secret =
    p === "google"
      ? env.GOOGLE_CLIENT_SECRET
      : await new SignJWT({})
          .setProtectedHeader({ alg: "ES256", kid: env.APPLE_KEY_ID })
          .setIssuer(env.APPLE_TEAM_ID)
          .setSubject(cid)
          .setAudience("https://appleid.apple.com")
          .setIssuedAt()
          .setExpirationTime("5m")
          .sign(
            await importPKCS8(
              env.APPLE_PRIVATE_KEY.replace(/\\n/g, "\n"),
              "ES256",
            ),
          );
  const body = new URLSearchParams({
    client_id: cid,
    client_secret: secret,
    code: d.code,
    grant_type: "authorization_code",
    redirect_uri: env.API_ORIGIN + "/api/auth/oauth/" + p + "/callback",
  });
  if (p === "google") body.set("code_verifier", entry.verifier);
  const response = await fetch(
    p === "google"
      ? "https://oauth2.googleapis.com/token"
      : "https://appleid.apple.com/auth/token",
    { method: "POST", body, signal: AbortSignal.timeout(10000) },
  );
  assert(response.ok, 401, "Sign-in failed");
  const json = await response.json();
  const claims = (
    await jwtVerify(json.id_token, p === "google" ? googleKeys : appleKeys, {
      issuer:
        p === "google"
          ? ["https://accounts.google.com", "accounts.google.com"]
          : "https://appleid.apple.com",
      audience: cid,
      algorithms: ["RS256"],
      requiredClaims: ["exp", "sub", "nonce"],
    })
  ).payload;
  assert(equal(claims.nonce, entry.nonce), 401, "Sign-in failed");
  const field = p === "google" ? "googleSub" : "appleSub";
  let u = await User.findOne({ [field]: claims.sub });
  if (!u) {
    assert(
      claims.email &&
        (claims.email_verified === true || claims.email_verified === "true"),
      401,
      "Verified provider email is required",
    );
    const e = parse(email, claims.email);
    assert(
      !(await User.exists({ email: e })),
      409,
      "An account already exists; sign in with your existing method",
    );
    u = await User.create({
      [field]: claims.sub,
      email: e,
      name:
        typeof claims.name === "string"
          ? claims.name.slice(0, 80)
          : "Bowlistry customer",
      verified: true,
    });
  }
  assert(u.role !== "admin", 403, "Use the separate admin sign-in");
  await issue(u, res);
  res.redirect(env.APP_ORIGIN + "/account?oauth=success");
}
auth.get("/oauth/:provider/callback", limit, wrap(oauthCallback));
auth.post("/oauth/:provider/callback", limit, wrap(oauthCallback));

auth.post(
  "/profile",
  requireUser,
  wrap(async (req, res) => {
    req.user.name = parse(str(80), req.body.name);
    await req.user.save();
    res.json(userView(req.user));
  }),
);

auth.get("/providers", (req, res) =>
  res.json({
    google: env.GOOGLE_CLIENT_ID.endsWith(".apps.googleusercontent.com")
      ? env.GOOGLE_CLIENT_ID
      : null,
    apple:
      env.API_ORIGIN.startsWith("https://") &&
      env.APPLE_PRIVATE_KEY.includes("PRIVATE KEY"),
  }),
);

auth.post(
  "/google",
  limit,
  wrap(async (req, res) => {
    assert(env.GOOGLE_CLIENT_ID, 503, "Google sign-in is not configured");
    const { credential } = parse(
      z.object({ credential: z.string().min(50).max(8192) }).strict(),
      req.body,
    );
    let claims;
    try {
      ({ payload: claims } = await jwtVerify(credential, googleKeys, {
        issuer: ["https://accounts.google.com", "accounts.google.com"],
        audience: env.GOOGLE_CLIENT_ID,
        algorithms: ["RS256"],
        requiredClaims: ["exp", "sub", "nonce", "email"],
      }));
    } catch {
      assert(false, 401, "Google sign-in expired. Try again.");
    }
    assert(
      equal(claims.nonce, req.cookies.csrf) && claims.email_verified === true,
      401,
      "Verified Google email required",
    );
    const e = parse(email, claims.email);
    let user = await User.findOne({ googleSub: claims.sub });
    if (!user) {
      const existing = await User.findOne({ email: e });
      if (existing) {
        assert(
          existing.role === "customer" &&
            existing.verified &&
            !existing.googleSub,
          409,
          "Verify your existing customer account before linking it.",
        );
        user = await User.findOneAndUpdate(
          {
            _id: existing._id,
            role: "customer",
            verified: true,
            googleSub: { $exists: false },
          },
          { $set: { googleSub: claims.sub } },
          { returnDocument: "after" },
        );
      } else
        user = await User.create({
          googleSub: claims.sub,
          email: e,
          name: String(claims.name || "Bowlistry customer").slice(0, 80),
          verified: true,
        });
    }
    assert(user?.role === "customer", 403, "Use the separate admin sign-in");
    res.json(await issue(user, res));
  }),
);

auth.post(
  "/admin-login",
  limit,
  wrap(async (req, res) => {
    const d = parse(
      z
        .object({
          username: str(64),
          password: z.string().min(1).max(72),
        })
        .strict(),
      req.body,
    );
    const u = await User.findOne({
      username: d.username,
      role: "admin",
    }).select("+password +failed +lockedUntil");
    const ok = await passwordOK(d.password, u?.password);
    const locked = u?.lockedUntil > new Date();
    if (!u || locked || !ok) {
      // Lock the admin account for 30 minutes after 5 consecutive failures (password or code).
      if (u && !locked)
        await User.updateOne(
          { _id: u._id },
          [
            { $set: { failed: { $add: [{ $ifNull: ["$failed", 0] }, 1] } } },
            {
              $set: {
                lockedUntil: {
                  $cond: [
                    { $gte: ["$failed", 5] },
                    new Date(Date.now() + 1800000),
                    null,
                  ],
                },
              },
            },
          ],
          { updatePipeline: true },
        );
      assert(false, 401, "Invalid admin credentials or temporary lockout");
    }
    await User.updateOne(
      { _id: u._id },
      { $set: { failed: 0, lockedUntil: null } },
    );
    res.json(await issue(u, res));
  }),
);
