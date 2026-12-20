/** Placeholder card listing what a page will contain in a later phase. */
export function ComingSoon({ phase, items }: { phase: string; items: string[] }) {
  return (
    <div className="rounded-xl border border-dashed border-zinc-300 bg-white p-6">
      <p className="text-sm font-medium text-zinc-500">Coming in {phase}</p>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-zinc-700">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}
