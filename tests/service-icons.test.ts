import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { guessServiceIcon, isServiceIcon } from "../src/lib/takings/service-icons";
import { hasAllNames, parseServiceNames, serviceNameIn, translateServiceName } from "../src/lib/i18n/service-names";
import { parseServiceForm, parseServiceNameFields } from "../src/lib/validation/dashboard";

const form = (o: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(o)) fd.set(k, v);
  return fd;
};

describe("service pictures", () => {
  it("picks a picture from the name, in any till language", () => {
    const cases: [string, string][] = [
      ["Skin fade", "fade"],
      ["Haircut", "haircut"],
      ["Beard trim", "beard"],
      ["Kids cut", "kids"],
      ["Hot towel shave", "shave"],
      ["Hair wash", "wash"],
      ["Eyebrow threading", "eyebrows"],
      ["Facial", "facial"],
      ["قص شعر", "haircut"],
      ["حلاقة ذقن", "beard"],
      ["صبغة", "color"],
      ["داڑھی", "beard"],
      ["बाल कटिंग", "haircut"],
      ["Gift card", "other"],
    ];
    for (const [name, icon] of cases) assert.equal(guessServiceIcon(name), icon, name);
  });

  it("only accepts known pictures from the form", () => {
    assert.equal(isServiceIcon("fade"), true);
    assert.equal(isServiceIcon("<script>"), false);
    const pick = (icon: string) => {
      const r = parseServiceForm(form({ service_name: "Fade", icon }));
      return r.ok ? r.value.icon : "invalid";
    };
    assert.equal(pick("fade"), "fade");
    assert.equal(pick("auto"), null);
    assert.equal(pick("rocket"), null);
  });
});

describe("service names in other languages", () => {
  it("keeps only the four languages, as short plain text", () => {
    const n = parseServiceNames({ en: " Skin  fade ", ar: "تدريج <b>", fr: "Dégradé", hi: 5, ur: "x".repeat(300) });
    assert.deepEqual(Object.keys(n).sort(), ["ar", "en", "ur"]);
    assert.equal(n.en, "Skin fade");
    assert.equal(n.ar, "تدريج b");
    assert.equal(n.ur!.length, 120);
    assert.deepEqual(parseServiceNames("nope"), {});
    assert.deepEqual(parseServiceNameFields(form({ name_ar: "قص", name_hi: "" })), { ar: "قص" });
  });

  it("fills in translations, and falls back to the owner's name", async () => {
    const llm = { complete: async () => '{"en":"Haircut","ar":"قص شعر","ur":"بال کٹوانا","hi":"बाल कटवाना"}' };
    const names = await translateServiceName(llm, "Haircut");
    assert.ok(hasAllNames(names));
    assert.equal(serviceNameIn(names, "Haircut", "ar"), "قص شعر");
    assert.equal(serviceNameIn({}, "Haircut", "ur"), "Haircut");
    assert.equal(await translateServiceName(null, "Haircut"), null);
    assert.equal(await translateServiceName({ complete: async () => "not json" }, "Haircut"), null);
    assert.equal(await translateServiceName({ complete: async () => { throw new Error("down"); } }, "Haircut"), null);
  });
});
