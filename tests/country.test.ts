import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { findUnverifiedPrices } from "../src/lib/ai/guards";
import { buildKnowledgeBlock, buildSystemPrompt } from "../src/lib/ai/prompt";
import { formatMoney } from "../src/lib/knowledge/country";
import { formatServicePrice } from "../src/lib/knowledge/format";
import { parseBusinessForm } from "../src/lib/validation/dashboard";
import { SHOP } from "./fixtures";

const SAUDI = { ...SHOP, country: "SA" as const };

describe("Shops in Saudi Arabia", () => {
  it("shows prices in riyals", () => {
    assert.equal(formatMoney(50, "SA"), "SAR 50");
    assert.equal(formatMoney(47.5, "SA"), "SAR 47.50");
    assert.equal(formatServicePrice({ price: 60, priceFrom: true }, "SA"), "from SAR 60");
    assert.equal(formatMoney(25), "£25");
  });
  it("gives the assistant riyal prices and Riyadh time", () => {
    const block = buildKnowledgeBlock(SAUDI);
    assert.match(block, /Skin fade \| SAR 25/);
    const prompt = buildSystemPrompt(SAUDI, { now: new Date("2026-12-11T12:00:00Z"), channel: "web" });
    assert.match(prompt, /barbershop in Saudi Arabia/);
    assert.match(prompt, /\(Saudi Arabia\): Friday,? 11 December 2026 at 15:00/);
    assert.match(prompt, /Saudi riyals \(SAR\)/);
    assert.match(buildSystemPrompt(SHOP, { now: new Date("2026-12-11T12:00:00Z"), channel: "web" }), /United Kingdom\): Friday,? 11 December 2026 at 12:00/);
  });
  it("checks riyal prices like pound prices, in English and Arabic", () => {
    assert.deepEqual(findUnverifiedPrices("A skin fade is SAR 25.", SAUDI), []);
    assert.deepEqual(findUnverifiedPrices("A skin fade is SAR 30.", SAUDI), ["30.00"]);
    assert.deepEqual(findUnverifiedPrices("A skin fade is about SAR 25.", SAUDI), ["25.00"]);
    assert.deepEqual(findUnverifiedPrices("سعر السكن فيد 25 ريال.", SAUDI, "ar"), []);
    assert.deepEqual(findUnverifiedPrices("سعر السكن فيد 35 ريال.", SAUDI, "ar"), ["35.00"]);
  });
  it("lets the owner choose the country, and only a supported one", () => {
    const fd = (country: string) => {
      const f = new FormData();
      f.set("business_name", "Abdullah Barbers");
      f.set("slug", "abdullah");
      f.set("country", country);
      return f;
    };
    const ok = parseBusinessForm(fd("SA"));
    assert.ok(ok.ok && ok.value.country === "SA");
    assert.equal(parseBusinessForm(fd("XX")).ok, false);
  });
});
