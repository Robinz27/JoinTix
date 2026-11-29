import Link from "next/link";
import { ShoppingBag01Icon, Ticket02Icon, TShirtIcon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/icon";
import { FadeImage } from "@/components/ui/fade-image";
import type { MerchShowcaseItem } from "@/lib/events";
import { baht } from "@/lib/format";
import { isRemote } from "@/lib/poster";

/** At most this many option names on the card; the rest are "+N" */
const SHOWN_OPTIONS = 4;

/**
 * A piece of merchandise in สินค้าในงาน on the home page, the same card as the events beside it (.event-card).
 * It's bought in the ticket box of its event, so everything links there
 */
export function MerchCard({ item }: { item: MerchShowcaseItem }) {
  const extra = item.options.length - SHOWN_OPTIONS;
  return (
    <article className="event-card group relative flex h-full flex-col overflow-hidden rounded-2xl border p-2.5 sm:p-3">
      <div className="relative mb-3 aspect-square overflow-hidden rounded-xl bg-secondary">
        <Link href={item.event.href} tabIndex={-1} aria-hidden="true" className="relative grid size-full place-items-center">
          {item.image ? (
            <FadeImage src={item.image} alt="" fill sizes="(min-width: 1048px) 240px, (min-width: 1024px) 25vw, 50vw" unoptimized={isRemote(item.image)} className="event-poster object-cover" />
          ) : (
            <Icon icon={TShirtIcon} className="event-poster size-12 text-muted-foreground/60 sm:size-14" />
          )}
        </Link>
        {item.soldOut && <span className="absolute top-2 left-2 rounded-full bg-background/90 px-2 py-0.5 text-2xs font-medium text-foreground backdrop-blur">หมดแล้ว</span>}
      </div>

      <div className="flex flex-1 flex-col px-0.5">
        <p className="mb-1 flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
          <Icon icon={Ticket02Icon} className="size-3.5 shrink-0" />
          <span className="truncate">{item.event.title}</span>
        </p>
        <h3 className="mb-1 line-clamp-2 min-h-[2lh] text-sm leading-snug font-medium text-foreground sm:text-base">
          <Link href={item.event.href} className="hover:underline hover:underline-offset-2">
            {item.name}
          </Link>
        </h3>
        <p className="mb-1.5 text-sm font-semibold text-foreground tabular-nums">{baht(item.price)}</p>
        {/* One line on every card, so the buttons line up: the options, or a plain note for an item without */}
        <p className="mb-3 truncate text-xs text-muted-foreground">
          {item.options.length ? (
            <>
              {item.optionLabel && `${item.optionLabel} `}
              {item.options.slice(0, SHOWN_OPTIONS).join(" · ")}
              {extra > 0 && ` +${extra}`}
            </>
          ) : (
            "ไม่มีตัวเลือก"
          )}
        </p>

        <Link
          href={item.event.href}
          aria-disabled={item.soldOut || undefined}
          className={`btn-buy mt-auto flex h-10 items-center justify-center gap-1.5 rounded-xl text-sm font-medium ${item.soldOut ? "is-disabled" : ""}`}
        >
          {item.soldOut ? (
            "ดูงานนี้"
          ) : (
            <>
              <Icon icon={ShoppingBag01Icon} className="size-4" />
              เลือกซื้อ
            </>
          )}
        </Link>
      </div>
    </article>
  );
}
