"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import type { AdminBadges } from "@/lib/admin-badges";

// The red counts of work waiting in หลังบ้าน (lib/admin-badges.ts via /api/admin/badges): asked again on every page
// change, every 30 seconds, and when the tab comes back into view. AdminShell provides them; the menu and the event
// tabs read them.

const EMPTY: AdminBadges = { links: {}, shipments: {} };
const Context = createContext<AdminBadges>(EMPTY);

export function BadgesProvider({ children }: { children: React.ReactNode }) {
  const [badges, setBadges] = useState<AdminBadges>(EMPTY);
  const pathname = usePathname();

  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch("/api/admin/badges", { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : EMPTY))
        .then((next: AdminBadges) => alive && setBadges(next))
        .catch(() => {});
    load();
    const timer = setInterval(load, 30_000);
    const onShow = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onShow);
    return () => {
      alive = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onShow);
    };
  }, [pathname]);

  return <Context.Provider value={badges}>{children}</Context.Provider>;
}

export const useBadges = () => useContext(Context);

/** A red circle with how many wait; nothing when none. `label` is what is waiting, for screen readers */
export function CountBadge({ count, label, className = "" }: { count: number | undefined; label: string; className?: string }) {
  if (!count) return null;
  return (
    <span
      aria-label={`${label} ${count} รายการ`}
      className={`inline-grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-red-600 px-1.5 text-2xs leading-none font-semibold text-white tabular-nums ${className}`}
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}
