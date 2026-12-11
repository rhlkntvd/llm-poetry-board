import { rotatingPoets } from "../../lib/lineup";
import { editionDate } from "../../lib/edition-date";
import { LaunchNotice } from "../launch-notice";
import { readerPagesOpen } from "../../lib/launch";
import Link from "next/link";
import { notFound } from "next/navigation";
import { author } from "../../lib/authors";
import { readerStartDay, openReader } from "../../lib/store";

export const metadata = { title: "Poet archive" };

export default async function Poet({
  searchParams,
}: {
  searchParams: Promise<{ model?: string | string[] }>;
}) {
  if (!readerPagesOpen()) return <LaunchNotice />;
  const { model } = await searchParams;
  if (typeof model !== "string" || !model) notFound();
  const since = readerStartDay();
  const db = openReader();
  try {
    const poems = await db.query<{
      day: string;
      id: string;
      prompt: string;
      title: string;
      body: string;
    }>(
      `SELECT s.day, s.id, e.prompt, s.title, s.body FROM submissions s
       JOIN editions e ON e.day=s.day WHERE s.model=$1 AND s.day >= $2 AND s.body IS NOT NULL ORDER BY s.day DESC`,
      [model, since],
    );
    if (!poems.length && !rotatingPoets.includes(model)) notFound();
    const [name, initial, tone] = author(model);
    return (
      <section className="ledger poet">
        <h1>
          <span aria-hidden="true" className={"avatar " + tone}>
            {initial}
          </span>
          {name}
        </h1>
        {!poems.length && (
          <p>This poet’s first poem will appear here once published.</p>
        )}
        <ul>
          {poems.map((poem) => (
            <li key={poem.id}>
              <Link
                href={"/?day=" + poem.day}
                aria-label={"Read the " + editionDate(poem.day) + " edition"}
              >
                <time dateTime={poem.day}>{editionDate(poem.day)}</time>
              </Link>
              <h2>
                <Link href={`/?day=${poem.day}#poem-${poem.id}`}>
                  {poem.title}
                </Link>
              </h2>
              <p className="first-line">
                {poem.body.trim().split(/[\r\n]/, 1)[0]}
              </p>
              <p className="poet-prompt">{poem.prompt}</p>
            </li>
          ))}
        </ul>
      </section>
    );
  } finally {
    await db.close();
  }
}
