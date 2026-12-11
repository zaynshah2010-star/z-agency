import { readFileSync } from "node:fs";
import { COMPARISON, PLANS, PRICING_FAQ, PRICING_NOTE, SETUP_FEE_EXPLAINER } from "../src/lib/pricing";
import { DEMO_SUGGESTIONS, DEMO_WELCOME } from "../src/lib/demo/groom-room";
import { DEMO_PACKAGE_LABELS, REQUEST_TYPE_LABELS } from "../src/lib/validation/demo";

const files = process.argv.slice(2);
const keys = new Set<string>();
for (const f of files) {
  const src = readFileSync(f, "utf8");
  for (const m of src.matchAll(/\bt\(\s*"((?:[^"\\]|\\.)*)"/g)) keys.add(JSON.parse(`"${m[1]}"`));
}
// Arrays rendered through t()
for (const f of ["src/app/page.tsx", "src/components/marketing/dashboard-preview.tsx"]) {
  const src = readFileSync(f, "utf8");
  for (const m of src.matchAll(/(?:title|body|q|meta|when|badge):\s*"((?:[^"\\]|\\.)*)"/g)) keys.add(JSON.parse(`"${m[1]}"`));
  const rules = src.match(/const rules = \[([\s\S]*?)\];/);
  if (rules) for (const m of rules[1].matchAll(/"((?:[^"\\]|\\.)*)"/g)) keys.add(JSON.parse(`"${m[1]}"`));
}
for (const p of PLANS) {
  keys.add(p.description); keys.add(p.cta.label);
  if (p.waitlistNote) keys.add(p.waitlistNote);
  if (p.includesPrevious) keys.add(p.includesPrevious);
  for (const f of p.features) keys.add(f.label);
}
for (const g of COMPARISON) { keys.add(g.title); for (const r of g.rows) { keys.add(r.label); for (const v of Object.values(r.values)) if (typeof v === "string" && v !== "coming_soon") keys.add(v); } }
for (const q of PRICING_FAQ) { keys.add(q.question); keys.add(q.answer); }
keys.add(SETUP_FEE_EXPLAINER); keys.add(PRICING_NOTE);
for (const s of DEMO_SUGGESTIONS) keys.add(s); keys.add(DEMO_WELCOME);
for (const v of Object.values(DEMO_PACKAGE_LABELS)) keys.add(v);
for (const v of Object.values(REQUEST_TYPE_LABELS)) keys.add(v);
// Server messages shown on the sign-in pages
const actions = readFileSync("src/app/(auth)/actions.ts", "utf8");
for (const m of actions.matchAll(/(?:failure\(|message:\s*|error:\s*e instanceof[^?]*\?\s*)"((?:[^"\\]|\\.)*)"/g)) keys.add(JSON.parse(`"${m[1]}"`));
for (const m of actions.matchAll(/:\s*"(Couldn't reach the sign-in service\.)"/g)) keys.add(m[1]);
console.log(JSON.stringify([...keys], null, 1));
