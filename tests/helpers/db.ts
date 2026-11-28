/**
 * Spins up an in-memory PGlite (WASM Postgres) database, applies the real
 * Drizzle migrations from ./drizzle, and injects it as the app database.
 * Integration tests therefore exercise real SQL constraints and transactions.
 */
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { setTestDatabase } from "@/lib/db/client";
import * as schema from "@/lib/db/schema";

export async function createTestDb() {
  const client = new PGlite();
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: "./drizzle" });
  setTestDatabase(db);
  return db;
}

let counter = 0;
export async function createUser(db: Awaited<ReturnType<typeof createTestDb>>, name = `User ${++counter}`) {
  const [u] = await db
    .insert(schema.users)
    .values({ clerkUserId: `test_${counter}_${Math.random().toString(36).slice(2)}`, fullName: name, email: `${name.replace(/\s/g, "").toLowerCase()}@example.test` })
    .returning();
  return u;
}
