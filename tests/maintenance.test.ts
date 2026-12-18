import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { deleteOldVoiceNotes, isCronAuthorized, VOICE_KEEP_DAYS } from "../src/lib/maintenance/cleanup";
import { currentPlan, formatBytes, usageMeters } from "../src/lib/maintenance/usage";

describe("cron auth", () => {
  const secret = "a-long-random-cron-secret";
  it("allows only Vercel's exact header", () => {
    assert.equal(isCronAuthorized(`Bearer ${secret}`, secret), true);
    assert.equal(isCronAuthorized(`Bearer ${secret}x`, secret), false);
    assert.equal(isCronAuthorized(null, secret), false);
  });
  it("refuses everything without a proper secret", () => {
    assert.equal(isCronAuthorized("Bearer ", ""), false);
    assert.equal(isCronAuthorized("Bearer short", "short"), false);
    assert.equal(isCronAuthorized("Bearer undefined", undefined), false);
  });
});

/** A small stand-in for the Supabase client, enough for the cleanup queries. */
function fakeDb(rows: { id: string; voice_path: string | null; created_at: string }[], opts: { failRemove?: boolean } = {}) {
  const removed: string[] = [];
  const db = {
    from() {
      const q: Record<string, unknown> = {};
      let cutoff = "";
      let ids: string[] = [];
      let patch: Record<string, unknown> | null = null;
      const chain = {
        select: () => chain,
        not: () => chain,
        lt: (_c: string, v: string) => ((cutoff = v), chain),
        order: () => chain,
        limit: (n: number) =>
          Promise.resolve({ data: rows.filter((r) => r.voice_path && r.created_at < cutoff).slice(0, n).map((r) => ({ id: r.id, voice_path: r.voice_path })), error: null }),
        update: (p: Record<string, unknown>) => ((patch = p), chain),
        in: (_c: string, v: string[]) => {
          ids = v;
          for (const r of rows) if (ids.includes(r.id) && patch) Object.assign(r, patch);
          return Promise.resolve({ error: null });
        },
      };
      void q;
      return chain;
    },
    storage: {
      from: () => ({
        remove: (paths: string[]) => {
          if (opts.failRemove) return Promise.resolve({ error: { message: "nope" } });
          removed.push(...paths);
          return Promise.resolve({ error: null });
        },
      }),
    },
  };
  return { db: db as never, removed };
}

describe("voice note cleanup", () => {
  const now = new Date("2026-12-18T12:00:00Z");
  const daysAgo = (d: number) => new Date(now.getTime() - d * 864e5).toISOString();

  it(`deletes audio older than ${VOICE_KEEP_DAYS} days and keeps newer ones`, async () => {
    const rows = [
      { id: "1", voice_path: "s/old.webm", created_at: daysAgo(120) },
      { id: "2", voice_path: "s/new.webm", created_at: daysAgo(10) },
      { id: "3", voice_path: null, created_at: daysAgo(200) },
    ];
    const { db, removed } = fakeDb(rows);
    assert.equal(await deleteOldVoiceNotes(db, now), 1);
    assert.deepEqual(removed, ["s/old.webm"]);
    assert.equal(rows[0].voice_path, null);
    assert.equal(rows[1].voice_path, "s/new.webm");
  });

  it("leaves the rows alone if the files couldn't be deleted", async () => {
    const rows = [{ id: "1", voice_path: "s/old.webm", created_at: daysAgo(120) }];
    const { db } = fakeDb(rows, { failRemove: true });
    await assert.rejects(deleteOldVoiceNotes(db, now));
    assert.equal(rows[0].voice_path, "s/old.webm");
  });
});

describe("storage usage", () => {
  it("warns at 70% of the free plan", () => {
    const [db, files] = usageMeters(360 * 1024 ** 2, 100 * 1024 ** 2, "free");
    assert.equal(db.warn, true);
    assert.equal(files.warn, false);
  });
  it("reads the plan from the setting", () => {
    assert.equal(currentPlan("Pro"), "pro");
    assert.equal(currentPlan(undefined), "free");
  });
  it("formats sizes", () => {
    assert.equal(formatBytes(13 * 1024 ** 2), "13 MB");
    assert.equal(formatBytes(1.5 * 1024 ** 3), "1.5 GB");
  });
});
