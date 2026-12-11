import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { toAccess } from "../src/lib/billing/access";
import { phoneAllowed } from "../src/lib/voice/calls";
import { escapeXml, isGoodbye, normaliseNumber, sayAndHangUp, sayAndListen, toSpoken, twilioSignature, verifyTwilioSignature } from "../src/lib/voice/twilio";

describe("Twilio webhook security", () => {
  // Expected value computed independently (Python hmac) with Twilio's documented algorithm.
  const url = "https://example.com/myapp.php?foo=1&bar=2";
  const params = { CallSid: "CA1234567890ABCDE", Caller: "+12349013030", Digits: "1234", From: "+12349013030", To: "+18005551212" };
  const token = "12345";

  it("signs the URL plus sorted parameters with HMAC-SHA1", () => {
    assert.equal(twilioSignature(url, params, token), "vNe7KK2kJwCsxc9K3OLkkKB3qqI=");
  });
  it("refuses anything changed or unsigned", () => {
    const sig = twilioSignature(url, params, token);
    assert.equal(verifyTwilioSignature(url, params, sig, token), true);
    assert.equal(verifyTwilioSignature(url, { ...params, To: "+18005550000" }, sig, token), false);
    assert.equal(verifyTwilioSignature(url + "&x=1", params, sig, token), false);
    assert.equal(verifyTwilioSignature(url, params, null, token), false);
    assert.equal(verifyTwilioSignature(url, params, sig, "other"), false);
  });
});

describe("What the caller hears", () => {
  it("reads links as a pointer, not a URL", () => {
    assert.equal(toSpoken("You can book here: https://booksy.com/x/123"), "You can book here: the online booking page");
    assert.equal(toSpoken("A skin fade is £25.00."), "A skin fade is £25.");
  });
  it("escapes anything that would break the XML", () => {
    assert.equal(escapeXml(`Tom & Jerry's <cuts>`), "Tom &amp; Jerry&apos;s &lt;cuts&gt;");
    assert.match(sayAndHangUp("A & B"), /A &amp; B<\/Say><Hangup\/>/);
  });
  it("listens after speaking, and keeps going if the caller says nothing", () => {
    const x = sayAndListen("Hi", "https://z.example/api/voice/twilio/respond?turn=1");
    assert.match(x, /<Gather input="speech" action="https:\/\/z.example\/api\/voice\/twilio\/respond\?turn=1"/);
    assert.match(x, /actionOnEmptyResult="true"/);
    assert.match(x, /<Redirect method="POST">/);
  });
  it("recognises a goodbye", () => {
    for (const s of ["No thanks.", "that's all", "Bye", "Nope", "no thank you", "ok that's all thanks"]) assert.equal(isGoodbye(s), true, s);
    for (const s of ["No, I wanted a beard trim", "How much is a fade?"]) assert.equal(isGoodbye(s), false, s);
  });
});

describe("Phone numbers and access", () => {
  it("normalises numbers", () => {
    assert.equal(normaliseNumber("+1 (737) 250-8034"), "+17372508034");
    assert.equal(normaliseNumber("07700 900123"), null);
    assert.equal(normaliseNumber("anonymous"), null);
  });
  it("needs an active subscription or trial, and phone in the package or the pilot switch", () => {
    const active = toAccess({ plan_id: "complete", status: "active", can_use_ai: true });
    const expired = toAccess({ plan_id: "complete", status: "expired", can_use_ai: false });
    assert.equal(phoneAllowed(expired, true), false);
    assert.equal(phoneAllowed(active, true), true);
    assert.equal(phoneAllowed(active, false), active.limits.phone);
  });
});
