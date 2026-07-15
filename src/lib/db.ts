import { drizzle as drizzleNeon } from "drizzle-orm/neon-http";
import { drizzle as drizzlePostgres } from "drizzle-orm/postgres-js";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { neon } from "@neondatabase/serverless";
import postgres from "postgres";
import * as schema from "@/db/schema";
import { getRuntimeConfig } from "./config";

let database: PostgresJsDatabase<typeof schema> | null | undefined;

export function createDatabase(): PostgresJsDatabase<typeof schema> | null {
  const config=getRuntimeConfig();
  if(!config.DATABASE_URL) return null;
  if(config.DATABASE_DRIVER==="neon") {
    return drizzleNeon(neon(config.DATABASE_URL), { schema }) as unknown as PostgresJsDatabase<typeof schema>;
  }
  const client=postgres(config.DATABASE_URL,{max:5,prepare:false});
  return drizzlePostgres(client,{schema});
}

export function getDatabase() {
  if (database === undefined) database = createDatabase();
  return database;
}
