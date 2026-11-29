import { asc, eq } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { getDb } from "@/db";
import { banners } from "@/db/schema";

// The home page's sliding banners, from the banners table (หลังบ้าน /admin/banners manages them). The home page's
// read is cached under BANNERS_TAG; every save in หลังบ้าน calls updateTag(BANNERS_TAG) so it shows at once.
// Server only, except the Banner type (components/banner-carousel.tsx imports it).

export const BANNERS_TAG = "banners";

export type Banner = {
  id: string;
  /** Read out to screen readers; the picture carries the text visually */
  title: string;
  /** Empty: the banner doesn't link anywhere */
  href: string;
  /** 5:2 picture, e.g. 2000×800; wider ones are trimmed a little at the sides */
  src: string;
};

/** What the home page shows: banners that are switched on, in their order */
export async function getBanners(): Promise<Banner[]> {
  "use cache";
  cacheTag(BANNERS_TAG);
  cacheLife("hours");
  const rows = await getDb()
    .select({ id: banners.id, title: banners.title, href: banners.href, src: banners.image })
    .from(banners)
    .where(eq(banners.active, true))
    .orderBy(asc(banners.position), asc(banners.createdAt));
  return rows;
}

export type AdminBanner = Banner & { active: boolean; position: number; updatedAt: string };

/** Every banner, switched on or off, for หลังบ้าน (not cached) */
export async function listAllBanners(): Promise<AdminBanner[]> {
  const rows = await getDb().select().from(banners).orderBy(asc(banners.position), asc(banners.createdAt));
  return rows.map((b) => ({ id: b.id, title: b.title, href: b.href, src: b.image, active: b.active, position: b.position, updatedAt: b.updatedAt.toISOString() }));
}

/**
 * Where a banner may link: a path on this site ("/events/…") or an https address, nothing else (no javascript:, no
 * protocol-relative "//"). Returns the cleaned link, "" for none, or null when it isn't allowed
 */
export function cleanBannerHref(value: string): string | null {
  const href = value.trim();
  if (!href) return "";
  if (href.length > 500) return null;
  if (href.startsWith("/") && !href.startsWith("//") && !/[\\\s]/.test(href)) return href;
  try {
    const url = new URL(href);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}
