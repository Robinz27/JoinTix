import { Suspense } from "react";
import Link from "next/link";
import { InformationCircleIcon, Leaf01Icon, ShoppingBag01Icon, SparklesIcon } from "@hugeicons/core-free-icons";
import { BannerCarousel } from "@/components/banner-carousel";
import { DbStatusDot, DbStatusDotFallback } from "@/components/db-status";
import { DotMatrixLoader } from "@/components/dot-matrix-loader";
import { EventCard } from "@/components/event-card";
import { HeroVeil } from "@/components/hero-veil";
import { Icon } from "@/components/icon";
import { SectionHeader } from "@/components/section-header";
import { TextAnimate, animateSteps } from "@/components/text-animate";
import { Hint } from "@/components/ui/hint";
import { getBanners } from "@/lib/banners";
import { MerchCard } from "@/components/merch-card";
import { BannerSkeleton, EventCardSkeleton, MerchCardSkeleton } from "@/components/skeletons";
import { getFeaturedEvents, getMerchShowcase } from "@/lib/events";

const WELCOME = "ยินดีต้อนรับสู่";
const SITE_NAME = "JoinTix";
const DESCRIPTION = "ระบบขายบัตรอีเวนต์ครบวงจร ซื้อบัตรพร้อมสินค้า จ่ายด้วยพร้อมเพย์ รับ QR เข้างานทางอีเมล ใช้โทเคนแทนเงินสดภายในงาน";
/** After the status pill above it (the .stagger entrance: 80ms + 55ms) */
const HERO_START = 0.135;
// The welcome block's timeline: heading letters, then the description's words, then the buttons
const DESCRIBE_AT = HERO_START + (animateSteps(WELCOME) + animateSteps(SITE_NAME)) * 0.03;
const BUTTONS_AT = DESCRIBE_AT + Math.min(animateSteps(DESCRIPTION, "word"), 40) * 0.02 + 0.1;

export default function Home() {
  return (
    <main className="flex flex-1 flex-col pb-16">
      <section className="relative isolate flex justify-center px-3 pt-[50px] pb-6 sm:pb-8">
        <HeroVeil />
        <div className="stagger w-full max-w-5xl text-center">
          <div className="mb-10 flex justify-center">
            <div className="flex items-center rounded-full border border-border bg-card px-2 py-1 text-xs outline outline-offset-1 outline-border">
              <span className="mr-1.5 ml-0.5 flex">
                <Suspense fallback={<DbStatusDotFallback />}>
                  <DbStatusDot />
                </Suspense>
              </span>
              <p className="text-shimmer">ระบบพร้อมเปิดจองบัตรแล้ว</p>
              <div className="mx-2 h-[10px] w-px bg-border" />
              <DotMatrixLoader />
            </div>
          </div>

          {/* Letter by letter, then the description word by word (components/text-animate.tsx) */}
          <h1 className="stagger-skip mb-2 text-3xl font-semibold tracking-tight text-balance text-foreground min-[360px]:text-4xl sm:text-5xl 2xl:text-6xl">
            <TextAnimate delay={HERO_START} className="inline-block whitespace-nowrap">
              {WELCOME}
            </TextAnimate>{" "}
            <TextAnimate delay={HERO_START} offset={animateSteps(WELCOME)} className="inline-block max-w-full break-words">
              {SITE_NAME}
            </TextAnimate>
          </h1>

          <p className="stagger-skip mx-auto max-w-lg text-xs text-muted-foreground 2xl:max-w-xl 2xl:text-sm">
            <TextAnimate by="word" delay={DESCRIBE_AT} stagger={0.02}>
              {DESCRIPTION}
            </TextAnimate>
          </p>

          <div className="mt-5 flex justify-center gap-2" style={{ animationDelay: `${BUTTONS_AT}s` }}>
            <Link
              href="/register"
              className="inline-flex h-9 items-center gap-1.5 rounded-4xl bg-primary px-3.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary-hover"
            >
              เริ่มต้นการใช้งาน
              <Icon icon={Leaf01Icon} className="size-4" />
            </Link>
            <Hint label="คู่มือการใช้งาน">
              <Link
                href="/docs"
                prefetch={false}
                aria-label="คู่มือการใช้งาน"
                className="inline-flex size-9 items-center justify-center rounded-full bg-secondary text-foreground transition-colors hover:bg-secondary-hover"
              >
                <Icon icon={InformationCircleIcon} className="size-4" />
              </Link>
            </Hint>
          </div>
        </div>
      </section>

      <Suspense fallback={<BannerSkeleton />}>
        <Banners />
      </Suspense>

      <section className="flex justify-center px-3">
        <div className="w-full max-w-5xl">
          <SectionHeader icon={SparklesIcon} title="อีเวนต์แนะนำ" subtitle="Recommended events" href="/events" />
          <Suspense
            fallback={
              <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
                {Array.from({ length: 4 }, (_, i) => (
                  <EventCardSkeleton key={i} />
                ))}
              </div>
            }
          >
            <FeaturedEvents />
          </Suspense>
        </div>
      </section>

      <Suspense
        fallback={
          <MerchSection>
            {Array.from({ length: 4 }, (_, i) => (
              <li key={i}>
                <MerchCardSkeleton />
              </li>
            ))}
          </MerchSection>
        }
      >
        <MerchShowcase />
      </Suspense>
    </main>
  );
}

/** สินค้าในงาน's frame: the title row and the grid, the same as อีเวนต์แนะนำ above it */
function MerchSection({ children }: { children: React.ReactNode }) {
  return (
    <section className="mt-10 flex justify-center px-3 sm:mt-14">
      <div className="w-full max-w-5xl">
        <SectionHeader icon={ShoppingBag01Icon} title="สินค้าในงาน" subtitle="Event merch" href="/events" />
        <ul className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">{children}</ul>
      </div>
    </section>
  );
}

/** A few pieces from each event on sale (lib/events.ts, cached); no section at all when no event sells any */
async function MerchShowcase() {
  const items = await getMerchShowcase();
  if (items.length === 0) return null;
  return (
    <MerchSection>
      {items.map((item, i) => (
        <li key={item.id} className="reveal" style={{ "--i": i } as React.CSSProperties}>
          <MerchCard item={item} />
        </li>
      ))}
    </MerchSection>
  );
}

/** The sliding banners, from หลังบ้าน → แบนเนอร์หน้าแรก (lib/banners.ts, cached); no section when none is switched on */
async function Banners() {
  const banners = await getBanners();
  return banners.length ? <BannerCarousel banners={banners} /> : null;
}

/** From the database (lib/events.ts, cached), so หลังบ้าน decides what's here */
async function FeaturedEvents() {
  const events = await getFeaturedEvents();
  if (events.length === 0) return <p className="py-10 text-center text-sm text-muted-foreground">ยังไม่มีอีเวนต์แนะนำ</p>;
  return (
    <ul className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
      {events.map((event, i) => (
        // Rises in on scroll, each card a step after the one before
        <li key={event.id} className="reveal" style={{ "--i": i } as React.CSSProperties}>
          <EventCard event={event} />
        </li>
      ))}
    </ul>
  );
}
