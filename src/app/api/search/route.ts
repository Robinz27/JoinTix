import { connection, type NextRequest } from "next/server";
import { getUpcomingEvents, searchEvents } from "@/lib/events";
import { clientIp, hitByIp, rateLimiter } from "@/lib/rate-limit";

// The navbar's search (components/search-dialog.tsx). Each search is a LIKE over the events: cheap once, not when
// a script loops it. The dialog asks once per pause in typing, so 60 a minute from one address is far above
// anyone really typing (lib/rate-limit.ts, per server process)
const searches = rateLimiter({ name: "search-ip", windowMs: 60_000, max: 60 });

export async function GET(request: NextRequest) {
  await connection();
  const q = (request.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 100);
  if (await hitByIp(searches, clientIp(request.headers))) {
    return Response.json({ error: "ค้นหาถี่เกินไป รอสักครู่แล้วลองใหม่" }, { status: 429, headers: { "Retry-After": "60" } });
  }

  try {
    return Response.json({ items: q ? await searchEvents(q) : await getUpcomingEvents() });
  } catch (error) {
    console.error("[search] failed", error);
    return Response.json({ error: "ค้นหาไม่สำเร็จ ลองใหม่อีกครั้ง" }, { status: 500 });
  }
}
