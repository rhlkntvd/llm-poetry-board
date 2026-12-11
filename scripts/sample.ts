import { sampleLineup } from "../lib/lineup.ts";
import { mkdirSync } from "node:fs";
import { pacificDay, publish } from "../lib/edition.ts";
import { live } from "../lib/generate.ts";
import { reviewDay } from "../lib/review.ts";
import { dayStatus } from "../lib/status.ts";
import { openLocal } from "../lib/store.ts";

if (!process.env.OPENROUTER_API_KEY)
  throw new Error("Set OPENROUTER_API_KEY for the sample run");
const day = process.argv[2] ?? pacificDay();
const lineup = sampleLineup(day);
mkdirSync(".data", { recursive: true });
const db = openLocal(".data/demo.sqlite");
try {
  const [existing] = await db.query<{ config: string }>(
    "SELECT config FROM editions WHERE day=$1",
    [day],
  );
  if (
    existing &&
    JSON.stringify(JSON.parse(existing.config).models) !==
      JSON.stringify(lineup)
  )
    throw new Error(
      "A different lineup already owns this local edition. Choose another weekday.",
    );
  const poems = await publish(db, day, live, lineup);
  console.table(poems);
  if (poems.some((row) => !row.published)) process.exitCode = 1;
  else {
    const reviews = await reviewDay(db, day, live);
    console.table(reviews);
    if (reviews.completed !== reviews.planned) {
      const status = await dayStatus(db, day);
      if (status?.outstandingReviews.length)
        console.table(status.outstandingReviews);
      process.exitCode = 1;
    }
  }
} finally {
  await db.close();
}
