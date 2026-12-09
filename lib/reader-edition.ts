import type { Edition } from "./edition.ts";
import { publishedEditions, type Store } from "./store.ts";

type ReaderEdition = Edition & { older: string | null; newer: string | null };

export async function readerEdition(db: Store, since: string, day?: string) {
  const [edition] = await db.query<ReaderEdition>(
    `SELECT current_edition.*,
       (SELECT MAX(day) FROM ${publishedEditions} WHERE day >= $1 AND day < current_edition.day) AS older,
       (SELECT MIN(day) FROM ${publishedEditions} WHERE day > current_edition.day) AS newer
     FROM (SELECT * FROM ${publishedEditions}
       WHERE day >= $1 ${day === undefined ? "" : "AND day = $2"}
       ORDER BY day DESC LIMIT 1) AS current_edition`,
    day === undefined ? [since] : [since, day],
  );
  return edition;
}
