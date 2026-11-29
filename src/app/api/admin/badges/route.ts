import { connection } from "next/server";
import { adminBadges } from "@/lib/admin-badges";
import { getAdminAccess } from "@/lib/session";

/** The red counts in หลังบ้าน's menu (components/admin/badges.tsx); nothing for anyone who isn't staff */
export async function GET() {
  await connection();
  const access = await getAdminAccess();
  if (!access) return Response.json({ links: {}, shipments: {} }, { status: 404, headers: { "Cache-Control": "private, no-store" } });
  return Response.json(await adminBadges(access), { headers: { "Cache-Control": "private, no-store" } });
}
