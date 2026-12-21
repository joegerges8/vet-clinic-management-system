import type { LiveState } from "@/lib/use-live-board";

/** Green "Live" dot next to lists that update by themselves. */
export function LiveIndicator({ state }: { state: LiveState }) {
  const style = {
    live: { dot: "bg-emerald-500", text: "Live" },
    connecting: { dot: "bg-zinc-400", text: "Connecting…" },
    offline: { dot: "bg-red-500", text: "Not live: refresh the page" },
  }[state];
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
      <span className={`size-2 rounded-full ${style.dot}`} /> {style.text}
    </span>
  );
}
