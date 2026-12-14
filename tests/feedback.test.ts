import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseFeedback, submitFeedback, summariseFeedback } from "../src/lib/feedback/service";
import { reportText, summarise } from "../src/lib/takings/report";

const SHOP = { id: "b1", suspended: false, review_url: "https://g.page/r/abc/review" };
const PAY = "11111111-1111-4111-8111-111111111111";

function fakeDb(opts: { payment?: Record<string, unknown> | null; insertError?: { code: string } | null } = {}) {
  const inserted: Record<string, unknown>[] = [];
  const query = (data: unknown) => {
    const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data, error: null }) };
    return q;
  };
  const db = {
    from(table: string) {
      if (table === "businesses") return query(SHOP);
      if (table === "payments") return query(opts.payment ?? null);
      if (table === "staff") return query({ id: "s9", name: "Bilal" });
      return {
        insert: async (row: Record<string, unknown>) => {
          inserted.push(row);
          return { error: opts.insertError ?? null };
        },
      };
    },
  };
  return { db: db as never, inserted };
}

describe("Customer feedback", () => {
  it("checks what the customer sends", () => {
    assert.equal(parseFeedback({ slug: "abdullah", rating: 5 }).ok, true);
    assert.equal(parseFeedback({ slug: "abdullah", rating: 0 }).ok, false);
    assert.equal(parseFeedback({ slug: "abdullah", rating: 3.5 }).ok, false);
    assert.equal(parseFeedback({ slug: "../etc", rating: 5 }).ok, false);
    assert.equal(parseFeedback({ slug: "abdullah", rating: 5, paymentId: "nope" }).ok, false);
    const p = parseFeedback({ slug: "abdullah", rating: 4, comment: "  great   fade ", lang: "ar" });
    assert.ok(p.ok && p.value.comment === "great fade" && p.value.lang === "ar");
  });

  it("ties a rating to the visit's barber and offers the review link to happy customers", async () => {
    const { db, inserted } = fakeDb({ payment: { business_id: "b1", staff_id: "s1", staff_name: "Ahmed", created_at: new Date().toISOString(), voided_at: null } });
    const out = await submitFeedback(db, { slug: "abdullah", paymentId: PAY, staffId: null, rating: 5, comment: null, lang: "en" });
    assert.deepEqual(out, { ok: true, reviewUrl: SHOP.review_url });
    assert.equal(inserted[0]!.staff_name, "Ahmed");
    assert.equal(inserted[0]!.payment_id, PAY);
  });

  it("doesn't send unhappy customers to Google", async () => {
    const { db } = fakeDb();
    const out = await submitFeedback(db, { slug: "abdullah", paymentId: null, staffId: null, rating: 2, comment: "Waited 40 minutes", lang: "en" });
    assert.deepEqual(out, { ok: true, reviewUrl: null });
  });

  it("refuses another shop's payment, a cancelled one, an old one, or a second rating", async () => {
    const old = new Date(Date.now() - 4 * 86_400_000).toISOString();
    for (const payment of [
      { business_id: "other", staff_id: null, staff_name: null, created_at: new Date().toISOString(), voided_at: null },
      { business_id: "b1", staff_id: null, staff_name: null, created_at: new Date().toISOString(), voided_at: new Date().toISOString() },
      { business_id: "b1", staff_id: null, staff_name: null, created_at: old, voided_at: null },
    ]) {
      const { db } = fakeDb({ payment });
      assert.equal((await submitFeedback(db, { slug: "abdullah", paymentId: PAY, staffId: null, rating: 5, comment: null, lang: "en" })).ok, false);
    }
    const { db } = fakeDb({ payment: { business_id: "b1", staff_id: null, staff_name: null, created_at: new Date().toISOString(), voided_at: null }, insertError: { code: "23505" } });
    const again = await submitFeedback(db, { slug: "abdullah", paymentId: PAY, staffId: null, rating: 5, comment: null, lang: "en" });
    assert.ok(!again.ok && again.status === 409);
  });

  it("puts the average and unhappy customers in the end-of-day report", () => {
    const fb = summariseFeedback([
      { id: "1", staff_name: "Ahmed", rating: 5, comment: null, created_at: "", read_at: null },
      { id: "2", staff_name: "Bilal", rating: 2, comment: "Cut was uneven", created_at: "", read_at: null },
    ]);
    assert.equal(fb.average, 3.5);
    const text = reportText(summarise([]), { shopName: "X", dateLabel: "Mon", country: "SA", feedback: fb });
    assert.match(text, /Customer feedback\*: 3\.5 ★ \(2\)/);
    assert.match(text, /Unhappy customers: 1/);
    assert.match(text, /Bilal – “Cut was uneven”/);
  });
});
