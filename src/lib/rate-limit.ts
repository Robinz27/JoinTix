import { createHash } from "node:crypto";
import { KEY_PREFIX, tryRedis } from "@/lib/redis";

// How often one visitor may do something costly or guessable: sign in, ask for a reset email, sign up, search, try to
// get into a checkout. Counted in Upstash Redis so every server process shares the count (lib/redis.ts); while Redis
// isn't set up or can't be reached, in this process's memory. Server only.

export { clientIp } from "@/lib/client-ip";

/** INCR and, on the first try of a window, its expiry, in one step: a crash between the two can't leave a key that never expires */
const HIT = `local n = redis.call('INCR', KEYS[1])
if n == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
return n`;

type Window = { start: number; count: number };

/**
 * A counter of tries per key in fixed windows (reset by the first try after one ends). Keys are hashed before they
 * reach Redis, so an email address used as a key isn't stored there in the clear
 */
export function rateLimiter({ name, windowMs, max }: { name: string; windowMs: number; max: number }) {
  const memory = new Map<string, Window>();
  const redisKey = (key: string) => `${KEY_PREFIX}rl:${name}:${createHash("sha256").update(key).digest("base64url").slice(0, 22)}`;

  const memoryHit = (key: string) => {
    const now = Date.now();
    const entry = memory.get(key);
    if (!entry || now - entry.start > windowMs) {
      if (memory.size > 50_000) memory.clear(); // a flood of keys can't grow this without bound
      memory.set(key, { start: now, count: 1 });
      return 1;
    }
    return ++entry.count;
  };

  return {
    /** Counts one try; true when this one is over the limit */
    async hit(key: string): Promise<boolean> {
      const n = await tryRedis((r) => r.eval<[string], number>(HIT, [redisKey(key)], [String(windowMs)]));
      return Number(n ?? memoryHit(key)) > max;
    },
    /** Whether the key is already at the limit, without counting a try */
    async blocked(key: string): Promise<boolean> {
      const n = await tryRedis((r) => r.get<string>(redisKey(key)));
      if (n !== null) return Number(n) >= max;
      const entry = memory.get(key);
      return Boolean(entry && Date.now() - entry.start <= windowMs && entry.count >= max);
    },
    /** Forgets the key, e.g. after a successful sign-in */
    async reset(key: string): Promise<void> {
      await tryRedis((r) => r.del(redisKey(key)));
      memory.delete(key);
    },
  };
}

type Limiter = ReturnType<typeof rateLimiter>;

/** Counts a try against a limit by address; never over when the address isn't known (lib/client-ip.ts) */
export const hitByIp = async (limiter: Limiter, ip: string | null) => (ip ? limiter.hit(ip) : false);
/** Whether an address is already over; never when it isn't known */
export const blockedIp = async (limiter: Limiter, ip: string | null) => (ip ? limiter.blocked(ip) : false);
