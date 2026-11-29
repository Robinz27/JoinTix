import { connection } from "next/server";
import { checkConnection } from "@/db";

// Is the site up and can it reach the database? {"ok": true} is what the setup guide (HANDOFF section 4) asks to see.
// Public, so it says yes or no and nothing else: no database version, host or driver message (those go to the
// server log, see checkConnection)
export async function GET() {
  await connection();
  const { ok } = await checkConnection();
  return Response.json(ok ? { ok: true } : { ok: false, error: "เชื่อมต่อฐานข้อมูลไม่ได้ ดูสาเหตุใน terminal ของ server" }, {
    status: ok ? 200 : 503,
    headers: { "Cache-Control": "no-store" },
  });
}
