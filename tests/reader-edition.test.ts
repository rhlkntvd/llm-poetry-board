import assert from "node:assert/strict";
import test from "node:test";
import { publish } from "../lib/edition.ts";
import { demo } from "../lib/generate.ts";
import { firstPublicDay } from "../lib/lineup.ts";
import { readerEdition } from "../lib/reader-edition.ts";
import { openLocal } from "../lib/store.ts";

test("reader navigation skips prelaunch and unpublished editions", async () => {
  const db = openLocal(":memory:");
  try {
    for (const day of ["2026-12-08", firstPublicDay, "2026-12-16"])
      await publish(db, day, demo);
    await publish(db, "2026-12-15", async () => ({ text: null, metadata: {} }));
    const first = await readerEdition(db, firstPublicDay, firstPublicDay);
    assert.equal(first?.older, null);
    assert.equal(first?.newer, "2026-12-16");
    const latest = await readerEdition(db, firstPublicDay);
    assert.equal(latest?.day, "2026-12-16");
    assert.equal(latest?.older, firstPublicDay);
    assert.equal(latest?.newer, null);
    assert.equal(
      await readerEdition(db, firstPublicDay, "2026-12-08"),
      undefined,
    );
    assert.equal(
      await readerEdition(db, firstPublicDay, "2026-12-15"),
      undefined,
    );
    assert.equal(
      (await readerEdition(db, "", firstPublicDay))?.older,
      "2026-12-08",
    );
  } finally {
    await db.close();
  }
});

test("the public feed stays empty before the first successful launch poem", async () => {
  const db = openLocal(":memory:");
  try {
    await publish(db, "2026-12-08", demo);
    await publish(db, firstPublicDay, async () => ({
      text: null,
      metadata: {},
    }));
    assert.equal(await readerEdition(db, firstPublicDay), undefined);
    assert.equal((await readerEdition(db, ""))?.day, "2026-12-08");

    await publish(db, firstPublicDay, async (model, prompt, settings) =>
      model === settings.models[0]
        ? demo(model, prompt, settings)
        : { text: null, metadata: {} },
    );
    const edition = await readerEdition(db, firstPublicDay);
    assert.equal(edition?.day, firstPublicDay);
    assert.equal(edition?.older, null);
  } finally {
    await db.close();
  }
});
