import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";

// แบนเนอร์หน้าแรก while the list loads: the header, the add button and a few banner cards
export default function Loading() {
  return (
    <LoadingRegion>
      <div className="mb-5 space-y-2 sm:mb-6">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-8 w-60 max-w-full rounded-lg sm:h-9" />
        <Skeleton className="h-3.5 w-72 max-w-full" />
      </div>
      <div className="mb-4 flex justify-between gap-3">
        <Skeleton className="h-4 w-64 max-w-full" />
        <Skeleton className="h-9 w-32 rounded-full" />
      </div>
      <div className="space-y-3">
        {Array.from({ length: 2 }, (_, i) => (
          <Skeleton key={i} className="h-40 rounded-2xl" />
        ))}
      </div>
    </LoadingRegion>
  );
}
