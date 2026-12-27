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
      <div className="grid gap-4 md:grid-cols-3">
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="space-y-2 rounded-2xl bg-zinc-100 p-3">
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

/** Vet's patient list: the doctors, then two sections of rows. */
export function ListSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 3 }, (_, i) => (
          <Bar key={i} className="h-18 rounded-xl" />
        ))}
      </div>
      {Array.from({ length: 2 }, (_, s) => (
        <div key={s} className="space-y-2">
          <Bar className="h-6 w-32" />
          <div className="divide-y rounded-xl border bg-white">
            {Array.from({ length: 2 }, (_, i) => (
              <div key={i} className="flex items-center gap-4 px-4 py-3">
                <div className="flex-1 space-y-2">
                  <Bar className="h-5 w-48" />
                  <Bar className="h-4 w-72" />
                </div>
                <Bar className="h-8 w-24" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Vet's visit page: patient on the left, tabs on the right. */
export function VisitSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading">
      <div className="flex items-center gap-3">
        <Bar className="h-8 w-64" />
        <Bar className="ml-auto h-9 w-28" />
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="space-y-4">
          <Bar className="h-40 w-full rounded-xl" />
          <Bar className="h-32 w-full rounded-xl" />
          <Bar className="h-48 w-full rounded-xl" />
        </div>
        <div className="space-y-3">
          <Bar className="h-8 w-96" />
          <Bar className="h-96 w-full rounded-xl" />
        </div>
      </div>
    </div>
  );
}

/** Any staff page while it opens: a title, a row of tiles and a large block. */
export function PageSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading">
      <div className="space-y-2">
        <Bar className="h-8 w-64" />
        <Bar className="h-4 w-80 max-w-full" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Bar key={i} className="h-28 rounded-xl" />
        ))}
      </div>
      <Bar className="h-72 w-full rounded-xl" />
    </div>
  );
}
