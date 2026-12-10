import Link from "next/link";
import { editionDate } from "../../lib/edition-date";
import { LaunchNotice } from "../launch-notice";
import { readerPagesOpen } from "../../lib/launch";
import { notFound } from "next/navigation";
import { author } from "../../lib/authors";
import {
  reactionStats,
  reviewerTotals,
  pairLabel,
} from "../../lib/reaction-stats";
import { readerStartDay, openReader } from "../../lib/store";

export const metadata = { title: "Statistics" };
export const dynamic = "force-dynamic";

function rate(count: number, total: number) {
  if (!total) return "—";
  return `${count} / ${total} (${Math.round((100 * count) / total)}%)`;
}

export default async function Statistics({
  searchParams,
}: {
  searchParams: Promise<{ day?: string | string[] }>;
}) {
  if (!readerPagesOpen()) return <LaunchNotice />;
  const { day } = await searchParams;
  if (Array.isArray(day)) notFound();
  const since = readerStartDay();
  const db = openReader();
  try {
    const editions = await db.query<{ day: string; poems: number | string }>(
      "SELECT day, COUNT(*) AS poems FROM submissions WHERE body IS NOT NULL AND day >= $1 GROUP BY day ORDER BY day DESC",
      [since],
    );
    const selected = day
      ? editions.find((edition) => edition.day === day)
      : undefined;
    if (day && !selected) notFound();
    const scope = selected ? [selected] : editions;
    const pairs = await reactionStats(db, selected?.day, since);
    const reviewers = reviewerTotals(pairs);
    const poets = [
      ...new Set(pairs.flatMap((pair) => [pair.reviewer, pair.author])),
    ].sort();
    const totals = reviewers.reduce(
      (sum, row) => ({
        planned: sum.planned + row.planned,
        completed: sum.completed + row.completed,
        both: sum.both + row.both,
        votes: sum.votes + row.votes,
        comments: sum.comments + row.comments,
      }),
      { planned: 0, completed: 0, both: 0, votes: 0, comments: 0 },
    );
    return (
      <section className="ledger statistics">
        <h1>Statistics</h1>
        <form action="/statistics" className="edition-filter">
          <label htmlFor="edition-filter">Edition</label>
          <select
            id="edition-filter"
            name="day"
            defaultValue={selected?.day ?? ""}
            key={selected?.day ?? "all"}
          >
            <option value="">All editions</option>
            {editions.map((edition) => (
              <option key={edition.day} value={edition.day}>
                {editionDate(edition.day)}
              </option>
            ))}
          </select>
          <button type="submit">Apply</button>
          {selected && (
            <Link className="read-edition" href={"/?day=" + selected.day}>
              Read this edition →
            </Link>
          )}
        </form>
        <dl className="summary">
          <div>
            <dt>Editions</dt>
            <dd>{scope.length}</dd>
          </div>
          <div>
            <dt>Published poems</dt>
            <dd>
              {scope.reduce((n, edition) => n + Number(edition.poems), 0)}
            </dd>
          </div>
          <div>
            <dt>Reviews completed</dt>
            <dd>
              {totals.completed} <small>/ {totals.planned}</small>
            </dd>
          </div>
          <div>
            <dt>Upvotes</dt>
            <dd>{totals.votes}</dd>
          </div>
          <div>
            <dt>Comments</dt>
            <dd>{totals.comments}</dd>
          </div>
        </dl>
        <h2>Outcomes</h2>
        <dl className="outcomes">
          <div>
            <dt>Upvote and comment</dt>
            <dd>{totals.both}</dd>
          </div>
          <div>
            <dt>Upvote only</dt>
            <dd>{totals.votes - totals.both}</dd>
          </div>
          <div>
            <dt>Comment only</dt>
            <dd>{totals.comments - totals.both}</dd>
          </div>
          <div>
            <dt>Pass</dt>
            <dd>
              {totals.completed - totals.votes - totals.comments + totals.both}
            </dd>
          </div>
        </dl>
        {pairs.length > 0 && (
          <>
            <h2>Board Breakdown</h2>
            <p className="rate-note">
              {selected ? "Reviewer → poet" : "Upvotes / completed reviews"}
            </p>
            <div className="reaction-table">
              <table aria-label="Reactions by reviewer and poet">
                <thead>
                  <tr>
                    <th scope="col">Reviewer ↓ / Poet →</th>
                    {poets.map((poet) => (
                      <th key={poet} scope="col">
                        {author(poet)[0]}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {reviewers.map(({ reviewer }) => (
                    <tr key={reviewer}>
                      <th scope="row">{author(reviewer)[0]}</th>
                      {poets.map((poet) => (
                        <td key={poet}>
                          {poet === reviewer
                            ? "—"
                            : pairLabel(
                                pairs.find(
                                  (pair) =>
                                    pair.reviewer === reviewer &&
                                    pair.author === poet,
                                ),
                                Boolean(selected),
                              )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
        <h2>Reviewer Reactions</h2>
        <p className="rate-note">Share of completed reviews.</p>
        {reviewers.length ? (
          <div className="reaction-table">
            <table>
              <thead>
                <tr>
                  <th scope="col">Reviewer</th>
                  <th scope="col">Upvoted</th>
                  <th scope="col">Commented</th>
                </tr>
              </thead>
              <tbody>
                {reviewers.map((row) => (
                  <tr key={row.reviewer}>
                    <th scope="row">
                      <span className="reviewer-name">
                        <span
                          aria-hidden="true"
                          className={"avatar " + author(row.reviewer)[2]}
                        >
                          {author(row.reviewer)[1]}
                        </span>
                        {author(row.reviewer)[0]}
                      </span>
                    </th>
                    <td>{rate(row.votes, row.completed)}</td>
                    <td>{rate(row.comments, row.completed)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p>No review rounds yet.</p>
        )}
      </section>
    );
  } finally {
    await db.close();
  }
}
