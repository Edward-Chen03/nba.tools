import { createClient, type Client, type InArgs } from "@libsql/client";

let client: Client | undefined;

/** Turso in production, a local SQLite file otherwise. Same driver, same SQL. */
export function db(): Client {
  if (!client) {
    const url = process.env.TURSO_DATABASE_URL;
    if (!url && (process.env.VERCEL || process.env.CI)) {
      throw new Error("TURSO_DATABASE_URL is not set. Add it to the environment variables or secrets of this host.");
    }
    client = createClient({
      url: url || "file:data/nba.db",
      authToken: process.env.TURSO_AUTH_TOKEN || undefined,
    });
  }
  return client;
}

/** Runs a query and returns plain objects (safe to pass to client components and the cache). */
export async function query<T>(sql: string, args: InArgs = []): Promise<T[]> {
  const result = await db().execute({ sql, args });
  return result.rows.map(
    (row) => Object.fromEntries(result.columns.map((c, i) => [c, row[i]])) as T,
  );
}
