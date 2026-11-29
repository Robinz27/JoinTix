import { and, count, eq, isNull } from "drizzle-orm";
import { getDb } from "@/db";
import { orderShipments, orders, payments } from "@/db/schema";
import { can, type AdminAccess } from "@/lib/permissions";

// The red counts in หลังบ้าน's menu (components/admin/badges.tsx): work waiting for someone. Each count only for
// staff who may do that work, so a door scanner never sees the slip queue. Server only.

export type AdminBadges = {
  /** By menu link (components/admin/admin-nav.ts): how many things wait there */
  links: Record<string, number>;
  /** Parcels waiting to go out, by event, for the event page's จัดส่ง tab */
  shipments: Record<string, number>;
};

export async function adminBadges(access: AdminAccess): Promise<AdminBadges> {
  const db = getDb();
  const links: Record<string, number> = {};
  const shipments: Record<string, number> = {};
  const [slips, parcels] = await Promise.all([
    // Slips Slip2Go couldn't settle, or every slip of an event checked by hand (app/admin/payments)
    can(access, "payments.review") ? db.select({ n: count() }).from(payments).where(eq(payments.status, "review")) : null,
    // Parcels of paid orders not marked as sent (app/admin/events/[id]/shipments)
    can(access, "merch.ship")
      ? db
          .select({ eventId: orders.eventId, n: count() })
          .from(orderShipments)
          .innerJoin(orders, eq(orders.id, orderShipments.orderId))
          .where(and(eq(orders.status, "paid"), isNull(orderShipments.shippedAt)))
          .groupBy(orders.eventId)
      : null,
  ]);
  if (slips?.[0]?.n) links["/admin/payments"] = slips[0].n;
  if (parcels?.length) {
    for (const row of parcels) shipments[row.eventId] = row.n;
    links["/admin/events"] = parcels.reduce((n, row) => n + row.n, 0);
  }
  return { links, shipments };
}
