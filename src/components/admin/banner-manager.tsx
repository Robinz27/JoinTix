"use client";

import { useState, useTransition } from "react";
import { ArrowDown01Icon, ArrowUp01Icon, Delete02Icon, Image01Icon, ImageAdd01Icon, LinkSquare02Icon, Loading03Icon, PencilEdit02Icon, PlusSignIcon } from "@hugeicons/core-free-icons";
import { deleteBanner, moveBanner, saveBanner, setBannerActive } from "@/app/actions/admin-banners";
import { AdminDialog } from "@/components/admin/dialog";
import { Notice, hint, label } from "@/components/admin/form";
import { Badge, Empty, card, iconButton, input, pill, pillPrimary } from "@/components/admin/ui";
import { Icon } from "@/components/icon";
import { Switch } from "@/components/ui/switch";
import type { AdminBanner } from "@/lib/banners";
import type { AdminFormState } from "@/lib/form";
import { shrinkImage } from "@/lib/shrink-image";

// แบนเนอร์หน้าแรก (app/admin/banners): each banner as a card with its picture, in the order the home page slides
// through them, with up / down, show / hide, edit and delete. The actions are in app/actions/admin-banners.ts.

/** The longest side a banner picture is shrunk to in the browser before it's sent (the server makes it ≤ 2000×800) */
const MAX_SIDE = 2400;

