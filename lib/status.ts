import type { Store } from "./store.ts";

type Submission = {
  model: string;
  published: number;
  attempts: number;
  claimed_at: number | string | null;
  error: string | null;
  metadata: string | null;
};
type Review = {
  reviewer: string;
  author: string;
  attempt: number | null;
  started_at: number | string | null;
  finished_at: number | string | null;
  liked: number | null;
  error: string | null;
  metadata: string | null;
};

function progress(
  attempts: number,
  claim: number | string | null,
  now: number,
) {
  if (claim !== null && Number(claim) > now - 120000) return "in progress";
  if (attempts >= 3) return "attempts exhausted";
  return attempts ? "ready to retry" : "pending";
}

function costCoverage(metadata: (string | null)[]) {
  let knownUsd = 0;
  let reported = 0;
  for (const entry of metadata) {
    const cost = entry && JSON.parse(entry)?.usage?.cost;
    if (typeof cost === "number" && Number.isFinite(cost) && cost >= 0) {
      reported++;
      knownUsd += cost;
    }
  }
  return { successful: metadata.length, reported, knownUsd };
}

export async function dayStatus(db: Store, day: string, now = Date.now()) {
  const [edition] = await db.query<{ config: string }>(
    "SELECT config FROM editions WHERE day=$1",
    [day],
  );
  if (!edition) return null;
  const models: string[] = JSON.parse(edition.config).models;
  const poems = await db.query<Submission>(
    `SELECT model, CASE WHEN body IS NULL THEN 0 ELSE 1 END AS published,
    attempts, claimed_at, error, metadata FROM submissions WHERE day=$1`,
    [day],
  );
  const published = poems.filter((p) => p.published);
  const outstandingPoems = models
    .filter((model) => !published.some((p) => p.model === model))
    .map((model) => {
      const row = poems.find((p) => p.model === model);
      const attempts = row?.attempts ?? 0;
      return {
        model,
        state: progress(attempts, row?.claimed_at ?? null, now),
        attempts,
        remaining: Math.max(0, 3 - attempts),
        error: row?.error ?? null,
      };
    });
  const reviews = await db.query<Review>(
    `SELECT a.reviewer,a.author,r.attempt,r.started_at,r.finished_at,r.liked,r.metadata,
    (SELECT e.error FROM review_attempts e WHERE e.day=a.day AND e.reviewer=a.reviewer AND e.author=a.author
      AND e.error IS NOT NULL ORDER BY e.attempt DESC LIMIT 1) AS error
    FROM review_assignments a LEFT JOIN review_attempts r ON r.day=a.day AND r.author=a.author AND r.reviewer=a.reviewer
      AND r.attempt=(SELECT MAX(t.attempt) FROM review_attempts t WHERE t.day=a.day AND t.author=a.author AND t.reviewer=a.reviewer)
    WHERE a.day=$1 ORDER BY a.position`,
    [day],
  );
  const completed = reviews.filter((r) => r.liked !== null);
  const outstandingReviews = reviews
    .filter((r) => r.liked === null)
    .map((r) => {
      const attempts = r.attempt ?? 0;
      const state = published.some((p) => p.model === r.author)
        ? progress(attempts, r.finished_at === null ? r.started_at : null, now)
        : "waiting for poem";
      return {
        reviewer: r.reviewer,
        author: r.author,
        state,
        attempts,
        remaining: Math.max(0, 3 - attempts),
        error: r.error,
      };
    });
  return {
    poems: published.length,
    expected: models.length,
    planned: reviews.length,
    completed: completed.length,
    outstandingPoems,
    outstandingReviews,
    cost: costCoverage([...published, ...completed].map((row) => row.metadata)),
  };
}
