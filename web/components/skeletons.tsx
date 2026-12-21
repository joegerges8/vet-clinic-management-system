/**
 * Grey placeholders shown the moment staff click a link, while the page's data loads.
 * Shaped like the real page so nothing jumps when the content arrives.
 */

function Bar({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded-md bg-zinc-200 ${className}`} />;
}

/** Customer profile: title, details card, pets, visit history. */
export function ProfileSkeleton() {
  return (
    <div className="max-w-5xl space-y-6" aria-busy="true" aria-label="Loading">
      <div className="flex items-center gap-3">
        <Bar className="h-8 w-56" />
        <Bar className="h-5 w-16 rounded-full" />
        <Bar className="ml-auto h-8 w-28" />
      </div>
      <div className="grid gap-x-8 gap-y-4 rounded-xl border bg-white p-6 sm:grid-cols-2">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="space-y-1.5">
            <Bar className="h-3 w-20" />
            <Bar className="h-4 w-40" />
          </div>
        ))}
      </div>
      <div className="space-y-2">
        <Bar className="h-6 w-16" />
        <Bar className="h-12 w-full rounded-xl" />
      </div>
      <div className="space-y-2">
        <Bar className="h-6 w-32" />
        <Bar className="h-32 w-full rounded-xl" />
      </div>
    </div>
  );
}

/** Reception waiting board: three columns. */
export function BoardSkeleton() {
  return (
    <section className="space-y-3" aria-busy="true" aria-label="Loading">
      <Bar className="h-7 w-40" />
      <div className="grid gap-4 md:grid-cols-3">
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="space-y-2 rounded-xl border border-t-4 bg-white p-2">
            <Bar className="mx-2 my-1 h-5 w-24" />
            <Bar className="h-20 w-full" />
          </div>
        ))}
      </div>
    </section>
  );
}

/** Customer form (new or edit). */
export function FormSkeleton() {
  return (
    <div className="max-w-3xl space-y-4" aria-busy="true" aria-label="Loading">
      <Bar className="h-8 w-48" />
      <div className="space-y-6 rounded-xl border bg-white p-6">
        {Array.from({ length: 3 }, (_, row) => (
          <div key={row} className="grid gap-4 sm:grid-cols-2">
            {Array.from({ length: 2 }, (_, col) => (
              <div key={col} className="space-y-2">
                <Bar className="h-4 w-24" />
                <Bar className="h-8 w-full" />
              </div>
            ))}
          </div>
        ))}
        <div className="space-y-2">
          <Bar className="h-4 w-24" />
          <Bar className="h-16 w-full" />
        </div>
      </div>
    </div>
  );
}
