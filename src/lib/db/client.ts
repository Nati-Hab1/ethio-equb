/**
 * Database client.
 *
 * - With `DATABASE_URL` (Neon or any Postgres): node-postgres pool. We use `pg`
 *   rather than the Neon HTTP driver because Equb settlement relies on
 *   interactive transactions (`db.transaction`) which the HTTP driver lacks.
 * - Tests call `setTestDatabase()` with an in-memory PGlite instance
 *   (real Postgres semantics, constraints and migrations, no network).
 */
import "server-only";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

export type Database = NodePgDatabase<typeof schema>;

declare global {
  // Reuse one pool across hot reloads / Fluid Compute invocations.
  var __equbDb: Database | undefined;
}

export function getDb(): Database {
  if (globalThis.__equbDb) return globalThis.__equbDb;
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "DATABASE_URL is not set. Copy .env.example to .env.local and add your Neon connection string.",
    );
  }
  // DATABASE_POOL_MAX=1 is required for the local PGlite dev server (single-connection database).
  const pool = new Pool({
    connectionString: url,
    max: Number(process.env.DATABASE_POOL_MAX ?? 5),
    // Neon closes idle connections; recycle ours first and keep sockets alive so
    // the pool never hands out a dead connection (seen as ETIMEDOUT).
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 15_000,
    keepAlive: true,
  });
  pool.on("error", (err) => console.error("[db] idle client error", err.message));
  globalThis.__equbDb = drizzle(pool, { schema });
  return globalThis.__equbDb;
}

/** Test hook: inject a PGlite-backed drizzle instance (structurally compatible). */
export function setTestDatabase(db: unknown) {
  globalThis.__equbDb = db as Database;
}

export { schema };
