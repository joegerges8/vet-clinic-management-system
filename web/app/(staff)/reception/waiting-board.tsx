"use client";

import { ReceiptTextIcon, TriangleAlertIcon } from "lucide-react";
import Link from "next/link";

import { LiveIndicator } from "@/components/live-indicator";
import { buttonVariants } from "@/components/ui/button";
import type { BoardVisit } from "@/lib/board";
import { formatMoney, formatTime } from "@/lib/format";
import { minutesSince, useLiveBoard } from "@/lib/use-live-board";
import type { VisitStatus } from "@/lib/visit";

import { CancelVisitDialog } from "../customers/cancel-visit-dialog";

const COLUMNS: { status: VisitStatus; title: string; accent: string; empty: string }[] = [
  { status: "waiting", title: "Waiting", accent: "border-t-amber-400", empty: "Nobody waiting." },
  { status: "in_consultation", title: "With the vet", accent: "border-t-sky-400", empty: "No consultations right now." },
  { status: "ready_for_payment", title: "Ready to pay", accent: "border-t-violet-400", empty: "Nobody to check out." },
];

/**
 * Reception waiting board: three columns of open visits that update live.
 * `initial` comes from the server so the board shows at once.
 */
export function WaitingBoard({ initial }: { initial: BoardVisit[] }) {
  const { visits, live, now } = useLiveBoard(initial, "waiting-board");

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
            {v.counterSale ? (
              v.ownerName
            ) : (
              <>
                {v.petName} <span className="text-xs font-normal text-muted-foreground">({v.species})</span>
              </>
            )}
          </span>
          <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
            {label} {formatTime(since)}
            {now !== null && <span className="ml-1 font-medium text-foreground">· {minutesSince(since, now)}</span>}
          </span>
        </div>
        {!v.counterSale && <div className="text-sm text-muted-foreground">{v.ownerName}</div>}
        <div className="mt-1 line-clamp-2 text-sm">{v.reason}</div>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
          {v.doctorName && <span className="rounded bg-sky-50 px-1.5 py-0.5 text-sky-900">Dr {v.doctorName}</span>}
          {v.allergies && !v.counterSale && (
            <span className="inline-flex items-center gap-1 rounded bg-red-50 px-1.5 py-0.5 text-red-800">
              <TriangleAlertIcon className="size-3" /> {v.allergies}
            </span>
          )}
        </div>
      </Link>
      <div className="flex items-center justify-end gap-1 px-1 pb-1">
        <CancelVisitDialog visitId={v.id} petName={v.counterSale ? v.ownerName : v.petName} what={v.counterSale ? "bill" : "visit"} />
        {v.status === "ready_for_payment" && (
          <Link href={`/reception/visits/${v.id}/checkout`} className={buttonVariants({ size: "sm" })}>
            <ReceiptTextIcon /> Checkout · {formatMoney(v.balance)}
          </Link>
        )}
      </div>
    </li>
  );
}
