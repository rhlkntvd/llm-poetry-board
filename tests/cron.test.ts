import { test } from "node:test";
import assert from "node:assert/strict";
import { handleCron } from "../lib/cron.ts";
import { openLocal } from "../lib/store.ts";
import { demo } from "../lib/generate.ts";
import type { Generate } from "../lib/edition.ts";

test("Monday's cron sequence recovers missing work and replays without model calls", async () => {
  // Node's test runner isolates this file in its own process.
  Object.assign(process.env, {
    CRON_SECRET: "fixture",
    BOARD_MODE: "live",
    DATABASE_URL: "fixture",
    OPENROUTER_API_KEY: "fixture",
  });
  const db = openLocal(":memory:");
  let poems = 0,
    reviews = 0;
  const generate: Generate = async (...args) => {
    if (args[2].version.startsWith("review")) {
      return {
        text: ++reviews === 1 ? null : { like: false, comment: null },
        metadata: {},
      };
    }
    return ++poems === 1 ? { text: null, metadata: {} } : demo(...args);
  };
  const run = (job: string, date = "2026-12-07T17:00:00Z", token = "fixture") =>
    handleCron(
      new Request("https://example.test/api/cron/" + job, {
        headers: { Authorization: "Bearer " + token },
      }),
      job,
      {
        now: new Date(date),
        connect: () => ({ ...db, close: async () => {} }),
        generate,
      },
    );
  try {
    assert.equal((await run("publish", undefined, "wrong")).status, 401);
    assert.equal(
      (await (await run("publish", "2026-12-04T17:00:00Z")).json()).skipped,
      true,
    );
    assert.equal(
      (await (await run("publish", "2026-12-12T17:00:00Z")).json()).skipped,
      true,
    );
    assert.equal(poems, 0);
    const partial = await run("publish");
    assert.equal(partial.status, 503);
    assert.equal((await partial.json()).published, 3);
    assert.equal((await (await run("recover-poems")).json()).published, 4);
    assert.equal((await (await run("review")).json()).completed, 11);
    assert.equal((await (await run("recover-reviews")).json()).completed, 12);
    assert.deepEqual([poems, reviews], [5, 13]);
    for (const job of ["publish", "recover-poems", "review", "recover-reviews"])
      assert.equal((await run(job)).status, 200);
    assert.deepEqual([poems, reviews], [5, 13]);
  } finally {
    await db.close();
  }
});
