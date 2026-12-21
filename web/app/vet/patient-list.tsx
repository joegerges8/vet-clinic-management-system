"use client";

import { ChevronRightIcon, PlayIcon, TriangleAlertIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";

import { LiveIndicator } from "@/components/live-indicator";
import { Button, buttonVariants } from "@/components/ui/button";
import { loadSeenToday, type BoardVisit, type SeenVisit } from "@/lib/board";
import { formatTime } from "@/lib/format";
import { petAge } from "@/lib/pet";
import { createClient } from "@/lib/supabase/client";
import { minutesSince, useLiveBoard } from "@/lib/use-live-board";
import { VISIT_STATUS_CLASS, VISIT_STATUS_LABEL } from "@/lib/visit";

import { startVisit } from "./actions";

/**
 * The vet's list of today's patients, updating live: who is with a vet now, and who is waiting
 * (oldest first). Waiting patients belong to no vet: whoever clicks Start takes the patient.
 */
export function PatientList({
  initial,
  initialSeen,
  since,
  myId,
  today,
}: {
  initial: BoardVisit[];
  initialSeen: SeenVisit[];
  /** Midnight today (Beirut), as a UTC timestamp. */
  since: string;
  myId: string;
  today: string;
}) {
  const { visits, live, now } = useLiveBoard(initial, "vet-patients");
  const [seen, setSeen] = useState(initialSeen);

  // Any change to the visits (e.g. this vet finishes one) also refreshes "Your patients today".
  useEffect(() => {
    let cancelled = false;
    loadSeenToday(createClient(), myId, since)
      .then((rows) => !cancelled && setSeen(rows))
      .catch(() => {}); // keep the last list; the live indicator shows connection problems
    return () => {
      cancelled = true;
    };
  }, [visits, myId, since]);

  // My own consultations first, then the other vets'.
  const inConsultation = visits
    .filter((v) => v.status === "in_consultation")
    .sort((a, b) => Number(b.vetId === myId) - Number(a.vetId === myId));
  const waiting = visits.filter((v) => v.status === "waiting");
  // A vet treats one patient at a time (the database enforces it too).
  const myPatient = inConsultation.find((v) => v.vetId === myId);

  return (
    <div className="space-y-6">
      <LiveIndicator state={live} />

      <Section title="With the vet" count={inConsultation.length} empty="No consultations right now.">
        {inConsultation.map((v) => (
          <Row key={v.id} visit={v} today={today} now={now} mine={v.vetId === myId} />
        ))}
      </Section>

      <Section title="Waiting" count={waiting.length} empty="Nobody is waiting.">
        {myPatient && waiting.length > 0 && (
          <li className="bg-amber-50 px-4 py-2 text-sm text-amber-900">
            Finish {myPatient.petName}&apos;s visit to take the next patient.
          </li>
        )}
        {waiting.map((v) => (
          <Row key={v.id} visit={v} today={today} now={now} mine={v.vetId === myId} busy={!!myPatient} />
        ))}
      </Section>

      <Section title="Your patients today" count={seen.length} empty="Patients you finish today will be listed here.">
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

function Row({
  visit: v,
  today,
  now,
  mine,
  busy = false,
}: {
  visit: BoardVisit;
  today: string;
  now: number | null;
  mine: boolean;
  /** The vet is already with a patient, so cannot start another. */
  busy?: boolean;
}) {
  const router = useRouter();
  const [starting, startStarting] = useTransition();
  const waiting = v.status === "waiting";
  const since = waiting ? v.arrivedAt : (v.startedAt ?? v.arrivedAt);
  const age = petAge(v.birthDate, today);

  function start() {
    startStarting(async () => {
      const result = await startVisit(v.id);
      if ("error" in result) {
        toast.error(result.error);
        return;
      }
      router.push(`/vet/visits/${v.id}`);
    });
  }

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
          {!waiting && v.vetName && (
            <span className={`rounded px-1.5 py-0.5 ${mine ? "bg-teal-50 text-teal-900" : "bg-sky-50 text-sky-900"}`}>
              {mine ? "You" : `Dr ${v.vetName}`}
            </span>
          )}
        </div>
      </div>

      <div className="text-right text-xs text-muted-foreground tabular-nums">
        {waiting ? "Arrived" : "Started"} {formatTime(since)}
        {now !== null && <div className="text-sm font-medium text-foreground">{minutesSince(since, now)}</div>}
      </div>

      {waiting ? (
        <Button
          onClick={start}
          disabled={starting || busy}
          title={busy ? "Finish your current patient first" : undefined}
          className="min-w-24"
        >
          <PlayIcon /> {starting ? "Starting…" : "Start"}
        </Button>
      ) : (
        <Link href={`/vet/visits/${v.id}`} className={buttonVariants({ variant: mine ? "default" : "outline", className: "min-w-24" })}>
          Open <ChevronRightIcon />
        </Link>
      )}
    </li>
  );
}

/** A patient this vet treated earlier today: opens the visit; the owner's name opens their profile. */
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
      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${VISIT_STATUS_CLASS[v.status]}`}>
        {VISIT_STATUS_LABEL[v.status]}
      </span>
      <Link href={`/vet/visits/${v.id}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
        Open <ChevronRightIcon />
      </Link>
    </li>
  );
}
