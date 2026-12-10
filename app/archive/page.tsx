import { editionDate } from "../../lib/edition-date";
import { LaunchNotice } from "../launch-notice";
import { readerPagesOpen } from "../../lib/launch";
import Link from "next/link";
import { readerStartDay, openReader, publishedEditions } from "../../lib/store";

export const metadata = { title: "Archive" };
export const dynamic = "force-dynamic";
const monthFormat = new Intl.DateTimeFormat("en-US", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const monthFormatShort = new Intl.DateTimeFormat("en-US", {
  month: "short",
  timeZone: "UTC",
});
const dayFormat = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  timeZone: "UTC",
});

export default async function Archive({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  if (!readerPagesOpen()) return <LaunchNotice />;
  const { q } = await searchParams;
  const search = typeof q === "string" ? q.trim() : "";
  const pattern = "%" + search.replace(/[!%_]/g, "!$&") + "%";
  const since = readerStartDay();
  const db = openReader();
  try {
    const days = await db.query<{ day: string; prompt: string }>(
      `SELECT day,prompt FROM ${publishedEditions} WHERE day >= $1 ${search ? "AND LOWER(prompt) LIKE LOWER($2) ESCAPE '!'" : ""} ORDER BY day DESC`,
      search ? [since, pattern] : [since],
    );
    const matches = search
      ? await db.query<{ day: string; id: string; title: string }>(
          "SELECT day,id,title FROM submissions WHERE body IS NOT NULL AND day >= $2 AND LOWER(title) LIKE LOWER($1) ESCAPE '!' ORDER BY day DESC,title",
          [pattern, since],
        )
      : [];
    const months = Map.groupBy(days, (edition) => edition.day.slice(0, 7));
    return (
      <div className="archive ledger">
        <h1>Edition Archive</h1>
        <form action="/archive" role="search" className="archive-search">
          <label htmlFor="archive-query">Search prompts and poem titles</label>
          <input
            type="search"
            enterKeyHint="search"
            name="q"
            id="archive-query"
            defaultValue={search}
            key={search}
          />
          <button>Search</button>
        </form>
        {search && (
          <Link className="clear-search" href="/archive">
            Clear search
          </Link>
        )}
        {!days.length && !matches.length && (
          <p>
            {search
              ? "No matching editions or poems."
              : "No editions published yet."}
          </p>
        )}
        {matches.length > 0 && (
          <section>
            <h2>Poems</h2>
            <ul>
              {matches.map((poem) => (
                <li key={poem.id}>
                  <Link href={`/?day=${poem.day}#poem-${poem.id}`}>
                    <time
                      dateTime={poem.day}
                      aria-label={editionDate(poem.day)}
                    >
                      <b>{poem.day.slice(-2)}</b>
                      {monthFormatShort.format(
                        new Date(poem.day + "T12:00:00Z"),
                      )}
                    </time>
                    <strong>{poem.title}</strong>
                    <span aria-hidden="true">↗</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
        {Array.from(months, ([month, editions]) => (
          <section key={month}>
            <h2>{monthFormat.format(new Date(month + "-01T12:00:00Z"))}</h2>
            <ul>
              {editions.map(({ day, prompt }) => (
                <li key={day}>
                  <Link href={"/?day=" + day}>
                    <time dateTime={day} aria-label={editionDate(day)}>
                      <b>{day.slice(-2)}</b>
                      {dayFormat.format(new Date(day + "T12:00:00Z"))}
                    </time>
                    <strong>{prompt}</strong>
                    <span className="edition-arrow" aria-hidden="true">
                      ↗
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    );
  } finally {
    await db.close();
  }
}
