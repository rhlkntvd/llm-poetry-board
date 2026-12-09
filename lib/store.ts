import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { firstPublicDay } from "./lineup.ts";
import postgres from "postgres";

export type Param = string | number | null;
export interface Store {
  query<T>(statement: string, params?: Param[]): Promise<T[]>;
  close(): Promise<void>;
}
export const publishedEditions = `(SELECT e.* FROM editions e
  WHERE EXISTS (SELECT 1 FROM submissions s WHERE s.day = e.day AND s.body IS NOT NULL)) AS published_editions`;
export function readerStartDay() {
  return mode() === "live" ? firstPublicDay : "";
}

export const schema = () =>
  ["0001_publication.sql", "0002_reviews.sql"]
    .map((file) =>
      readFileSync(join(process.cwd(), "migrations", file), "utf8"),
    )
    .join("\n");
export function mode() {
  const value = process.env.BOARD_MODE || "demo";
  if (value !== "demo" && value !== "live")
    throw new Error("BOARD_MODE must be demo or live");
  return value;
}
export function openLocal(path: string, readOnly = false): Store {
  const db = new DatabaseSync(path, { readOnly });
  db.exec("PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;");
  if (!readOnly) db.exec(schema());
  return {
    async query<T>(statement: string, params: Param[] = []) {
      const ordered: Param[] = [];
      const sql = statement.replace(/\$(\d+)/g, (_, index) => {
        ordered.push(params[Number(index) - 1]);
        return "?";
      });
      return db.prepare(sql).all(...ordered) as T[];
    },
    async close() {
      db.close();
    },
  };
}
export function openStore(readOnly = false): Store {
  if (mode() === "demo") {
    if (!readOnly) mkdirSync(".data", { recursive: true });
    return openLocal(".data/demo.sqlite", readOnly);
  }
  return openPostgres(readOnly, false);
}

function openPostgres(readOnly: boolean, shared: boolean): Store {
  if (!process.env.DATABASE_URL)
    throw new Error("Set DATABASE_URL for live mode");
  const sql = postgres(process.env.DATABASE_URL, {
    ssl: "require",
    max: shared ? 4 : 1,
    idle_timeout: shared ? 30 : undefined,
    prepare: false,
    connection: readOnly ? { default_transaction_read_only: true } : {},
  });
  return {
    async query<T>(statement: string, params: Param[] = []) {
      return (await sql.unsafe(statement, params)) as unknown as T[];
    },
    async close() {
      await sql.end();
    },
  };
}

// Reader requests share a small read-only pool within each warm server process.
// Cron jobs and CLI scripts continue to own and close their own connections.
let sharedReader: Store | undefined;
export function openReader(): Store {
  if (mode() === "demo") return openStore();
  if (!sharedReader) {
    const pool = openPostgres(true, true);
    sharedReader = { query: pool.query, close: async () => {} };
  }
  return sharedReader;
}
