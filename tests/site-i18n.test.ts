import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { DEMO_SUGGESTIONS, DEMO_WELCOME } from "../src/lib/demo/groom-room";
import { SITE_TEXT } from "../src/lib/i18n/site-text";
import { translator } from "../src/lib/i18n/translate";
import { COMPARISON, PLANS, PRICING_FAQ, PRICING_NOTE, SETUP_FEE_EXPLAINER } from "../src/lib/pricing";

const PAGES = [
  "src/app/page.tsx",
  "src/app/not-found.tsx",
  "src/app/demo/page.tsx",
  "src/app/demo-booking/page.tsx",
  "src/app/(auth)/layout.tsx",
  "src/app/(auth)/sign-in/page.tsx",
  "src/app/(auth)/sign-up/page.tsx",
  "src/app/(auth)/forgot-password/page.tsx",
  "src/app/(auth)/reset-password/page.tsx",
  "src/app/(auth)/auth-forms.tsx",
  ...readdirSync("src/components/marketing").map((f) => join("src/components/marketing", f)),
];

function literalKeys(): string[] {
  const keys = new Set<string>();
  for (const f of PAGES) {
    for (const m of readFileSync(f, "utf8").matchAll(/\bt\(\s*"((?:[^"\\]|\\.)*)"/g)) keys.add(JSON.parse(`"${m[1]}"`));
  }
  return [...keys];
}

function pricingKeys(): string[] {
  const keys: string[] = [SETUP_FEE_EXPLAINER, PRICING_NOTE, DEMO_WELCOME, ...DEMO_SUGGESTIONS];
  for (const p of PLANS) keys.push(p.description, p.cta.label, ...(p.waitlistNote ? [p.waitlistNote] : []), ...(p.includesPrevious ? [p.includesPrevious] : []), ...p.features.map((f) => f.label));
  for (const g of COMPARISON) for (const r of g.rows) keys.push(g.title, r.label, ...Object.values(r.values).filter((v): v is string => typeof v === "string" && v !== "coming_soon"));
  for (const q of PRICING_FAQ) keys.push(q.question, q.answer);
  return keys;
}

describe("Website translations", () => {
  for (const lang of ["ar", "ur", "hi"] as const) {
    it(`has every page sentence in ${lang}`, () => {
      const missing = [...literalKeys(), ...pricingKeys()].filter((k) => !(k in SITE_TEXT[lang]));
      assert.deepEqual(missing, [], `Add these to src/lib/i18n/site-text.ts (run scripts/i18n-keys.ts)`);
    });
    it(`keeps every placeholder in ${lang}`, () => {
      for (const [en, out] of Object.entries(SITE_TEXT[lang])) {
        const vars = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(",");
        assert.equal(vars(out), vars(en), en);
      }
    });
  }
  it("fills placeholders and falls back to English", () => {
    assert.equal(translator("ar")("Thanks, {name}.", { name: "Zayn" }), "شكرًا Zayn.");
    assert.equal(translator("ur")("A sentence nobody translated"), "A sentence nobody translated");
    assert.equal(translator("en")("{price} / month", { price: "£99" }), "£99 / month");
  });
});
