import { firstPublicDay, originalModels } from "../lib/lineup.ts";
import {
  reactionStats,
  pairLabel,
  reviewerTotals,
} from "../lib/reaction-stats.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { openLocal } from "../lib/store.ts";
import { publish, type Generate } from "../lib/edition.ts";
import { demo } from "../lib/generate.ts";
import { reviewDay } from "../lib/review.ts";

test("blind reviews recover late poems and failures, count passes, and replay without calls", async () => {
  const db = openLocal(":memory:");
  const day = "2026-11-25";
  try {
    await publish(db, day, async (...args) =>
      args[0] === originalModels[0]
        ? { text: null, metadata: {} }
        : demo(...args),
    );
    let requests = 0;
    const review: Generate = async (_, message) => {
      const payload = JSON.parse(message);
      assert.deepEqual(Object.keys(payload).sort(), [
        "body",
        "challenge",
        "title",
      ]);
      requests++;
      return {
        text: requests === 1 ? null : { like: false, comment: null },
        metadata: {},
      };
    };
    assert.deepEqual(await reviewDay(db, day, review), {
      planned: 12,
      completed: 8,
      missing: 3,
      calls: 9,
    });
    const plan = () =>
      db.query<{ reviewer: string; author: string }>(
        "SELECT reviewer,author FROM review_assignments ORDER BY position",
      );
    const before = await plan();
    assert.ok(before.every((pair) => pair.reviewer !== pair.author));
    assert.equal(new Set(before.map((pair) => JSON.stringify(pair))).size, 12);
    await publish(db, day, demo);
    await Promise.all([reviewDay(db, day, review), reviewDay(db, day, review)]);
    assert.equal(requests, 13);
    assert.deepEqual(await reviewDay(db, day, review), {
      planned: 12,
      completed: 12,
      missing: 0,
      calls: 0,
    });
    assert.deepEqual(await plan(), before);
  } finally {
    await db.close();
  }
});

test("reaction rates include passes and exclude missing and failed reviews", async () => {
  const db = openLocal(":memory:");
  try {
    await publish(db, "2026-11-25", async (...args) =>
      args[0] === originalModels[0]
        ? { text: null, metadata: {} }
        : demo(...args),
    );
    let calls = 0;
    await reviewDay(db, "2026-11-25", async () => {
      calls++;
      return {
        text:
          calls === 1
            ? null
            : { like: calls <= 4, comment: calls <= 6 ? "Comment" : null },
        metadata: {},
      };
    });
    await publish(db, "2026-11-26", demo);
    await reviewDay(db, "2026-11-26", async () => ({
      text: { like: true, comment: null },
      metadata: {},
    }));
    const pairs = await reactionStats(db, "2026-11-25");
    assert.equal(pairs.length, 12);
    assert.ok(pairs.every((pair) => pair.author !== pair.reviewer));
    const labels = pairs.map((pair) => pairLabel(pair, true));
    assert.equal(labels.filter((label) => label === "Pending").length, 4);
    assert.equal(labels.filter((label) => label === "Pass").length, 3);
    const rows = reviewerTotals(pairs);
    assert.equal(
      rows.reduce((n, row) => n + row.both, 0),
      3,
    );
    assert.equal(
      (await reactionStats(db)).reduce((n, row) => n + row.completed, 0),
      20,
    );
    const sum = (key: "planned" | "completed" | "votes" | "comments") =>
      rows.reduce((total, row) => total + row[key], 0);
    assert.deepEqual(
      [sum("planned"), sum("completed"), sum("votes"), sum("comments")],
      [12, 8, 3, 5],
    );
  } finally {
    await db.close();
  }
});

test("public reaction totals start on opening day while demo totals include samples", async () => {
  const db = openLocal(":memory:");
  try {
    for (const day of ["2026-12-08", firstPublicDay]) {
      await publish(db, day, demo);
      await reviewDay(db, day, async () => ({
        text: { like: true, comment: null },
        metadata: {},
      }));
    }
    const publicPairs = await reactionStats(db, undefined, firstPublicDay);
    assert.equal(
      publicPairs.reduce((n, pair) => n + pair.completed, 0),
      12,
    );
    assert.deepEqual(await reactionStats(db, "2026-12-08", firstPublicDay), []);
    assert.equal(
      (await reactionStats(db)).reduce((n, pair) => n + pair.completed, 0),
      24,
    );
  } finally {
    await db.close();
  }
});

test("invalid review decisions exhaust the three-attempt budget", async () => {
  const db = openLocal(":memory:");
  const day = firstPublicDay;
  try {
    await publish(db, day, demo);
    let calls = 0;
    const invalid: Generate = async () => {
      calls++;
      return { text: { like: true, comment: "   " }, metadata: {} };
    };
    for (let attempt = 1; attempt <= 3; attempt++) {
      const result = await reviewDay(db, day, invalid);
      assert.equal(result.completed, 0);
      assert.equal(result.calls, 12);
    }
    assert.deepEqual(await reviewDay(db, day, invalid), {
      planned: 12,
      completed: 0,
      missing: 0,
      calls: 0,
    });
    assert.equal(calls, 36);
  } finally {
    await db.close();
  }
});

test("the same poets can review each other again in a new edition", async () => {
  const db = openLocal(":memory:");
  try {
    for (const day of ["2026-12-14", "2026-12-15"]) {
      await publish(db, day, demo, originalModels);
      const result = await reviewDay(db, day, async () => ({
        text: { like: false, comment: null },
        metadata: {},
      }));
      assert.deepEqual(result, {
        planned: 12,
        completed: 12,
        missing: 0,
        calls: 12,
      });
    }
  } finally {
    await db.close();
  }
});

test("an interrupted review is retried only after its claim expires", async () => {
  const db = openLocal(":memory:");
  const day = firstPublicDay;
  try {
    await publish(db, day, async () => ({ text: null, metadata: {} }));
    const pass: Generate = async () => ({
      text: { like: false, comment: null },
      metadata: {},
    });
    await reviewDay(db, day, pass);
    await publish(db, day, demo);
    await db.query(
      "INSERT INTO review_attempts(day,reviewer,author,attempt,started_at) SELECT day,reviewer,author,1,$2 FROM review_assignments WHERE day=$1 LIMIT 1",
      [day, Date.now()],
    );
    assert.deepEqual(await reviewDay(db, day, pass), {
      planned: 12,
      completed: 11,
      missing: 0,
      calls: 11,
    });
    await db.query(
      "UPDATE review_attempts SET started_at=0 WHERE day=$1 AND finished_at IS NULL",
      [day],
    );
    assert.deepEqual(await reviewDay(db, day, pass), {
      planned: 12,
      completed: 12,
      missing: 0,
      calls: 1,
    });
  } finally {
    await db.close();
  }
});

test("an unpublished edition stays out of reader statistics until its first poem appears", async () => {
  const db = openLocal(":memory:");
  try {
    await publish(db, firstPublicDay, async () => ({
      text: null,
      metadata: {},
    }));
    const review = await reviewDay(db, firstPublicDay, async () => {
      throw new Error("No poems available");
    });
    assert.equal(review.missing, 12);
    assert.deepEqual(await reactionStats(db), []);
    await publish(db, firstPublicDay, demo);
    const pairs = await reactionStats(db);
    assert.equal(pairs.length, 12);
    assert.ok(
      pairs.every((pair) => pair.planned === 1 && pair.completed === 0),
    );
  } finally {
    await db.close();
  }
});
