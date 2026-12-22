import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { GOOGLE_FLOW_COOKIE_PATH, safeNextPath } from "../src/lib/auth/next-path";

describe("Where a Google sign-in may land", () => {
  it("keeps the dashboard and admin pages", () => {
    assert.equal(safeNextPath("/dashboard"), "/dashboard");
    assert.equal(safeNextPath("/dashboard/conversations"), "/dashboard/conversations");
    assert.equal(safeNextPath("/admin"), "/admin");
    assert.equal(safeNextPath("/admin/shops"), "/admin/shops");
  });

  it("falls back to the dashboard for anything else", () => {
    for (const bad of [undefined, null, "", "https://evil.example", "//evil.example", "/\\evil.example", "/reset-password", "dashboard", "/dashboardx/../..", 42]) {
      const out = safeNextPath(bad);
      assert.ok(out === "/dashboard" || out.startsWith("/dashboard"), `${String(bad)} gave ${out}`);
      assert.ok(!out.startsWith("//") && !out.includes("\\"), `${String(bad)} gave ${out}`);
    }
    assert.equal(safeNextPath("//evil.example"), "/dashboard");
    assert.equal(safeNextPath("/admin\\evil"), "/dashboard");
    assert.equal(safeNextPath("https://evil.example"), "/dashboard");
  });

  it("only sends the cookie to the callback", () => {
    assert.equal(GOOGLE_FLOW_COOKIE_PATH, "/auth");
  });
});
