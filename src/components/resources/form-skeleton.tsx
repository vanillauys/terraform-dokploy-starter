import { Skeleton } from "@/components/ui/skeleton";

/** A skeleton in the shape of a form: a heading and two rows of two fields. */
export function FormSkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-hidden="true" data-testid="form-skeleton">
      <Skeleton className="h-4 w-24" />
      <div className="grid gap-4 sm:grid-cols-2">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex flex-col gap-2">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-8 w-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

/** A skeleton for the cards of a link with resources, while the part loads. */
export function ResourcesSkeleton({ count }: { count: number }) {
  return (
    <div className="flex flex-col gap-4" aria-hidden="true" data-testid="resources-skeleton">
      <div className="flex flex-col gap-2 border-b pb-3">
        <Skeleton className="h-6 w-32" />
        <Skeleton className="h-4 w-72" />
      </div>
      {Array.from({ length: Math.max(1, Math.min(count, 6)) }, (_, i) => (
        <Skeleton key={i} className="h-16 w-full" />
      ))}
    </div>
  );
}
