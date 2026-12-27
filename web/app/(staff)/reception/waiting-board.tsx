"use client";

import { ReceiptTextIcon, TriangleAlertIcon } from "lucide-react";
import Link from "next/link";

import { LiveIndicator } from "@/components/live-indicator";
import { PetFace, speciesLabel } from "@/components/pet-face";
import { buttonVariants } from "@/components/ui/button";
import type { BoardVisit } from "@/lib/board";
import { formatMoney, formatTime } from "@/lib/format";
import { minutesSince, useLiveBoard } from "@/lib/use-live-board";
import type { VisitStatus } from "@/lib/visit";

import { CancelVisitDialog } from "../customers/cancel-visit-dialog";

const COLUMNS: { status: VisitStatus; title: string; column: string; dot: string; empty: string }[] = [
  { status: "waiting", title: "Waiting", column: "bg-[#fbf1dc]", dot: "bg-[#d98a00]", empty: "Nobody waiting." },
  { status: "in_consultation", title: "With the vet", column: "bg-[#e3effa]", dot: "bg-[#1f7fd1]", empty: "No consultations right now." },
  { status: "ready_for_payment", title: "Ready to pay", column: "bg-[#ece6fa]", dot: "bg-[#7a4fd0]", empty: "Nobody to check out." },
];

/**
 * Reception waiting board: three columns of open visits that update live.
 * `initial` comes from the server so the board shows at once.
 */
export function WaitingBoard({ initial }: { initial: BoardVisit[] }) {
  const { visits, live, now } = useLiveBoard(initial, "waiting-board");

  return (
    <section className="space-y-2" aria-label="Waiting board">
      <div className="flex justify-end">
        <LiveIndicator state={live} />
      </div>
      <div className="grid items-start gap-4 md:grid-cols-3">
        {COLUMNS.map((col) => {
          const cards = visits.filter((v) => v.status === col.status);
          return (
            <div key={col.status} className={`min-w-0 space-y-3 rounded-2xl p-3 ${col.column}`}>
              <div className="flex items-center gap-2 px-1">
                <span className={`size-2.5 rounded-full ${col.dot}`} />
                <h2 className="font-semibold">{col.title}</h2>
                <span className="ml-auto font-semibold tabular-nums">{cards.length}</span>
              </div>
              {cards.length === 0 ? (
                <p className="px-1 pt-1 pb-3 text-sm text-foreground/70">{col.empty}</p>
              ) : (
                <ul className="space-y-3">
                  {cards.map((v) => (
                    <BoardCard key={v.id} visit={v} now={now} />
                  ))}
                </ul>
              )}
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
    <li className="rounded-xl border bg-card transition-shadow hover:shadow-sm">
      <Link href={`/customers/${v.ownerId}`} className="block space-y-2 rounded-t-xl px-3 pt-3">
        <div className="flex items-center gap-3">
          <PetFace species={v.species} />
          <div className="min-w-0 flex-1">
            <div className="text-base leading-snug font-semibold wrap-break-word">
              {v.petName}
              <span className="sr-only"> ({speciesLabel(v.species)})</span>
            </div>
            <div className="text-sm text-muted-foreground wrap-break-word">{v.ownerName}</div>
          </div>
          <div className="shrink-0 text-right tabular-nums">
            {now !== null && <div className="text-sm font-semibold">{minutesSince(since, now)}</div>}
            <div className="text-xs text-muted-foreground">
              {label} {formatTime(since)}
            </div>
          </div>
        </div>
        <p className="line-clamp-2 text-sm">{v.reason}</p>
        {v.allergies && !v.counterSale && (
          <p className="inline-flex items-start gap-1 rounded-md bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-800">
            <TriangleAlertIcon className="mt-0.5 size-3 shrink-0" /> Allergies: {v.allergies}
          </p>
        )}
      </Link>
      <div className="flex min-h-9 items-center justify-between gap-2 px-3 py-1.5">
        <span className="text-sm font-medium text-primary">{v.doctorName && `Dr ${v.doctorName}`}</span>
        <CancelVisitDialog visitId={v.id} petName={v.petName} what={v.counterSale ? "bill" : "visit"} />
      </div>
      {v.status === "ready_for_payment" && (
        <div className="px-3 pb-3">
          <Link href={`/reception/visits/${v.id}/checkout`} className={buttonVariants({ size: "lg", className: "w-full font-semibold" })}>
            <ReceiptTextIcon /> Checkout · {formatMoney(v.balance)}
          </Link>
        </div>
      )}
    </li>
  );
}
