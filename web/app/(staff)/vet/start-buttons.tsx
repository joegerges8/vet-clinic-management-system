"use client";

import { LoaderIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";

import { DOCTOR_CHANGED_EVENT } from "@/components/current-doctor";
import { Button } from "@/components/ui/button";
import type { Doctor } from "@/lib/board";

import { startVisit } from "./actions";

/**
 * One Start button per doctor: the vets share one login, so the doctor who takes the patient
 * clicks their own name. A doctor already with a patient is greyed out (one patient at a time).
 * `busy` maps a doctor's id to the pet they are with.
 */
export function StartButtons({
  visitId,
  doctors,
  busy,
  then = "open",
}: {
  visitId: string;
  doctors: Doctor[];
  busy: Record<string, string>;
  /** "open": go to the visit form; "refresh": stay on the visit page (the action brings it updated). */
  then?: "open" | "refresh";
}) {
  const router = useRouter();
  const [starting, startStarting] = useTransition();
  /** The doctor clicked last: their button shows that the visit is opening. */
  const [chosen, setChosen] = useState("");

  // Fetch the visit page's frame ahead, so it appears as soon as the visit has started.
  useEffect(() => {
    if (then === "open") router.prefetch(`/vet/visits/${visitId}`);
  }, [router, then, visitId]);

  function start(doctor: Doctor) {
    setChosen(doctor.id);
    startStarting(async () => {
      const result = await startVisit(visitId, doctor.id, then === "open");
      if ("error" in result) {
        toast.error(result.error);
        return;
      }
      if (then === "open") {
        // Its own transition: the buttons stay off until the visit is on screen.
        startStarting(() => router.push(`/vet/visits/${visitId}`));
      } else {
        toast.success(`Dr ${doctor.name} started the consultation.`);
        window.dispatchEvent(new Event(DOCTOR_CHANGED_EVENT)); // top bar shows the doctor
      }
    });
  }

  const allBusy = doctors.length > 0 && doctors.every((d) => busy[d.id]);

  return (
    <div className="flex flex-wrap items-center justify-end gap-1.5">
      <span className="text-xs text-muted-foreground">{allBusy ? "All doctors are busy" : "Start:"}</span>
      {doctors.map((d) => (
        <Button
          key={d.id}
          size="sm"
          disabled={starting || !!busy[d.id]}
          title={busy[d.id] ? `Dr ${d.name} is with ${busy[d.id]}` : `Dr ${d.name} takes this patient`}
          onClick={() => start(d)}
        >
          {starting && chosen === d.id && <LoaderIcon className="animate-spin" />} Dr {d.name}
        </Button>
      ))}
    </div>
  );
}
