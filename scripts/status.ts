import { pacificDay } from "../lib/edition.ts";
import { dayStatus } from "../lib/status.ts";
import { openStore } from "../lib/store.ts";

const day = process.argv[2] ?? pacificDay();
const db = openStore(true);
try {
  const status = await dayStatus(db, day);
  if (!status) {
    console.log("No edition for " + day);
  } else {
    console.log(
      day,
      "· poems",
      status.poems + "/" + status.expected,
      "· reviews",
      status.planned ? status.completed + "/" + status.planned : "not planned",
    );
    if (status.outstandingPoems.length) console.table(status.outstandingPoems);
    if (status.outstandingReviews.length)
      console.table(status.outstandingReviews);
    const { reported, successful, knownUsd } = status.cost;
    console.log(
      `Recorded cost for ${reported}/${successful} successful calls: ${reported ? "$" + knownUsd.toFixed(8) : "unknown"}. Failed attempts excluded.`,
    );
  }
} finally {
  await db.close();
}
