import { publishedEditions, type Store } from "./store.ts";

export async function reactionStats(db: Store, day?: string, since = "") {
  const rows = await db.query<{
    reviewer: string;
    author: string;
    planned: string | number;
    completed: string | number;
    votes: string | number;
    comments: string | number;
    both: string | number;
  }>(
    `SELECT a.reviewer, a.author, COUNT(*) AS planned, COUNT(r.liked) AS completed,
      COALESCE(SUM(r.liked), 0) AS votes, COUNT(r.comment) AS comments, COUNT(CASE WHEN r.liked=1 THEN r.comment END) AS both
     FROM review_assignments a
     JOIN ${publishedEditions} ON published_editions.day=a.day
     LEFT JOIN review_attempts r
       ON r.day=a.day AND r.author=a.author AND r.reviewer=a.reviewer AND r.liked IS NOT NULL
     WHERE a.day >= $1 ${day ? "AND a.day=$2" : ""}
     GROUP BY a.reviewer, a.author ORDER BY a.reviewer, a.author`,
    day ? [since, day] : [since],
  );
  return rows.map((row) => ({
    reviewer: row.reviewer,
    author: row.author,
    planned: Number(row.planned),
    completed: Number(row.completed),
    votes: Number(row.votes),
    comments: Number(row.comments),
    both: Number(row.both),
  }));
}

export type ReactionPair = Awaited<ReturnType<typeof reactionStats>>[number];

export function reviewerTotals(pairs: ReactionPair[]) {
  const totals = new Map<string, Omit<ReactionPair, "author">>();
  for (const { author, reviewer, ...counts } of pairs) {
    const total = totals.get(reviewer);
    if (!total) totals.set(reviewer, { reviewer, ...counts });
    else {
      total.planned += counts.planned;
      total.completed += counts.completed;
      total.votes += counts.votes;
      total.comments += counts.comments;
      total.both += counts.both;
    }
  }
  return Array.from(totals.values());
}

export function pairLabel(
  pair: ReactionPair | undefined,
  singleEdition: boolean,
) {
  if (!pair) return "Unassigned";
  if (!pair.completed) return "Pending";
  if (!singleEdition) return `${pair.votes} / ${pair.completed}`;
  if (pair.both) return "Upvote + comment";
  if (pair.votes) return "Upvote";
  if (pair.comments) return "Comment";
  return "Pass";
}
