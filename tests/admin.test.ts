import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { aiHandledPercent, parseReason, setupGaps, shopState } from "../src/lib/admin/shops";

describe("Super Admin helpers", () => {
  it("works out a shop's state", () => {
    assert.equal(shopState({ suspended: true, assistantOn: true, canUseAi: true }), "paused");
    assert.equal(shopState({ suspended: false, assistantOn: false, canUseAi: true }), "off");
    assert.equal(shopState({ suspended: false, assistantOn: true, canUseAi: true }), "live");
    assert.equal(shopState({ suspended: false, assistantOn: true, canUseAi: false }), "unpaid");
  });

  it("lists what a shop still needs to set up", () => {
    assert.deepEqual(setupGaps({ servicesCount: 0, hasHours: false, bookingUrl: null }), [
      "No services or prices",
      "No opening times",
      "No booking link",
    ]);
    assert.deepEqual(setupGaps({ servicesCount: 4, hasHours: true, bookingUrl: "https://x.example" }), []);
  });

  it("never shows a percentage it can't back up", () => {
    assert.equal(aiHandledPercent(0, 0), null);
    assert.equal(aiHandledPercent(40, 6), 85);
  });

  it("requires a real reason for sensitive actions", () => {
    assert.equal(parseReason("  ", 5).ok, false);
    assert.equal(parseReason("spam", 5).ok, false);
    assert.equal(parseReason("x".repeat(501), 5).ok, false);
    const ok = parseReason("  Owner asked us to check a reply ", 10);
    assert.ok(ok.ok);
    if (ok.ok) assert.equal(ok.value, "Owner asked us to check a reply");
  });
});
