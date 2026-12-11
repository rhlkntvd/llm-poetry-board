import { readerEdition } from "../lib/reader-edition.ts";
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
  const run = (job: string, date = "2026-12-14T17:00:00Z", token = "fixture") =>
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
      (await (await run("publish", "2026-12-11T17:00:00Z")).json()).skipped,
      true,
    );
    assert.equal(
      (await (await run("publish", "2026-12-19T17:00:00Z")).json()).skipped,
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

test("the final Friday publishes and reviews; later jobs skip before opening the database", async (t) => {
  const original = process.env;
  process.env = {
    ...original,
    CRON_SECRET: "fixture",
    BOARD_MODE: "live",
    DATABASE_URL: "fixture",
    OPENROUTER_API_KEY: "fixture",
  };
  t.after(() => {
    process.env = original;
  });
  const db = openLocal(":memory:");
  t.after(() => db.close());
  const connect = t.mock.fn(() => ({ ...db, close: async () => {} }));
  const generate: Generate = async (...args) =>
    args[2].version.startsWith("review")
      ? { text: { like: false, comment: null }, metadata: {} }
      : demo(...args);
  const request = new Request("https://example.test", {
    headers: { Authorization: "Bearer fixture" },
  });
  const run = (day: string, job: string) =>
    handleCron(request, job, {
      now: new Date(day + "T17:00:00Z"),
      connect,
      generate,
    });
  assert.equal(
    (await (await run("2027-03-12", "publish")).json()).published,
    4,
  );
  assert.equal(
    (await (await run("2027-03-12", "review")).json()).completed,
    12,
  );
  for (const job of ["publish", "recover-poems", "review", "recover-reviews"]) {
    const response = await run("2027-03-15", job);
    assert.deepEqual(await response.json(), {
      day: "2027-03-15",
      job,
      skipped: true,
    });
  }
  assert.equal(connect.mock.callCount(), 2);
  assert.equal((await readerEdition(db, "2026-12-14"))?.day, "2027-03-12");
});

test("opening-day publication requires a model key before opening the database", async (t) => {
  const original = process.env;
  process.env = {
    ...original,
    CRON_SECRET: "fixture",
    BOARD_MODE: "live",
    DATABASE_URL: "fixture",
  };
  delete process.env.OPENROUTER_API_KEY;
  t.after(() => {
    process.env = original;
  });
  const connect = t.mock.fn(() => {
    throw new Error("Unexpected database access");
  });
  const response = await handleCron(
    new Request("https://example.test/api/cron/publish", {
      headers: { Authorization: "Bearer fixture" },
    }),
    "publish",
    { now: new Date("2026-12-14T17:00:00Z"), connect },
  );
  assert.equal(response.status, 503);
  assert.equal(connect.mock.callCount(), 0);
});
