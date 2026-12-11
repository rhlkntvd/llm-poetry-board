import { firstPublicDay } from "./lineup.ts";
import { timingSafeEqual } from "node:crypto";
import { pacificDay, publish } from "./edition.ts";
import { live } from "./generate.ts";
import { reviewDay } from "./review.ts";
import { openStore } from "./store.ts";

const lastScheduledDay = "2027-03-12";

export async function handleCron(
  request: Request,
  job: string,
  { now = new Date(), connect = openStore, generate = live } = {},
) {
  const secret = process.env.CRON_SECRET;
  const supplied = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from("Bearer " + secret);
  if (
    !secret ||
    supplied.length !== expected.length ||
    !timingSafeEqual(supplied, expected)
  )
    return Response.json({ error: "Unauthorized" }, { status: 401 });

  const publication = job === "publish" || job === "recover-poems";
  if (!publication && job !== "review" && job !== "recover-reviews")
    return Response.json({ error: "Unknown job" }, { status: 404 });

  const day = pacificDay(now);
  const weekday = new Date(day + "T12:00:00Z").getUTCDay();
  if (
    day < firstPublicDay ||
    day > lastScheduledDay ||
    weekday === 0 ||
    weekday === 6
  )
    return Response.json({ day, job, skipped: true });

  if (
    process.env.BOARD_MODE !== "live" ||
    !process.env.OPENROUTER_API_KEY ||
    !process.env.DATABASE_URL
  )
    return Response.json(
      { error: "Live jobs are not configured" },
      { status: 503 },
    );

  try {
    const db = connect();
    try {
      if (publication) {
        const rows = await publish(db, day, generate);
        const published = rows.filter((row) => row.published).length;
        return Response.json(
          { day, job, published, planned: rows.length },
          { status: published === rows.length ? 200 : 503 },
        );
      }
      const result = await reviewDay(db, day, generate);
      return Response.json(
        { day, job, ...result },
        { status: result.completed === result.planned ? 200 : 503 },
      );
    } finally {
      await db.close();
    }
  } catch {
    return Response.json(
      { day, job, error: "Edition job failed" },
      { status: 500 },
    );
  }
}
