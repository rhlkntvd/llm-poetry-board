import { originalModels } from "../lib/lineup.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { openLocal } from "../lib/store.ts";
import { publish } from "../lib/edition.ts";
import { demo } from "../lib/generate.ts";
import { reviewDay } from "../lib/review.ts";
import { dayStatus } from "../lib/status.ts";

test("edition status accounts for late poems, recovery, exhausted attempts and partial cost coverage", async () => {
  const db = openLocal(":memory:");
  const day = "2026-11-30";
  const pass = {
    text: { like: false, comment: null },
    metadata: { usage: { cost: 0 } },
  };
  try {
    assert.equal(await dayStatus(db, day), null);
    await publish(db, day, async (...args) =>
      args[0] === originalModels[0]
        ? { text: null, metadata: {} }
        : demo(...args),
    );
    await reviewDay(db, day, async () => pass);
    const partial = await dayStatus(db, day);
    assert.equal(partial?.outstandingPoems[0].remaining, 2);
    assert.deepEqual(
      partial?.outstandingReviews.map((row) => row.state),
      Array(3).fill("waiting for poem"),
    );
    await publish(db, day, async (...args) => ({
      ...(await demo(...args)),
      metadata: { usage: { cost: 0.002 } },
    }));
    let calls = 0;
    await reviewDay(db, day, async () =>
      ++calls === 1 ? { text: null, metadata: {} } : pass,
    );
    const failed = await dayStatus(db, day);
    assert.equal(failed?.completed, 11);
    assert.equal(failed?.planned, 12);
    assert.equal(failed?.outstandingReviews.length, 1);
    assert.equal(failed?.outstandingReviews[0].remaining, 2);
    assert.match(failed!.outstandingReviews[0].error!, /Invalid review/);
    assert.deepEqual(failed?.cost, {
      successful: 15,
      reported: 12,
      knownUsd: 0.002,
    });
    await reviewDay(db, day, async () => pass);
    assert.deepEqual((await dayStatus(db, day))?.outstandingReviews, []);
    const otherDay = "2026-12-01";
    await publish(db, otherDay, demo);
    for (let i = 0; i < 3; i++)
      await reviewDay(db, otherDay, async () => ({ text: null, metadata: {} }));
    const exhausted = await dayStatus(db, otherDay);
    assert.equal(exhausted?.outstandingReviews.length, 12);
    assert.ok(
      exhausted?.outstandingReviews.every(
        (row) => row.state === "attempts exhausted" && row.remaining === 0,
      ),
    );
    assert.equal((await dayStatus(db, day))?.completed, 12);
  } finally {
    await db.close();
  }
});
