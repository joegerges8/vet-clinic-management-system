"use client";

import { ChevronRightIcon, TriangleAlertIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { LiveIndicator } from "@/components/live-indicator";
import { buttonVariants } from "@/components/ui/button";
import { loadSeenToday, type BoardVisit, type Doctor, type SeenVisit } from "@/lib/board";
import { formatTime } from "@/lib/format";
import { petAge } from "@/lib/pet";
import { createClient } from "@/lib/supabase/client";
import { minutesSince, useLiveBoard } from "@/lib/use-live-board";
import { VISIT_STATUS_CLASS, VISIT_STATUS_LABEL } from "@/lib/visit";

import { CancelVisitDialog } from "../customers/cancel-visit-dialog";
import { StartButtons } from "./start-buttons";

/**
 * The vets' list of today's patients, updating live: who is waiting (oldest first), and who was
 * seen today (patients a doctor is still with come first). The vets share one login: a waiting patient is taken
 * by clicking the doctor's name; each doctor treats one patient at a time.
 */
export function PatientList({
  initial,
  initialSeen,
  since,
  today,
  doctors,
  canStart,
}: {
  initial: BoardVisit[];
  initialSeen: SeenVisit[];
  /** Midnight today (Beirut), as a UTC timestamp. */
  since: string;
  today: string;
  doctors: Doctor[];
  /** False for admins: they see who is waiting but cannot take a patient. */
  canStart: boolean;
}) {
  const { visits, live, now } = useLiveBoard(initial, "vet-patients");
  const [seen, setSeen] = useState(initialSeen);

  // Any change to the visits (e.g. a doctor finishes one) also refreshes "Seen today".
  useEffect(() => {
    let cancelled = false;
    loadSeenToday(createClient(), since)
      .then((rows) => !cancelled && setSeen(rows))
      .catch(() => {}); // keep the last list; the live indicator shows connection problems
    return () => {
      cancelled = true;
    };
  }, [visits, since]);

  const inConsultation = visits.filter((v) => v.status === "in_consultation");
  const waiting = visits.filter((v) => v.status === "waiting");
  // Doctor id → the pet they are with (one patient at a time; the database enforces it too).
  const busy: Record<string, string> = {};
  for (const v of inConsultation) if (v.doctorId) busy[v.doctorId] = v.petName;

  return (
    <div className="space-y-6">
      <LiveIndicator state={live} />

      <Section title="Waiting" count={waiting.length} empty="Nobody is waiting.">
        {waiting.map((v) => (
          <Row key={v.id} visit={v} today={today} now={now}>
            {canStart && <StartButtons visitId={v.id} doctors={doctors} busy={busy} />}
            <CancelVisitDialog visitId={v.id} petName={v.petName} />
          </Row>
        ))}
      </Section>

      <Section title="Seen today" count={seen.length} empty="Patients taken today will be listed here.">
        {seen.map((v) => (
          <SeenRow key={v.id} visit={v} />
        ))}
      </Section>
    </div>
  );
}

function Section({
  title,
  count,
  empty,
  children,
}: {
  title: string;
  count: number;
  empty: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-2">
      <h2 className="flex items-center gap-2 text-lg font-semibold">
        {title}
        <span className="rounded-full bg-zinc-100 px-2 text-sm font-normal tabular-nums">{count}</span>
      </h2>
      {count === 0 ? (
        <p className="rounded-xl border border-dashed bg-white p-4 text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul className="divide-y rounded-xl border bg-white">{children}</ul>
      )}
    </section>
  );
}

/** A waiting patient; `children` is the Start and Cancel buttons. */
function Row({
  visit: v,
  today,
  now,
  children,
}: {
  visit: BoardVisit;
  today: string;
  now: number | null;
  children: React.ReactNode;
}) {
  const waiting = v.status === "waiting";
  const since = waiting ? v.arrivedAt : (v.startedAt ?? v.arrivedAt);
  const age = petAge(v.birthDate, today);

  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <span className="text-base font-medium">{v.petName}</span>
          <span className="text-sm text-muted-foreground">
            {[v.species === "cat" ? "Cat" : "Dog", age].filter(Boolean).join(" · ")}
          </span>
          <span className="text-sm text-muted-foreground">— {v.ownerName}</span>
        </div>
        <p className="line-clamp-2 text-sm">{v.reason}</p>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
          {v.allergies && (
            <span className="inline-flex items-center gap-1 rounded bg-red-50 px-1.5 py-0.5 font-medium text-red-800">
              <TriangleAlertIcon className="size-3" /> Allergies: {v.allergies}
            </span>
          )}
          {!waiting && v.doctorName && (
            <span className="rounded bg-teal-50 px-1.5 py-0.5 font-medium text-teal-900">Dr {v.doctorName}</span>
          )}
        </div>
      </div>

      <div className="text-right text-xs text-muted-foreground tabular-nums">
        {waiting ? "Arrived" : "Started"} {formatTime(since)}
        {now !== null && <div className="text-sm font-medium text-foreground">{minutesSince(since, now)}</div>}
        <div className={v.doctorName ? "mt-0.5 font-medium text-teal-800" : "mt-0.5"}>
          {v.doctorName ? `With Dr ${v.doctorName}` : "No doctor yet"}
        </div>
      </div>

      {children}
    </li>
  );
}

/** A patient taken today (still with a doctor, or finished): opens the visit; the owner's name opens their profile. */
function SeenRow({ visit: v }: { visit: SeenVisit }) {
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5">
      <span className="w-12 text-sm text-muted-foreground tabular-nums">{formatTime(v.startedAt)}</span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <span className="font-medium">{v.petName}</span>
          <span className="text-sm text-muted-foreground">({v.species === "cat" ? "Cat" : "Dog"}) —</span>
          <Link href={`/customers/${v.ownerId}`} className="text-sm text-muted-foreground hover:text-foreground hover:underline">
            {v.ownerName}
          </Link>
        </div>
        <p className="truncate text-sm text-muted-foreground" title={v.diagnosis ?? v.reason}>
          {v.diagnosis || v.reason}
        </p>
      </div>
      {v.doctorName && <span className="text-sm text-muted-foreground">Dr {v.doctorName}</span>}
      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${VISIT_STATUS_CLASS[v.status]}`}>
        {VISIT_STATUS_LABEL[v.status]}
      </span>
      {v.status === "in_consultation" && <CancelVisitDialog visitId={v.id} petName={v.petName} />}
      <Link
        href={`/vet/visits/${v.id}`}
        className={buttonVariants({ variant: v.status === "in_consultation" ? "default" : "outline", size: "sm" })}
      >
        Open <ChevronRightIcon />
      </Link>
    </li>
  );
}
