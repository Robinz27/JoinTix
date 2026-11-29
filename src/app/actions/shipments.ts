"use server";

import { refresh } from "next/cache";
import type { AdminFormState } from "@/lib/form";
import { audit, changesOf } from "@/lib/audit";
import { requirePermission } from "@/lib/session";
import { markShipped, parcelInfo, unmarkShipped } from "@/lib/shipments";

// The จัดส่ง tab (app/admin/events/[id]/shipments): one parcel at a time (an order may be posted as several)

const LABELS = { carrier: "ขนส่ง", trackingNo: "เลขพัสดุ", shipped: "ส่งแล้ว" };

/** The order's code, and which parcel when it has more than one: "JT-XXXX กล่อง 2/5" */
const label = (p: { code: string; number: number; parcels: number }) => (p.parcels > 1 ? `${p.code} กล่อง ${p.number}/${p.parcels}` : p.code);

export async function saveShipped(shipmentId: string, carrier: string, trackingNo: string): Promise<AdminFormState> {
  const { user } = await requirePermission("merch.ship", "/admin/events");
  const name = String(carrier ?? "").trim();
  const tracking = String(trackingNo ?? "").trim();
  if (name.length > 60 || tracking.length > 60) return { error: "ขนส่งหรือเลขพัสดุยาวเกิน 60 ตัวอักษร" };
  const before = await parcelInfo(shipmentId);
  if (!before || !(await markShipped(shipmentId, user.id, name, tracking))) return { error: "ไม่พบพัสดุนี้" };
  await audit({
    action: "shipment.ship",
    target: { type: "shipment", id: shipmentId, label: label(before) },
    eventId: before.eventId,
    subjectUserId: before.userId,
    changes: changesOf({ ...before, shipped: Boolean(before.shippedAt) }, { carrier: name, trackingNo: tracking, shipped: true }, LABELS),
    details: { orderId: before.orderId },
  });
  refresh();
  return { ok: "บันทึกแล้ว" };
}

export async function undoShipped(shipmentId: string) {
  await requirePermission("merch.ship", "/admin/events");
  const before = await parcelInfo(shipmentId);
  if (!before) return;
  await unmarkShipped(shipmentId);
  await audit({
    action: "shipment.unship",
    target: { type: "shipment", id: shipmentId, label: label(before) },
    eventId: before.eventId,
    subjectUserId: before.userId,
    changes: changesOf({ shipped: Boolean(before.shippedAt) }, { shipped: false }, LABELS),
    details: { orderId: before.orderId, carrier: before.carrier, trackingNo: before.trackingNo, shippedAt: before.shippedAt },
  });
  refresh();
}
