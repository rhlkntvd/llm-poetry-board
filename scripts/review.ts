import { dayStatus } from "../lib/status.ts";
import { openStore, mode } from "../lib/store.ts";
import { live } from "../lib/generate.ts";
import { pacificDay, type Generate } from "../lib/edition.ts";
import { reviewDay } from "../lib/review.ts";

const online = mode() === "live";
if (online && !process.env.OPENROUTER_API_KEY)
  throw new Error("Set OPENROUTER_API_KEY for live reviews");
const sample: Generate = async () => ({
  text: { like: true, comment: "Sample peer comment." },
  metadata: { source: "offline fixture" },
});
const db = openStore();
try {
  const day = process.argv[2] ?? pacificDay();
  const summary = await reviewDay(db, day, online ? live : sample);
  console.table(summary);
  if (summary.completed !== summary.planned) {
    const status = await dayStatus(db, day);
    if (status?.outstandingReviews.length)
      console.table(status.outstandingReviews);
    process.exitCode = 1;
  }
} finally {
  await db.close();
}