export function BannerManager({ banners }: { banners: AdminBanner[] }) {
  const [editing, setEditing] = useState<AdminBanner | "new" | null>(null);
  const [removing, setRemoving] = useState<AdminBanner | null>(null);
  const [error, setError] = useState<string>();
  const [busy, start] = useTransition();
  const run = (action: () => Promise<AdminFormState>) =>
    start(async () => {
      setError(undefined);
      const result = await action();
      if (result.error) setError(result.error);
    });
  const shown = banners.filter((b) => b.active).length;

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          แสดงในหน้าแรก {shown} จาก {banners.length} แบนเนอร์ · สไลด์ตามลำดับจากบนลงล่าง เปลี่ยนเองทุก 5 วินาที
        </p>
        <button type="button" onClick={() => setEditing("new")} className={`${pillPrimary} max-sm:w-full max-sm:justify-center`}>
          <Icon icon={PlusSignIcon} className="size-4" />
          เพิ่มแบนเนอร์
        </button>
      </div>
      {error && <Notice state={{ error }} />}

      {banners.length === 0 ? (
        <section className={card}>
          <Empty icon={Image01Icon} title="ยังไม่มีแบนเนอร์" detail="หน้าแรกจะไม่แสดงส่วนแบนเนอร์จนกว่าจะเพิ่มอย่างน้อยหนึ่งอัน" />
        </section>
      ) : (
        <ol className="space-y-3">
          {banners.map((banner, i) => (
            <li key={banner.id} className={`${card} @container overflow-hidden p-3 sm:p-4 ${banner.active ? "" : "opacity-70"}`}>
              <div className="flex flex-col gap-3 @xl:flex-row @xl:items-center">
                {/* eslint-disable-next-line @next/next/no-img-element -- an admin preview of any picture path, uploads included */}
                <img src={banner.src} alt="" className="aspect-[5/2] w-full shrink-0 rounded-xl border border-border bg-secondary object-cover @xl:w-64" />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-2xs text-muted-foreground tabular-nums">#{i + 1}</span>
                    <Badge tone={banner.active ? "good" : "muted"}>{banner.active ? "แสดงอยู่" : "ซ่อนอยู่"}</Badge>
                  </div>
                  <p className="text-sm font-medium break-words text-foreground">{banner.title}</p>
                  <p className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
                    <Icon icon={LinkSquare02Icon} className="size-3.5 shrink-0" />
                    <span className="truncate">{banner.href || "ไม่มีลิงก์ (กดไม่ได้)"}</span>
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 @xl:flex-col @xl:items-end">
                  <Switch label="แสดง" checked={banner.active} disabled={busy} onChange={(e) => run(() => setBannerActive(banner.id, e.target.checked))} />
                  <div className="flex gap-1.5">
                    <button type="button" aria-label={`เลื่อน ${banner.title} ขึ้น`} disabled={busy || i === 0} onClick={() => run(() => moveBanner(banner.id, "up"))} className={iconButton}>
                      <Icon icon={ArrowUp01Icon} className="size-4" />
                    </button>
                    <button type="button" aria-label={`เลื่อน ${banner.title} ลง`} disabled={busy || i === banners.length - 1} onClick={() => run(() => moveBanner(banner.id, "down"))} className={iconButton}>
                      <Icon icon={ArrowDown01Icon} className="size-4" />
                    </button>
                    <button type="button" aria-label={`แก้ไข ${banner.title}`} disabled={busy} onClick={() => setEditing(banner)} className={iconButton}>
                      <Icon icon={PencilEdit02Icon} className="size-4" />
                    </button>
                    <button type="button" aria-label={`ลบ ${banner.title}`} disabled={busy} onClick={() => setRemoving(banner)} className={`${iconButton} hover:text-red-600 dark:hover:text-red-400`}>
                      <Icon icon={Delete02Icon} className="size-4" />
                    </button>
                  </div>
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}

      {editing && <BannerDialog banner={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
      {removing && <DeleteDialog banner={removing} onClose={() => setRemoving(null)} />}
    </>
  );
}

function BannerDialog({ banner, onClose }: { banner: AdminBanner | null; onClose: () => void }) {
  const [title, setTitle] = useState(banner?.title ?? "");
  const [href, setHref] = useState(banner?.href ?? "");
  const [active, setActive] = useState(banner?.active ?? true);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState(banner?.src ?? "");
  const [state, setState] = useState<AdminFormState>({});
  const [done, setDone] = useState(false);
  const [busy, start] = useTransition();

  return (
    <AdminDialog onClose={onClose} title={banner ? "แก้ไขแบนเนอร์" : "เพิ่มแบนเนอร์"} icon={Image01Icon} done={done} width="40rem">
      <form
        className="space-y-4 p-5"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const form = new FormData();
            if (banner) form.set("id", banner.id);
            form.set("title", title);
            form.set("href", href);
            if (active) form.set("active", "on");
            if (file) form.set("image", file);
            const result = await saveBanner({}, form);
            setState(result);
            if (result.ok) setDone(true);
          });
        }}
      >
        <Notice state={state} />
        <div>
          <span className={label}>รูป (แนะนำ 5:2 เช่น 2000×800 px)</span>
          <label className="group relative block cursor-pointer overflow-hidden rounded-xl border border-dashed border-border bg-secondary transition-colors hover:border-muted-foreground">
            {preview ? (
              // eslint-disable-next-line @next/next/no-img-element -- a local preview (blob:) or the current picture
              <img src={preview} alt="" className="aspect-[5/2] w-full object-cover" />
            ) : (
              <span className="flex aspect-[5/2] w-full flex-col items-center justify-center gap-1.5 text-sm text-muted-foreground">
                <Icon icon={ImageAdd01Icon} className="size-6" />
                คลิกเพื่อเลือกรูป
              </span>
            )}
            {preview && <span className="absolute right-2 bottom-2 rounded-full bg-background/90 px-2.5 py-1 text-2xs font-medium text-foreground">เปลี่ยนรูป</span>}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="sr-only"
              onChange={async (e) => {
                const picked = e.target.files?.[0];
                if (!picked) return;
                const small = await shrinkImage(picked, MAX_SIDE);
                setFile(small);
                setPreview(URL.createObjectURL(small));
              }}
            />
          </label>
          <p className={hint}>ส่วนที่กว้างเกิน 5:2 จะถูกตัดด้านข้างเล็กน้อยบนจอแคบ วางข้อความสำคัญไว้ตรงกลางรูป</p>
        </div>
        <div>
          <label htmlFor="banner-title" className={label}>
            ข้อความ (อธิบายรูปสำหรับโปรแกรมอ่านหน้าจอ)
          </label>
          <input id="banner-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} required placeholder="Experiencia Queen เปิดขายบัตรแล้ว" className={input} />
        </div>
        <div>
          <label htmlFor="banner-href" className={label}>
            ลิงก์เมื่อกด (เว้นว่างได้)
          </label>
          <input id="banner-href" value={href} onChange={(e) => setHref(e.target.value)} maxLength={500} placeholder="/events/queen หรือ https://…" className={input} />
          <p className={hint}>หน้าในเว็บนี้ขึ้นต้นด้วย / หรือเว็บอื่นขึ้นต้นด้วย https://</p>
        </div>
        <Switch label="แสดงในหน้าแรก" checked={active} onChange={(e) => setActive(e.target.checked)} boxed />
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={pill}>
            ยกเลิก
          </button>
          <button type="submit" disabled={busy} className={pillPrimary}>
            {busy && <Icon icon={Loading03Icon} className="size-4 animate-spin" />}
            {banner ? "บันทึก" : "เพิ่มแบนเนอร์"}
          </button>
        </div>
      </form>
    </AdminDialog>
  );
}

function DeleteDialog({ banner, onClose }: { banner: AdminBanner; onClose: () => void }) {
  const [state, setState] = useState<AdminFormState>({});
  const [done, setDone] = useState(false);
  const [busy, start] = useTransition();
  return (
    <AdminDialog onClose={onClose} title="ลบแบนเนอร์" subtitle={banner.title} icon={Delete02Icon} danger done={done}>
      <div className="space-y-4 p-5">
        <Notice state={state} />
        <p className="text-sm text-muted-foreground">แบนเนอร์นี้จะหายจากหน้าแรกและหลังบ้านถาวร ถ้าแค่อยากซ่อนชั่วคราว ให้ปิดสวิตช์ “แสดง” แทน</p>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={pill}>
            ยกเลิก
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              start(async () => {
                const result = await deleteBanner(banner.id);
                setState(result);
                if (result.ok) setDone(true);
              })
            }
            className={`${pillPrimary} bg-red-600! text-white! hover:bg-red-700!`}
          >
            {busy && <Icon icon={Loading03Icon} className="size-4 animate-spin" />}
            ลบถาวร
          </button>
        </div>
      </div>
    </AdminDialog>
  );
}
