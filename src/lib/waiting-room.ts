import { KEY_PREFIX, redisReady, tryRedis } from "@/lib/redis";

// The checkout waiting room (HANDOFF section 7, "Redis: rate limit / waiting room"). When the sale opens and many
// press ซื้อบัตร at once, only SLOTS accounts per event go on to hold tickets (lib/orders.ts holdTickets) at a time;
// the rest queue in the order they pressed and the ticket box (components/ticket-panel.tsx) asks again every few
// seconds, showing their place. Postgres still decides who gets a ticket (it can't oversell): this keeps a rush from
// reaching it all at once, and makes it fair.
//
// A slot is held for ADMIT_MS after being let in, or until the hold succeeds (leave()). Someone who closes the tab
// drops out of the queue once they stop asking (STALE_MS). Kept in Redis so every server process shares one queue;
// without Redis, in this process's memory, which is the same thing on one machine. Server only.

/** How many accounts per event may be between "let in" and "holding tickets" at once */
const SLOTS = Math.max(1, Number(process.env.WAITING_ROOM_SLOTS) || 200);
/** How long a let-in account keeps its slot to finish pressing ซื้อบัตร */
const ADMIT_MS = 2 * 60_000;
/** Someone in the queue who hasn't asked for this long has left */
const STALE_MS = 30_000;
/** How often the ticket box asks again while queued */
export const RETRY_MS = 3_000;

export type Gate = { admitted: true } | { admitted: false; position: number; retryMs: number };

/*
 * KEYS: active (zset member → slot expiry), queue (zset member → join time), seen (hash member → last ask)
 * ARGV: member, now, slots, admitMs, staleMs
 * Returns 0 when let in, else the place in the queue (1 = next)
 */
const ENTER = `
local active, queue, seen = KEYS[1], KEYS[2], KEYS[3]
local member, now = ARGV[1], tonumber(ARGV[2])
local slots, admitMs, staleMs = tonumber(ARGV[3]), tonumber(ARGV[4]), tonumber(ARGV[5])
redis.call('ZREMRANGEBYSCORE', active, '-inf', now)
if redis.call('ZSCORE', active, member) then return 0 end
-- Drop people at the front who stopped asking (a bounded look, so a long queue costs the same)
local front = redis.call('ZRANGE', queue, 0, 49)
for _, m in ipairs(front) do
  local last = tonumber(redis.call('HGET', seen, m) or '0')
  if m ~= member and now - last > staleMs then
    redis.call('ZREM', queue, m)
    redis.call('HDEL', seen, m)
  end
end
redis.call('ZADD', queue, 'NX', now, member)
redis.call('HSET', seen, member, now)
local rank = redis.call('ZRANK', queue, member)
local free = slots - redis.call('ZCARD', active)
for _, k in ipairs(KEYS) do redis.call('PEXPIRE', k, 3600000) end
if rank < free then
  redis.call('ZREM', queue, member)
  redis.call('HDEL', seen, member)
  redis.call('ZADD', active, now + admitMs, member)
  return 0
end
return rank - free + 1
`;

const keys = (room: string) => ["active", "queue", "seen"].map((part) => `${KEY_PREFIX}wr:${room}:${part}`);

/* The same thing in memory, for a machine without Redis */
type Room = { active: Map<string, number>; queue: Map<string, { joined: number; seen: number }> };
const g = globalThis as unknown as { jointixRooms?: Map<string, Room> };
const rooms = (g.jointixRooms ??= new Map());

function enterInMemory(room: string, member: string, now: number): number {
  let r = rooms.get(room);
  if (!r) rooms.set(room, (r = { active: new Map(), queue: new Map() }));
  for (const [m, until] of r.active) if (until <= now) r.active.delete(m);
  if (r.active.has(member)) return 0;
  for (const [m, q] of r.queue) if (m !== member && now - q.seen > STALE_MS) r.queue.delete(m);
  const mine = r.queue.get(member);
  if (mine) mine.seen = now;
  else r.queue.set(member, { joined: now, seen: now });
  // Map keeps insertion order, which is the order people joined
  const rank = [...r.queue.keys()].indexOf(member);
  const free = SLOTS - r.active.size;
  if (rank < free) {
    r.queue.delete(member);
    r.active.set(member, now + ADMIT_MS);
    return 0;
  }
  return rank - free + 1;
}

/** Asks to go on to checkout for this event's room (its slug); the account's id is its place */
export async function enterRoom(room: string, member: string): Promise<Gate> {
  const now = Date.now();
  const fromRedis = redisReady()
    ? await tryRedis((r) => r.eval<string[], number>(ENTER, keys(room), [member, String(now), String(SLOTS), String(ADMIT_MS), String(STALE_MS)]))
    : null;
  const place = Number(fromRedis ?? enterInMemory(room, member, now));
  return place === 0 ? { admitted: true } : { admitted: false, position: place, retryMs: RETRY_MS };
}

/** Gives the slot back once the account holds its tickets (or gave up), so the next in line goes on at once */
export async function leaveRoom(room: string, member: string): Promise<void> {
  const [active] = keys(room);
  await tryRedis((r) => r.zrem(active, member));
  rooms.get(room)?.active.delete(member);
}
