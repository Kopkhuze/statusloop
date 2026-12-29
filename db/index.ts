import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import * as schema from "./schema";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error(
    "DATABASE_URL is not set. Copy .env.example to .env and start the local database with `docker compose up -d`.",
  );
}

// Reuse one connection pool across hot reloads in development, so each
// reload doesn't open a new pool.
const globalForDb = globalThis as unknown as {
  postgresClient?: postgres.Sql;
};

export const client = globalForDb.postgresClient ?? postgres(databaseUrl);
if (process.env.NODE_ENV !== "production") {
  globalForDb.postgresClient = client;
}

export const db = drizzle({ client, schema });
