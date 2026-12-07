import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { toAccess } from "../src/lib/billing/access";
import { whatsAppAllowed } from "../src/lib/whatsapp/inbound";
import { parseWhatsAppWebhook, sendWhatsAppText, signMetaPayload, verifyMetaSignature, verifySubscription } from "../src/lib/whatsapp/meta";

const secret = "test_app_secret";

const inbound = (over: Record<string, unknown> = {}) => ({
  object: "whatsapp_business_account",
  entry: [
    {
      id: "WABA",
      changes: [
        {
          field: "messages",
          value: {
            messaging_product: "whatsapp",
            metadata: { display_phone_number: "15556674166", phone_number_id: "1284366514770205" },
            contacts: [{ profile: { name: "Dan" }, wa_id: "447700900456" }],
            messages: [{ from: "447700900456", id: "wamid.ABC", timestamp: "1796650000", type: "text", text: { body: "How much is a skin fade?" } }],
            ...over,
          },
        },
      ],
    },
  ],
});

describe("Meta webhook security", () => {
  it("accepts only bodies signed with the app secret", () => {
    const body = JSON.stringify(inbound());
    assert.equal(verifyMetaSignature(body, signMetaPayload(body, secret), secret), true);
    assert.equal(verifyMetaSignature(body + " ", signMetaPayload(body, secret), secret), false);
    assert.equal(verifyMetaSignature(body, signMetaPayload(body, "other"), secret), false);
    assert.equal(verifyMetaSignature(body, null, secret), false);
    assert.equal(verifyMetaSignature(body, "sha256=nothex", secret), false);
  });

  it("answers Meta's verification only with the right token", () => {
    const ok = new URLSearchParams({ "hub.mode": "subscribe", "hub.verify_token": "tok-123", "hub.challenge": "42" });
    assert.equal(verifySubscription(ok, "tok-123"), "42");
    assert.equal(verifySubscription(ok, "tok-124"), null);
    assert.equal(verifySubscription(ok, undefined), null);
    assert.equal(verifySubscription(new URLSearchParams({ "hub.mode": "unsubscribe", "hub.verify_token": "tok-123", "hub.challenge": "42" }), "tok-123"), null);
  });
});

describe("Reading WhatsApp webhooks", () => {
  it("reads a customer's text message", () => {
    const { messages } = parseWhatsAppWebhook(inbound());
    assert.equal(messages.length, 1);
    assert.equal(messages[0].phoneNumberId, "1284366514770205");
    assert.equal(messages[0].waId, "447700900456");
    assert.equal(messages[0].profileName, "Dan");
    assert.equal(messages[0].text, "How much is a skin fade?");
    assert.equal(messages[0].timestamp.getTime(), 1796650000 * 1000);
  });

  it("keeps non-text messages but without text", () => {
    const { messages } = parseWhatsAppWebhook(inbound({ messages: [{ from: "447700900456", id: "wamid.IMG", timestamp: "1", type: "image", image: {} }] }));
    assert.equal(messages[0].text, null);
    assert.equal(messages[0].type, "image");
  });

  it("reads delivery failures", () => {
    const { messages, statuses } = parseWhatsAppWebhook(
      inbound({ messages: undefined, statuses: [{ id: "wamid.X", status: "failed", recipient_id: "966500000000", errors: [{ code: 131026, title: "Message undeliverable" }] }] }),
    );
    assert.equal(messages.length, 0);
    assert.deepEqual(statuses[0].errors, [{ code: 131026, title: "Message undeliverable" }]);
  });

  it("ignores anything that isn't WhatsApp", () => {
    assert.deepEqual(parseWhatsAppWebhook({ object: "page", entry: [] }), { messages: [], statuses: [] });
    assert.deepEqual(parseWhatsAppWebhook(null), { messages: [], statuses: [] });
  });
});

describe("Who gets WhatsApp", () => {
  const growth = toAccess({ plan_id: "growth", status: "active", can_use_ai: true });
  const expired = toAccess({ plan_id: "growth", status: "expired", can_use_ai: false });
  it("needs an active subscription or trial", () => {
    assert.equal(whatsAppAllowed(expired, true), false);
  });
  it("needs WhatsApp in the package, or the pilot switch while testing", () => {
    assert.equal(whatsAppAllowed(growth, false), growth.limits.whatsapp);
    assert.equal(whatsAppAllowed(growth, true), true);
  });
});

describe("Sending replies", () => {
  it("sends plain text to the customer through the Cloud API", async () => {
    let call: { url: string; init: RequestInit } | null = null;
    const fake = (async (url: string, init: RequestInit) => {
      call = { url, init };
      return new Response(JSON.stringify({ messages: [{ id: "wamid.OUT" }] }), { status: 200 });
    }) as unknown as typeof fetch;
    const id = await sendWhatsAppText("1284366514770205", "447700900456", "A skin fade is £25.", "token", fake);
    assert.equal(id, "wamid.OUT");
    assert.match(call!.url, /\/1284366514770205\/messages$/);
    const body = JSON.parse(String(call!.init.body));
    assert.equal(body.to, "447700900456");
    assert.equal(body.text.body, "A skin fade is £25.");
  });

  it("reports Meta's error", async () => {
    const fake = (async () => new Response(JSON.stringify({ error: { code: 131047, message: "Re-engagement message" } }), { status: 400 })) as unknown as typeof fetch;
    await assert.rejects(sendWhatsAppText("1", "2", "hi", "t", fake), /131047/);
  });
});
