import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseFeedback, submitFeedback, summariseFeedback, transcribeAndSave } from "../src/lib/feedback/service";
import { parseVoice, sniffAudio, transcribeVoice, VOICE_MAX_BYTES } from "../src/lib/feedback/voice";
import { reportText, summarise } from "../src/lib/takings/report";

const SHOP = { id: "b1", suspended: false, review_url: "https://g.page/r/abc/review" };
const PAY = "11111111-1111-4111-8111-111111111111";

function fakeDb(opts: { payment?: Record<string, unknown> | null; insertError?: { code: string } | null; uploadError?: { message: string } | null } = {}) {
  const inserted: Record<string, unknown>[] = [];
  const uploads: string[] = [];
  const removed: string[] = [];
  const updates: { row: Record<string, unknown>; id: unknown }[] = [];
  const query = (data: unknown) => {
    const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data, error: null }) };
    return q;
  };
  const db = {
    storage: {
      from: () => ({
        upload: async (path: string) => {
          uploads.push(path);
          return { error: opts.uploadError ?? null };
        },
        remove: async (paths: string[]) => {
          removed.push(...paths);
          return { error: null };
        },
      }),
    },
    from(table: string) {
      if (table === "businesses") return query(SHOP);
      if (table === "payments") return query(opts.payment ?? null);
      if (table === "staff") return query({ id: "s9", name: "Bilal" });
      return {
        insert: async (row: Record<string, unknown>) => {
          inserted.push(row);
          return { error: opts.insertError ?? null };
        },
        update: (row: Record<string, unknown>) => ({
          eq: async (_col: string, id: unknown) => {
            updates.push({ row, id });
            return { error: null };
          },
        }),
      };
    },
  };
  return { db: db as never, inserted, uploads, removed, updates };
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
    assert.ok(out.ok && out.reviewUrl === SHOP.review_url && !out.hasVoice);
    assert.equal(inserted[0]!.staff_name, "Ahmed");
    assert.equal(inserted[0]!.payment_id, PAY);
  });

  it("doesn't send unhappy customers to Google", async () => {
    const { db } = fakeDb();
    const out = await submitFeedback(db, { slug: "abdullah", paymentId: null, staffId: null, rating: 2, comment: "Waited 40 minutes", lang: "en" });
    assert.ok(out.ok && out.reviewUrl === null);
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
  it("only accepts real audio for voice notes, up to the size limit", () => {
    const webm = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0, 0, 0, 0, 0, 0, 0, 0]);
    const m4a = new Uint8Array([0, 0, 0, 0x20, 0x66, 0x74, 0x79, 0x70, 0x4d, 0x34, 0x41, 0x20]);
    assert.deepEqual(sniffAudio(webm), { mime: "audio/webm", ext: "webm" });
    assert.deepEqual(sniffAudio(m4a), { mime: "audio/mp4", ext: "m4a" });
    assert.equal(sniffAudio(new TextEncoder().encode("<script>alert(1)</script>")), null);
    assert.equal(parseVoice(new TextEncoder().encode("not audio at all"), 5).ok, false);
    assert.equal(parseVoice(new Uint8Array(VOICE_MAX_BYTES + 1), 5).ok, false);
    const v = parseVoice(webm, 999);
    assert.ok(v.ok && v.value.seconds === 60 && v.value.ext === "webm");
  });

  it("stores a voice note privately under the shop, and tidies up if the rating can't be saved", async () => {
    const voice = { bytes: new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0, 0, 0, 0, 0, 0, 0, 0]), mime: "audio/webm", ext: "webm" as const, seconds: 12 };
    const a = fakeDb();
    const out = await submitFeedback(a.db, { slug: "abdullah", paymentId: null, staffId: null, rating: 2, comment: null, lang: "ar", voice });
    assert.ok(out.ok && out.hasVoice);
    assert.match(a.uploads[0]!, /^b1\/[0-9a-f-]{36}\.webm$/);
    assert.equal(a.inserted[0]!.voice_path, a.uploads[0]);
    assert.equal(a.inserted[0]!.voice_seconds, 12);
    assert.equal(a.inserted[0]!.id, out.ok ? out.feedbackId : null);

    const b = fakeDb({ payment: { business_id: "b1", staff_id: null, staff_name: null, created_at: new Date().toISOString(), voided_at: null }, insertError: { code: "23505" } });
    const dup = await submitFeedback(b.db, { slug: "abdullah", paymentId: PAY, staffId: null, rating: 5, comment: null, lang: "en", voice });
    assert.ok(!dup.ok && dup.status === 409);
    assert.deepEqual(b.removed, b.uploads);

    const c = fakeDb({ uploadError: { message: "down" } });
    const failed = await submitFeedback(c.db, { slug: "abdullah", paymentId: null, staffId: null, rating: 4, comment: null, lang: "en", voice });
    assert.equal(failed.ok, false);
    assert.equal(c.inserted.length, 0);
  });

  it("adds a text version of a voice note, and leaves it out if transcription fails", async () => {
    const voice = { bytes: new Uint8Array(12), mime: "audio/webm", ext: "webm" as const, seconds: 5 };
    const ok = (async () => new Response(JSON.stringify({ text: "  The fade   was uneven  " }), { status: 200 })) as unknown as typeof fetch;
    const bad = (async () => new Response("nope", { status: 500 })) as unknown as typeof fetch;
    assert.equal(await transcribeVoice(voice, undefined, ok), null);
    assert.equal(await transcribeVoice(voice, "key", bad), null);
    const { db, updates } = fakeDb();
    assert.equal(await transcribeAndSave(db, "f1", voice, "key", ok), "The fade was uneven");
    assert.deepEqual(updates, [{ row: { voice_transcript: "The fade was uneven" }, id: "f1" }]);
  });

  it("uses a voice note's text in the report when there's no written comment", () => {
    const fb = summariseFeedback([{ id: "1", staff_name: "Bilal", rating: 1, comment: null, created_at: "", read_at: null, voice_path: "x", voice_seconds: 9, voice_transcript: "Waited an hour" }]);
    assert.equal(fb.low[0]!.comment, "Waited an hour");
  });
});
