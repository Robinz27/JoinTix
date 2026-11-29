import { neon } from "@neondatabase/serverless";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";

function createDb() {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is not set");
  }
  return drizzle({ client: neon(process.env.DATABASE_URL), schema });
}

let instance: ReturnType<typeof createDb> | undefined;

// Created lazily so `next build` works without database credentials.
export function getDb() {
  instance ??= createDb();
  return instance;
}

/** Whether the database answers a trivial query, and why not if it doesn't. */
/**
 * Whether the database answers. The reason it doesn't goes to the server log only: a driver's message can name the
 * database host or user, and the answer is shown to every visitor (the home page dot, /api/health)
 */
export async function checkConnection(): Promise<{ ok: boolean }> {
  try {
    await getDb().execute(sql`select 1`);
    return { ok: true };
  } catch (error) {
    console.error("[db] connection check failed", error);
    return { ok: false };
  }
}
