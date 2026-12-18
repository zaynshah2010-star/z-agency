import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { DASH_TEXT } from "../src/lib/i18n/dash-text";
import { tableTranslator, translateMessage } from "../src/lib/i18n/dash-core";

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : p.endsWith(".tsx") ? [p] : [];
  });
}

describe("dashboard translations", () => {
  it("has Arabic, Urdu and Hindi for every phrase on the dashboard screens", () => {
    const sources = [...files("src/app/dashboard"), ...files("src/components/dashboard"), "src/components/takings/owner-tools.tsx"];
    const missing: string[] = [];
    for (const f of sources) {
      for (const m of readFileSync(f, "utf8").matchAll(/\bt\(\s*"((?:[^"\\]|\\.)*)"/g)) {
        const key = JSON.parse(`"${m[1]}"`) as string;
        for (const lang of ["ar", "ur", "hi"] as const) if (!DASH_TEXT[lang][key]) missing.push(`${lang}: ${key} (${f})`);
      }
    }
    assert.deepEqual(missing, []);
  });

  it("translates server messages, field names included", () => {
    const t = tableTranslator(DASH_TEXT.ar);
    assert.equal(translateMessage(t, "Service name is required."), "اسم الخدمة مطلوب.");
    assert.equal(translateMessage(t, "Couldn't save. Check your connection and try again."), "تعذّر الحفظ. تحقق من اتصالك وحاول مرة أخرى.");
    assert.equal(translateMessage(t, "Something new"), "Something new");
  });
});
