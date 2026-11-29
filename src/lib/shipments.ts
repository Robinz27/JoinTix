import { and, asc, desc, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { orderShipments, orders, user } from "@/db/schema";
import { shipmentsOf, type OrderShipment } from "@/lib/orders";
import { isUuid } from "@/lib/uuid";

// จัดส่ง (app/admin/events/[id]/shipments): the parcels of an event's paid orders that go by post, one row each, so
// an order posted to five friends is five parcels with five tracking numbers. Server only.

export type ShipmentRow = OrderShipment & {
  orderId: string;
  code: string;
  paidAt: string | null;
  buyer: string;
  email: string;
  /** How many parcels the order has (this one is `number` of them) */
  parcels: number;
};

export type ShipmentState = "waiting" | "shipped" | "all";

/** Waiting ones oldest order first, since those have waited longest; shipped ones newest first */
export async function listShipments(eventId: string, state: ShipmentState = "all"): Promise<ShipmentRow[]> {
  const rows = await getDb()
    .select({ id: orderShipments.id, orderId: orders.id, code: orders.code, paidAt: orders.paidAt, buyer: user.name, email: user.email })
    .from(orderShipments)
    .innerJoin(orders, eq(orders.id, orderShipments.orderId))
    .innerJoin(user, eq(user.id, orders.userId))
    .where(
      and(
        eq(orders.eventId, eventId),
        eq(orders.status, "paid"),
        state === "waiting" ? isNull(orderShipments.shippedAt) : state === "shipped" ? isNotNull(orderShipments.shippedAt) : undefined,
      ),
    )
    .orderBy(state === "shipped" ? desc(orderShipments.shippedAt) : asc(orders.paidAt), asc(orderShipments.position));
  const parcels = await shipmentsOf([...new Set(rows.map((row) => row.orderId))]);
  return rows.flatMap((row) => {
    const all = parcels.get(row.orderId) ?? [];
    const parcel = all.find((p) => p.id === row.id);
    return parcel ? [{ ...parcel, orderId: row.orderId, code: row.code, paidAt: row.paidAt?.toISOString() ?? null, buyer: row.buyer, email: row.email, parcels: all.length }] : [];
  });
}

/** One parcel and its order, for the actions and the log */
export async function parcelInfo(shipmentId: string) {
  if (!isUuid(shipmentId)) return undefined;
  const [row] = await getDb()
    .select({
      carrier: orderShipments.carrier,
      trackingNo: orderShipments.trackingNo,
      shippedAt: orderShipments.shippedAt,
      orderId: orders.id,
      code: orders.code,
      eventId: orders.eventId,
      userId: orders.userId,
      number: sql<number>`(select count(*) from ${orderShipments} s2 where s2.order_id = ${orderShipments.orderId} and (s2.position, s2.created_at) <= (${orderShipments.position}, ${orderShipments.createdAt}))`.mapWith(Number),
      parcels: sql<number>`(select count(*) from ${orderShipments} s2 where s2.order_id = ${orderShipments.orderId})`.mapWith(Number),
    })
    .from(orderShipments)
    .innerJoin(orders, eq(orders.id, orderShipments.orderId))
    .where(eq(orderShipments.id, shipmentId))
    .limit(1);
  return row;
}

/** บันทึกว่าส่งแล้ว, or again to correct the tracking number. Keeps the first time it went out */
export async function markShipped(shipmentId: string, by: string, carrier: string, trackingNo: string) {
  const [done] = await getDb()
    .update(orderShipments)
    .set({ carrier, trackingNo, shippedAt: sql`coalesce(${orderShipments.shippedAt}, now())`, shippedBy: by })
    .where(eq(orderShipments.id, shipmentId))
    .returning({ id: orderShipments.id });
  return Boolean(done);
}

/** ยังไม่ได้ส่ง: marked by mistake */
export async function unmarkShipped(shipmentId: string) {
  await getDb().update(orderShipments).set({ shippedAt: null, shippedBy: null }).where(eq(orderShipments.id, shipmentId));
}
