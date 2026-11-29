"use server";

import { asc, eq, sql } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import { refresh, updateTag } from "next/cache";
import { getDb } from "@/db";
import { banners } from "@/db/schema";
import { audit, changesOf } from "@/lib/audit";
import { BANNERS_TAG, cleanBannerHref } from "@/lib/banners";
import { formText, type AdminFormState } from "@/lib/form";
import { requirePermission } from "@/lib/session";
import { deleteUploadedImage, isUploadPath, saveUploadedImage } from "@/lib/uploads";
import { isUuid } from "@/lib/uuid";

// แบนเนอร์หน้าแรก (หลังบ้าน /admin/banners): what the home page's carousel shows (lib/banners.ts). Every change
// is logged and refreshes the home page at once.

const LABELS = { title: "ข้อความ", href: "ลิงก์", image: "รูป", active: "แสดงในหน้าแรก" };
const PAGE = "/admin/banners";

/** A picture file in public/ (the starting banners) or one uploaded here; nothing from other sites */
const isOwnImage = (path: string) => isUploadPath(path) || /^\/banners\/[\w.-]+\.(png|jpe?g|webp|gif|svg)$/i.test(path);

/** The picture goes once no banner shows it any more (only uploads: files in public/ belong to the code) */
async function dropImage(path: string) {
  if (!isUploadPath(path)) return;
  const [still] = await getDb().select({ id: banners.id }).from(banners).where(eq(banners.image, path)).limit(1);
  if (!still) await deleteUploadedImage(path);
}

/** เพิ่ม / แก้ไขแบนเนอร์: title, href, active, and a picture file (new) or the picture it already has (kept) */
export async function saveBanner(_: AdminFormState, form: FormData): Promise<AdminFormState> {
  await requirePermission("banners.manage", PAGE);
  const id = formText(form, "id");
  const title = formText(form, "title");
  const href = cleanBannerHref(formText(form, "href"));
  const active = form.get("active") === "on";
  const file = form.get("image");
  if (!title || title.length > 200) return { error: "กรอกข้อความของแบนเนอร์ (ไม่เกิน 200 ตัวอักษร) ใช้เป็นคำอธิบายรูปสำหรับโปรแกรมอ่านหน้าจอ" };
  if (href === null) return { error: "ลิงก์ต้องเป็นหน้าในเว็บนี้ (ขึ้นต้นด้วย /) หรือลิงก์ https:// เว้นว่างได้ถ้าไม่ต้องการให้กดได้" };
  if (id && !isUuid(id)) return { error: "ไม่พบแบนเนอร์นี้" };

  const db = getDb();
  const [before] = id ? await db.select().from(banners).where(eq(banners.id, id)).limit(1) : [];
  if (id && !before) return { error: "ไม่พบแบนเนอร์นี้ อาจถูกลบไปแล้ว" };

  let image = before?.image ?? "";
  if (file instanceof File && file.size > 0) {
    const saved = await saveUploadedImage(file, "banners");
    if (!saved.ok) return { error: saved.error };
    image = saved.path;
  }
  if (!image) return { error: "เลือกรูปแบนเนอร์ (แนะนำสัดส่วน 5:2 เช่น 2000×800)" };
  if (!isOwnImage(image)) return { error: "รูปแบนเนอร์ไม่ถูกต้อง อัปโหลดใหม่อีกครั้ง" };

  const after = { title, href, image, active };
  if (before) {
    await db.update(banners).set({ ...after, updatedAt: new Date() }).where(eq(banners.id, before.id));
    if (before.image !== image) await dropImage(before.image);
    await audit({ action: "banner.update", target: { type: "banner", id: before.id, label: title }, changes: changesOf(before, after, LABELS) });
  } else {
    const [{ next }] = await db.select({ next: sql<number>`coalesce(max(${banners.position}) + 1, 0)`.mapWith(Number) }).from(banners);
    const [made] = await db.insert(banners).values({ ...after, position: next }).returning({ id: banners.id });
    await audit({ action: "banner.create", target: { type: "banner", id: made.id, label: title }, details: { href: href || null, active } });
  }
  updateTag(BANNERS_TAG);
  refresh();
  return { ok: before ? "บันทึกแล้ว หน้าแรกอัปเดตแล้ว" : "เพิ่มแบนเนอร์แล้ว" };
}

/** แสดง / ซ่อนในหน้าแรก */
export async function setBannerActive(id: string, active: boolean): Promise<AdminFormState> {
  await requirePermission("banners.manage", PAGE);
  if (!isUuid(id)) return { error: "ไม่พบแบนเนอร์นี้" };
  const [row] = await getDb().update(banners).set({ active, updatedAt: new Date() }).where(eq(banners.id, id)).returning({ title: banners.title });
  if (!row) return { error: "ไม่พบแบนเนอร์นี้" };
  await audit({ action: "banner.update", target: { type: "banner", id, label: row.title }, changes: changesOf({ active: !active }, { active }, LABELS) });
  updateTag(BANNERS_TAG);
  refresh();
  return {};
}

/** เลื่อนขึ้น / ลง: swaps places with the banner next to it, then numbers them all 0, 1, 2… */
export async function moveBanner(id: string, direction: "up" | "down"): Promise<AdminFormState> {
  await requirePermission("banners.manage", PAGE);
  if (!isUuid(id)) return { error: "ไม่พบแบนเนอร์นี้" };
  const db = getDb();
  const all = await db.select({ id: banners.id, title: banners.title }).from(banners).orderBy(asc(banners.position), asc(banners.createdAt));
  const at = all.findIndex((b) => b.id === id);
  const to = direction === "up" ? at - 1 : at + 1;
  if (at < 0) return { error: "ไม่พบแบนเนอร์นี้" };
  if (to < 0 || to >= all.length) return {};
  [all[at], all[to]] = [all[to], all[at]];
  await db.batch(all.map((b, i) => db.update(banners).set({ position: i }).where(eq(banners.id, b.id))) as unknown as [BatchItem<"pg">, ...BatchItem<"pg">[]]);
  await audit({ action: "banner.update", target: { type: "banner", id, label: all[to].title }, details: { moved: direction === "up" ? "เลื่อนขึ้น" : "เลื่อนลง", position: `${at + 1} → ${to + 1}` } });
  updateTag(BANNERS_TAG);
  refresh();
  return {};
}

/** ลบแบนเนอร์ (and its uploaded picture, when nothing else shows it) */
export async function deleteBanner(id: string): Promise<AdminFormState> {
  await requirePermission("banners.manage", PAGE);
  if (!isUuid(id)) return { error: "ไม่พบแบนเนอร์นี้" };
  const [gone] = await getDb().delete(banners).where(eq(banners.id, id)).returning();
  if (!gone) return { error: "ไม่พบแบนเนอร์นี้" };
  await dropImage(gone.image);
  await audit({ action: "banner.delete", target: { type: "banner", id, label: gone.title }, details: { href: gone.href || null, image: gone.image, wasActive: gone.active } });
  updateTag(BANNERS_TAG);
  refresh();
  return { ok: "ลบแล้ว" };
}
