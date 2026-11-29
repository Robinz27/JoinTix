import type { Metadata } from "next";
import { BannerManager } from "@/components/admin/banner-manager";
import { PageHeader } from "@/components/admin/ui";
import { listAllBanners } from "@/lib/banners";
import { requirePermission } from "@/lib/session";

export const metadata: Metadata = { title: "แบนเนอร์หน้าแรก" };

/** แบนเนอร์หน้าแรก: the sliding banners at the top of the home page (lib/banners.ts) */
export default async function AdminBanners() {
  await requirePermission("banners.manage", "/admin/banners");
  const banners = await listAllBanners();
  return (
    <>
      <PageHeader eyebrow="Banners" title="แบนเนอร์หน้าแรก" description="รูปสไลด์ด้านบนของหน้าแรก เพิ่ม เปลี่ยนรูป ตั้งลิงก์ เรียงลำดับ หรือซ่อนได้ บันทึกแล้วหน้าแรกเปลี่ยนทันที" />
      <BannerManager banners={banners} />
    </>
  );
}
