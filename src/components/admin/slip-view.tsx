"use client";

import { useState } from "react";
import { Maximize01Icon } from "@hugeicons/core-free-icons";
import { Lightbox } from "@/components/event-gallery";
import { Icon } from "@/components/icon";

// A transfer slip in หลังบ้าน (ตรวจสลิป, เติมโทเคน): pressing it opens the same full-size viewer as the event page's
// pictures (components/event-gallery.tsx, after next.js-shop's product gallery) over the page, instead of a new tab.
// The picture comes from /admin/slips/…, which checks who is asking.

/** The slip as a thumbnail; pressing it opens the viewer */
export function SlipThumb({ src, alt, className = "" }: { src: string; alt: string; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`ดูรูปขนาดเต็ม: ${alt}`}
        className={`group relative block shrink-0 overflow-hidden rounded-xl border border-border bg-secondary ${className}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- a private picture behind a permission check: next/image's optimiser can't fetch it */}
        <img src={src} alt={alt} className="h-64 w-40 object-cover object-top @lg:h-72 @lg:w-44" loading="lazy" />
        <span className="absolute right-2 bottom-2 grid size-8 place-items-center rounded-full bg-black/55 text-white opacity-0 backdrop-blur-sm transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 max-sm:opacity-100">
          <Icon icon={Maximize01Icon} className="size-4" />
        </span>
      </button>
      {open && <Lightbox images={[src]} start={0} title={alt} onClose={() => setOpen(false)} />}
    </>
  );
}

/** Any small trigger (an icon button) that opens a slip in the viewer */
export function SlipButton({ src, title, className, children, label }: { src: string; title: string; className?: string; children: React.ReactNode; label: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label={label} className={className}>
        {children}
      </button>
      {open && <Lightbox images={[src]} start={0} title={title} onClose={() => setOpen(false)} />}
    </>
  );
}
