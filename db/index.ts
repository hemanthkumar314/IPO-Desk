import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "./schema";

let database: ReturnType<typeof createDatabase> | undefined;

function createDatabase() {
  const url = process.env.TURSO_DATABASE_URL;
  if (!url || (process.env.VERCEL && !/^(?:libsql|https):\/\//.test(url))) {
    throw new Error("Configure a remote TURSO_DATABASE_URL on Vercel.");
  }
  const client = createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN });
  return drizzle(client, { schema });
}

export function getDb() {
  return database ??= createDatabase();
}
