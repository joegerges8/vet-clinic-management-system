"use client";

import { TriangleAlertIcon } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

import { loadBoard, type BoardVisit } from "@/lib/board";
import { formatTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/client";
import type { VisitStatus } from "@/lib/visit";

import { CancelVisitDialog } from "../customers/cancel-visit-dialog";

const COLUMNS: { status: VisitStatus; title: string; accent: string; empty: string }[] = [
  { status: "waiting", title: "Waiting", accent: "border-t-amber-400", empty: "Nobody waiting." },
  { status: "in_consultation", title: "With the vet", accent: "border-t-sky-400", empty: "No consultations right now." },
  { status: "ready_for_payment", title: "Ready to pay", accent: "border-t-violet-400", empty: "Nobody to check out." },
];

/** How often the "waiting 12 min" labels are refreshed. */
const TICK_MS = 30_000;

/**
 * Reception waiting board: three columns of open visits that update live.
 * `initial` comes from the server so the board shows at once; after that, every change
 * to a visit (opened, started by the vet, finished, cancelled) reloads it within a second.
 */
export function WaitingBoard({ initial }: { initial: BoardVisit[] }) {
  const [visits, setVisits] = useState(initial);
  const [live, setLive] = useState<"connecting" | "live" | "offline">("connecting");
  const [now, setNow] = useState<number | null>(null);
  const reloadTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const reload = useCallback(() => {
    // Several changes often arrive together (e.g. a visit and its timestamps): reload once.
    if (reloadTimer.current) clearTimeout(reloadTimer.current);
    reloadTimer.current = setTimeout(async () => {
      try {
        setVisits(await loadBoard(createClient()));
      } catch {
        setLive("offline");
      }
    }, 300);
  }, []);

  // Live updates from Supabase Realtime.
  useEffect(() => {
    const supabase = createClient();
    let cancelled = false;
    const channel = supabase.channel("waiting-board");

    (async () => {
      // Realtime checks the database's role rules, so it needs the logged-in user's token.
      const { data } = await supabase.auth.getSession();
      if (cancelled) return;
      if (data.session) supabase.realtime.setAuth(data.session.access_token);
      channel
        .on("postgres_changes", { event: "*", schema: "public", table: "visits" }, reload)
        .subscribe((status) => {
          if (status === "SUBSCRIBED") {
            setLive("live");
            reload(); // catch anything that changed between the server render and now
          } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
            setLive("offline");
          }
        });
    })();

    // Coming back to the tab (or the network) may have missed changes: reload.
    const onVisible = () => document.visibilityState === "visible" && reload();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", reload);

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", reload);
      if (reloadTimer.current) clearTimeout(reloadTimer.current);
      supabase.removeChannel(channel);
    };
  }, [reload]);

  // Clock for "waiting 12 min"; read only in the browser, after the first render.
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const id = setInterval(tick, TICK_MS);
    return () => clearInterval(id);
  }, []);

  return (
    <section className="space-y-3">
      <div className="flex items-center gap-3">
        <h2 className="text-xl font-semibold">Waiting board</h2>
        <LiveIndicator state={live} />
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {COLUMNS.map((col) => {
          const cards = visits.filter((v) => v.status === col.status);
          return (
            <div key={col.status} className={`rounded-xl border border-t-4 bg-white ${col.accent}`}>
              <div className="flex items-center justify-between border-b px-4 py-2">
                <h3 className="font-medium">{col.title}</h3>
                <span className="rounded-full bg-zinc-100 px-2 text-sm tabular-nums">{cards.length}</span>
              </div>
              <ul className="space-y-2 p-2">
                {cards.length === 0 && <li className="px-2 py-4 text-sm text-muted-foreground">{col.empty}</li>}
                {cards.map((v) => (
                  <BoardCard key={v.id} visit={v} now={now} />
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function BoardCard({ visit: v, now }: { visit: BoardVisit; now: number | null }) {
  const since =
    v.status === "waiting" ? v.arrivedAt : v.status === "in_consultation" ? (v.startedAt ?? v.arrivedAt) : (v.readyAt ?? v.arrivedAt);
  const label = v.status === "waiting" ? "Arrived" : v.status === "in_consultation" ? "Started" : "Ready";

  return (
    <li className="rounded-lg border hover:border-zinc-300">
      <Link href={`/customers/${v.ownerId}`} className="block rounded-t-lg px-3 pt-2 pb-1 hover:bg-zinc-50">
        <div className="flex items-baseline justify-between gap-2">
          <span className="font-medium">
            {v.petName} <span className="text-xs font-normal text-muted-foreground">({v.species})</span>
          </span>
          <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
            {label} {formatTime(since)}
            {now !== null && <span className="ml-1 font-medium text-foreground">· {minutesSince(since, now)}</span>}
          </span>
        </div>
        <div className="text-sm text-muted-foreground">{v.ownerName}</div>
        <div className="mt-1 line-clamp-2 text-sm">{v.reason}</div>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
          {v.vetName && <span className="rounded bg-sky-50 px-1.5 py-0.5 text-sky-900">Dr {v.vetName}</span>}
          {v.allergies && (
            <span className="inline-flex items-center gap-1 rounded bg-red-50 px-1.5 py-0.5 text-red-800">
              <TriangleAlertIcon className="size-3" /> {v.allergies}
            </span>
          )}
        </div>
      </Link>
      <div className="flex justify-end px-1 pb-1">
        <CancelVisitDialog visitId={v.id} petName={v.petName} />
      </div>
    </li>
  );
}

/** "4 min", "1 h 05". */
function minutesSince(iso: string, now: number): string {
  const min = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60_000));
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")}`;
}

function LiveIndicator({ state }: { state: "connecting" | "live" | "offline" }) {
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
