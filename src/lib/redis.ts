import { Redis } from "@upstash/redis";

// Upstash Redis (HANDOFF section 2): short-lived state every server process must share — rate limits, the phone slip
// links, the checkout waiting room. Needs UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN in .env.local (Upstash
// console → the database → REST API). Without them, or while Upstash can't be reached, the same calls fall back to
// this process's memory: fine on one machine for `npm run dev`, but each process then counts on its own and a
// restart forgets. Server only.

let client: Redis | null | undefined;

/** The Upstash client, or null when it isn't set up */
export function getRedis(): Redis | null {
  if (client !== undefined) return client;
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  client = url && token ? new Redis({ url, token, automaticDeserialization: false }) : null;
  return client;
}

/** Whether Redis is configured (the health of the connection is another matter) */
export const redisReady = () => getRedis() !== null;

/** Every key this site writes starts with this, so one Upstash database can be shared with other projects */
export const KEY_PREFIX = "jointix:";

let warned = 0;
/** Runs a Redis call; on failure logs (at most once a minute) and answers null so the caller uses memory instead */
export async function tryRedis<T>(run: (redis: Redis) => Promise<T>): Promise<T | null> {
  const redis = getRedis();
  if (!redis) return null;
  try {
    return await run(redis);
  } catch (error) {
    if (Date.now() - warned > 60_000) {
      warned = Date.now();
      console.error("[redis] call failed, using memory for now", error);
    }
    return null;
  }
}

/* ─────────────── A small key → value store with an expiry ─────────────── */

type Entry = { value: string; expires: number };
const g = globalThis as unknown as { jointixMemoryKv?: Map<string, Entry> };
const memory = (g.jointixMemoryKv ??= new Map());

function memoryGet(key: string): string | null {
  const entry = memory.get(key);
  if (!entry) return null;
  if (entry.expires <= Date.now()) {
    memory.delete(key);
    return null;
  }
  return entry.value;
}

function sweep() {
  if (memory.size < 10_000) return;
  const now = Date.now();
  for (const [key, entry] of memory) if (entry.expires <= now) memory.delete(key);
  if (memory.size >= 10_000) memory.clear(); // still full: a flood, not real use
}

/** Stores a value for ttlMs */
export async function kvSet(key: string, value: string, ttlMs: number): Promise<void> {
  const done = await tryRedis((r) => r.set(KEY_PREFIX + key, value, { px: ttlMs }));
  if (done !== null) return;
  sweep();
  memory.set(key, { value, expires: Date.now() + ttlMs });
}

/** The value, or null when missing or expired */
export async function kvGet(key: string): Promise<string | null> {
  if (redisReady()) {
    const value = await tryRedis((r) => r.get<string>(KEY_PREFIX + key));
    // null from Redis is "missing"; only a failed call (tryRedis's null with the client set) falls to memory, and the
    // memory copy then only exists if it was written while Redis was down
    if (value !== null) return value;
  }
  return memoryGet(key);
}

/** Removes the key; true if it was there. Atomic in Redis, so two callers can't both "take" the same key */
export async function kvTake(key: string): Promise<boolean> {
  const removed = await tryRedis((r) => r.del(KEY_PREFIX + key));
  if (removed !== null && removed > 0) return true;
  const had = memoryGet(key) !== null;
  memory.delete(key);
  return had;
}
