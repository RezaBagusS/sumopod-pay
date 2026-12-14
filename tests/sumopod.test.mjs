import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import {
  createSumopodClient,
  SUMOPOD_BASE_URLS,
  SumopodError,
} from "../dist/esm/index.js";

test("resolves sandbox and production base URLs", () => {
  const sandboxClient = createSumopodClient({ env: "sandbox", apiKey: "k1" });
  assert.equal(sandboxClient.env, "sandbox");
  assert.equal(sandboxClient.baseUrl, SUMOPOD_BASE_URLS.sandbox);

  const prodClient = createSumopodClient({ env: "production", apiKey: "k2" });
  assert.equal(prodClient.env, "production");
  assert.equal(prodClient.baseUrl, SUMOPOD_BASE_URLS.production);
});

test("createPayment sends expected payload and normalizes response", async () => {
  let capturedUrl = "";
  let capturedHeaders = {};
  let capturedBody = {};

  const mockFetch = async (url, init) => {
    capturedUrl = String(url);
    capturedHeaders = init.headers;
    capturedBody = JSON.parse(init.body);
    return new Response(
      JSON.stringify({
        payment_id: "pay-123",
        order_id: "INV-001",
        amount: 50000,
        fee: 650,
        net_amount: 49350,
        payment_link_url: "https://pay.sumopod.com/pay/pay-123",
        status: "pending",
        expires_at: "2026-12-15T00:00:00Z",
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  };

  const client = createSumopodClient({
    env: "sandbox",
    apiKey: "test-api-key",
    fetchImpl: mockFetch,
  });

  const res = await client.createPayment({
    orderId: "INV-001",
    amount: 50000,
    successReturnUrl: "https://example.com/success",
    cancelReturnUrl: "https://example.com/cancel",
  });

  assert.equal(capturedUrl, "https://api-pay-sandbox.sumopod.com/api/v1/payments");
  assert.equal(capturedHeaders["X-Api-Key"], "test-api-key");
  assert.equal(capturedBody.order_id, "INV-001");
  assert.equal(capturedBody.amount, 50000);
  assert.equal(capturedBody.currency, "IDR");
  assert.equal(capturedBody.payment_method_type_code, "QRIS");
  assert.equal(res.paymentId, "pay-123");
  assert.equal(res.paymentUrl, "https://pay.sumopod.com/pay/pay-123");
  assert.equal(res.netAmount, 49350);
});

test("createPayment throws SumopodError on API error", async () => {
  const mockFetch = async () =>
    new Response(JSON.stringify({ message: "Unauthorized" }), { status: 401 });

  const client = createSumopodClient({
    env: "sandbox",
    apiKey: "bad-key",
    fetchImpl: mockFetch,
  });

  await assert.rejects(
    () => client.createPayment({ orderId: "INV-002", amount: 10000 }),
    (err) => err instanceof SumopodError && err.status === 401
  );
});

test("verifyWebhookSignature validates Svix HMAC signature", () => {
  const rawSecret = Buffer.from("super-secret-signing-key").toString("base64");
  const whsec = `whsec_${rawSecret}`;
  const svixId = "msg_123";
  const svixTimestamp = String(Math.floor(Date.now() / 1000));
  const rawBody = JSON.stringify({
    event_type: "payment.completed",
    data: { order_id: "INV-001", amount: 50000, status: "completed" },
  });

  const sig = crypto
    .createHmac("sha256", Buffer.from(rawSecret, "base64"))
    .update(`${svixId}.${svixTimestamp}.${rawBody}`)
    .digest("base64");

  const client = createSumopodClient({ webhookSecret: whsec });

  assert.equal(
    client.verifyWebhookSignature({
      rawBody,
      headers: {
        "svix-id": svixId,
        "svix-timestamp": svixTimestamp,
        "svix-signature": `v1,invalidSig v1,${sig}`,
      },
    }),
    true
  );

  assert.equal(
    client.verifyWebhookSignature({
      rawBody: rawBody + " ",
      headers: {
        "svix-id": svixId,
        "svix-timestamp": svixTimestamp,
        "svix-signature": `v1,${sig}`,
      },
    }),
    false
  );
});

test("verifyAndParseWebhook supports token verification fallback", async () => {
  const client = createSumopodClient({ webhookToken: "whtok_abc123" });
  const payload = {
    event_type: "payment.completed",
    data: {
      payment_id: "uuid-1",
      order_id: "INV-999",
      amount: 30000,
      fee: 510,
      net_amount: 29490,
      status: "completed",
      payment_method: "qris",
    },
  };

  const req = new Request("https://example.com/api/sumopod-webhook", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-webhook-token": "whtok_abc123",
    },
    body: JSON.stringify(payload),
  });

  const parsed = await client.verifyAndParseWebhook(req);
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.method, "token");
    assert.equal(parsed.event.data.order_id, "INV-999");
  }
});

