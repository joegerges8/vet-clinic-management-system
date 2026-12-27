"use client";

import { ReceiptTextIcon, StethoscopeIcon, TriangleAlertIcon } from "lucide-react";
import Link from "next/link";

import { LiveIndicator } from "@/components/live-indicator";
import { PetFace, speciesLabel } from "@/components/pet-face";
import { buttonVariants } from "@/components/ui/button";
import type { BoardVisit } from "@/lib/board";
import { formatDate, formatMoney, formatPhone } from "@/lib/format";
import { stayDay } from "@/lib/hospital";
import { useLiveBoard } from "@/lib/use-live-board";

/** The hospitalized patients, updating live. Vets open the visit form; reception opens the notes, bill and checkout. */
export function HospitalList({
  initial,
  canTreat,
  canCheckout,
}: {
  initial: BoardVisit[];
  canTreat: boolean;
  canCheckout: boolean;
}) {
  const { visits, live, now } = useLiveBoard(initial, "hospitalization");
  const patients = visits.filter((v) => v.status === "hospitalized");

  return (
    <section className="space-y-2" aria-label="Hospitalized patients">
      <div className="flex justify-end">
        <LiveIndicator state={live} />
      </div>
      {patients.length === 0 ? (
        <p className="rounded-xl border border-dashed bg-white p-4 text-sm text-muted-foreground">
          No hospitalized patients. A vet adds one with the &quot;Hospitalize&quot; button, beside &quot;Finish&quot; on the visit.
        </p>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {patients.map((v) => (
            <PatientCard key={v.id} visit={v} now={now} canTreat={canTreat} canCheckout={canCheckout} />
          ))}
        </ul>
      )}
    </section>
  );
}

function PatientCard({
  visit: v,
  now,
  canTreat,
  canCheckout,
}: {
  visit: BoardVisit;
  now: number | null;
  canTreat: boolean;
  canCheckout: boolean;
}) {
  const since = v.hospitalizedAt ?? v.arrivedAt;
  return (
    <li className="flex min-w-0 flex-col gap-3 rounded-xl border bg-card p-4">
      <div className="flex items-start gap-3">
        <PetFace species={v.species} />
        <div className="min-w-0 flex-1">
          <div className="text-base font-semibold wrap-break-word">
            {v.petName}
            <span className="sr-only"> ({speciesLabel(v.species)})</span>
          </div>
          <Link href={`/customers/${v.ownerId}`} className="text-sm text-muted-foreground wrap-break-word hover:underline">
            {v.ownerName}
          </Link>
          {v.phone && v.phone !== "0" && <div className="text-sm text-muted-foreground">{formatPhone(v.phone)}</div>}
        </div>
        <div className="shrink-0 text-right">
          {now !== null && <div className="text-sm font-semibold">Day {stayDay(since, new Date(now))}</div>}
          <div className="text-xs text-muted-foreground">Since {formatDate(since)}</div>
        </div>
      </div>

      <div className="flex-1 space-y-2 text-sm">
        <p className="line-clamp-2">{v.reason}</p>
        {v.allergies && (
          <p className="inline-flex items-start gap-1 rounded-md bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-800">
            <TriangleAlertIcon className="mt-0.5 size-3 shrink-0" /> Allergies: {v.allergies}
          </p>
        )}
        <div className="rounded-lg bg-muted/60 px-3 py-2">
          <div className="text-xs text-muted-foreground">{v.lastNote ? `Last note · ${formatDate(v.lastNote.day)}` : "Last note"}</div>
          <p className="line-clamp-3 whitespace-pre-line">{v.lastNote?.note ?? "No daily notes yet."}</p>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="font-medium text-primary">{v.doctorName && `Dr ${v.doctorName}`}</span>
        <span className="text-muted-foreground">
          To pay so far <span className="font-semibold text-foreground tabular-nums">{formatMoney(v.balance)}</span>
        </span>
      </div>
      <div className="flex gap-2">
        {canTreat && (
          <Link href={`/vet/visits/${v.id}`} className={buttonVariants({ size: "lg", className: "flex-1 font-semibold" })}>
            <StethoscopeIcon /> Open
          </Link>
        )}
        {canCheckout && (
          <Link
            href={`/reception/visits/${v.id}/checkout`}
            className={buttonVariants({ size: "lg", variant: canTreat ? "outline" : "default", className: "flex-1 font-semibold" })}
          >
            <ReceiptTextIcon /> Open &amp; checkout
          </Link>
        )}
      </div>
    </li>
  );
}
