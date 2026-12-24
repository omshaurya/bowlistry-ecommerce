import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import request from "supertest";
import { randomBytes, randomUUID } from "node:crypto";
import { hash } from "../src/core.js";
import { postal } from "../src/postal.js";
const real = process.env.TEST_DATABASE_URI?.startsWith(
  "mongodb://127.0.0.1:27027/",
);
test(
  "PhonePe and cash on delivery: server pricing, confirmation, duplicate and forged webhooks, failure, cancellation and late payment",
  {
    skip: !real,
  },
  async (t) => {
    const env = process.env;
    const uri = new URL(env.TEST_DATABASE_URI);
    uri.pathname = "/bowlistry_payment_" + randomBytes(8).toString("hex");
    Object.assign(env, {
      MONGO_URI: uri.href,
      NODE_ENV: "test",
      PHONEPE_MODE: "test",
      PHONEPE_CLIENT_ID: "client",
      PHONEPE_CLIENT_SECRET: "secret",
      PHONEPE_WEBHOOK_USERNAME: "bowlistry",
      PHONEPE_WEBHOOK_PASSWORD: "hook",
    });
    // Stand-in for PhonePe: no request leaves this machine.
    const base = "https://api-preprod.phonepe.com/apis/pg-sandbox";
    const states = {},
      created = [];
    let logins = 0,
      down = false;
    t.mock.method(globalThis, "fetch", async (url, init) => {
      url = String(url);
      assert.ok(url.startsWith(base), url);
      if (down) return Response.json({ code: "DOWN" }, { status: 500 });
      if (url === base + "/v1/oauth/token") {
        logins++;
        assert.equal(init.body.get("grant_type"), "client_credentials");
        return Response.json({
          access_token: "tok",
          expires_at: Math.floor(Date.now() / 1000) + 3600,
        });
      }
      assert.equal(init.headers.Authorization, "O-Bearer tok");
      if (url === base + "/checkout/v2/pay") {
        const b = JSON.parse(init.body);
        created.push(b);
        states[b.merchantOrderId] = { state: "PENDING", amount: b.amount };
        return Response.json({
          orderId: "OMO" + created.length,
          state: "PENDING",
          redirectUrl: "https://mercury-uat.phonepe.com/transact?token=x",
        });
      }
      const s = states[url.match(/order\/(\w+)\/status$/)[1]];
      return Response.json({
        orderId: "OMO",
        ...s,
        paymentDetails: [{ transactionId: "T1", state: s.state }],
      });
    });
    await postal("400001", async () => ({
      ok: true,
      json: async () => [
        {
          Status: "Success",
          PostOffice: [
            {
              Name: "Bazargate",
              District: "Mumbai",
              State: "Maharashtra",
              Pincode: "400001",
            },
          ],
        },
      ],
    }));
    const { orders, webhook, expireReservations } = await import("../src/orders.js");
    const { mongoose, Product, User, Category, Order } =
      await import("../src/models.js");
    const { issue } = await import("../src/security.js");
    await mongoose.connect(uri.href);
    try {
      await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
      await Category.create({ name: "Test", slug: "test", active: true });
      const p = await Product.create({
        slug: "test-item",
        category: "Test",
        name: "Sample",
        price: 150000,
        active: true,
        stock: 5,
      });
      const user = await User.create({
        email: "test@example.test",
        verified: true,
        cart: [{ product: p.id, quantity: 1 }],
      });
      const { accessToken } = await issue(user, { cookie() {} });
      const app = express();
      app.post("/webhook", express.raw({ type: "application/json" }), webhook);
      app.use(express.json(), orders);
      app.use((err, req, res, next) =>
        res.status(err.status || 500).json({ error: err.message }),
      );
      const post = (url, body) =>
        request(app)
          .post(url)
          .set("authorization", "Bearer " + accessToken)
          .send(body);
      const create = () => ({
        lines: [{ product: p.id, quantity: 1 }],
        method: "online",
        idempotencyKey: randomUUID(),
        address: {
          name: "Shopper",
          phone: "9000000000",
          line1: "Test Road",
          city: "Mumbai",
          state: "Maharashtra",
          pin: "400001",
        },
      });
      const auth = hash("bowlistry:hook");
      const hook = (oid, authorization = auth, state = "COMPLETED") =>
        request(app)
          .post("/webhook")
          .set("content-type", "application/json")
          .set("authorization", authorization)
          .send(
            JSON.stringify({
              event: "checkout.order." + state.toLowerCase(),
              payload: { merchantOrderId: oid, state, amount: 1 },
            }),
          );
      const get = (oid) => Order.findById(oid);
      const stock = async () => {
        const x = await Product.findById(p.id);
        return [x.stock, x.held];
      };
      const start = async () =>
        (await post("/create", create()).expect(200)).body;

      // Created with the server's price, once per checkout attempt.
      await post("/create", { ...create(), total: 1 }).expect(400);
      await post("/create", { ...create(), expected: 1 }).expect(409);
      const data = { ...create(), expected: 150000 };
      const order = (await post("/create", data).expect(200)).body;
      assert.match(order.redirect, /^https:\/\/mercury-uat/);
      assert.equal((await post("/create", data).expect(200)).body.id, order.id);
      assert.equal(created.length, 1);
      assert.equal(created[0].amount, 150000);
      assert.match(
        created[0].paymentFlow.merchantUrls.redirectUrl,
        new RegExp("/order/" + order.id + "/success$"),
      );
      assert.deepEqual(await stock(), [5, 1]);

      // Neither the browser nor a webhook can claim an unpaid order is paid.
      const confirm = (oid) => post("/" + oid + "/confirm", {}).expect(200);
      assert.equal((await confirm(order.id)).body.status, "pending");
      await hook(order.id).expect(200);
      assert.equal((await get(order.id)).paymentStatus, "pending");
      states[order.id].state = "COMPLETED";
      await hook(order.id, "0".repeat(64)).expect(401);
      assert.equal((await get(order.id)).paymentStatus, "pending");

      // Paid: browser and repeated webhooks together deduct stock once.
      await Promise.all([hook(order.id), hook(order.id), confirm(order.id)]);
      await hook(order.id).expect(200);
      const paid = await get(order.id);
      assert.equal(paid.paymentStatus, "paid");
      assert.equal(paid.status, "confirmed");
      assert.equal(paid.phonepePaymentId, "T1");
      assert.deepEqual(await stock(), [4, 0]);
      assert.equal((await User.findById(user.id)).cart.length, 0);

      // A different amount is never accepted.
      const wrong = await start();
      states[wrong.id] = { state: "COMPLETED", amount: 100 };
      assert.equal((await confirm(wrong.id)).body.status, "pending");
      states[wrong.id] = { state: "FAILED", amount: 150000 };
      assert.equal((await confirm(wrong.id)).body.status, "failed");
      assert.deepEqual(await stock(), [4, 0]);

      // Cancel asks PhonePe first. Paying after a cancel goes to review.
      const gone = await start();
      await post("/" + gone.id + "/cancel", {}).expect(200);
      assert.equal((await get(gone.id)).paymentStatus, "failed");
      states[gone.id].state = "COMPLETED";
      await hook(gone.id).expect(200);
      assert.equal((await get(gone.id)).status, "payment_review");
      const quick = await start();
      states[quick.id].state = "COMPLETED";
      await post("/" + quick.id + "/cancel", {}).expect(409);
      assert.equal((await get(quick.id)).paymentStatus, "paid");
      assert.deepEqual(await stock(), [3, 0]);

      // Browser closed and no webhook: the background job settles it, even after an outage.
      const lost = await start();
      const old = () =>
        Order.updateOne({ _id: lost.id }, { reservationExpires: new Date(0) });
      states[lost.id].state = "COMPLETED";
      down = true;
      await old();
      await expireReservations();
      assert.equal((await get(lost.id)).paymentStatus, "pending");
      // PhonePe down at checkout: clear error, stock released.
      await post("/create", create()).expect(502);
      assert.deepEqual(await stock(), [3, 1]);
      down = false;
      await old();
      await expireReservations();
      assert.equal((await get(lost.id)).paymentStatus, "paid");
      assert.deepEqual(await stock(), [2, 0]);
      assert.equal(logins, 1, "token is reused");

      // Cash on delivery: no PhonePe call, trust fee waived, stock taken once.
      const before = created.length;
      const cod = () => ({ ...create(), method: "cod" });
      const firstCod = { ...cod(), expected: 150000 };
      const c1 = (await post("/create", firstCod).expect(200)).body;
      assert.equal(c1.status, "cod_pending");
      assert.equal((await post("/create", firstCod).expect(200)).body.id, c1.id);
      assert.deepEqual(await stock(), [1, 0]);
      await post("/create", cod()).expect(200);
      await post("/create", cod()).expect(409); // two open orders at most
      assert.equal(created.length, before);
      await Order.updateMany({ method: "cod" }, { status: "delivered" });
      await Product.updateOne({ _id: p.id }, { stock: 5, price: 400000 });
      await post("/create", cod()).expect(400); // above the limit
      await User.updateOne({ _id: user.id }, { verified: false });
      await post("/create", cod()).expect(403);
    } finally {
      if (mongoose.connection.name === uri.pathname.slice(1))
        await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
    }
  },
);
