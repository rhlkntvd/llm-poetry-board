import assert from "node:assert/strict";
import test from "node:test";
import { readerPagesOpen } from "../lib/launch.ts";

test("production reader pages open only with an explicit launch flag", (t) => {
  const original = process.env;
  process.env = { ...original, NODE_ENV: "production", VERCEL: "1" };
  t.after(() => {
    process.env = original;
  });

  delete process.env.BOARD_PUBLIC;
  assert.equal(readerPagesOpen(), false);
  for (const value of ["false", "0", "TRUE", ""]) {
    process.env.BOARD_PUBLIC = value;
    assert.equal(readerPagesOpen(), false);
  }
  process.env.BOARD_PUBLIC = "true";
  assert.equal(readerPagesOpen(), true);
});
