"use client";

import { ArrowLeftRightIcon, StethoscopeIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { DOCTOR_CHANGED_EVENT } from "@/components/current-doctor";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { Doctor } from "@/lib/board";

import { switchDoctor } from "../../actions";

/**
 * The doctor treating this patient, and "Switch doctor" to hand the patient over
 * (e.g. Dr Vera has to leave and Dr Hayat takes over). Everything recorded so far stays.
 * `busy` maps a doctor's id to the pet they are with; busy doctors cannot take over.
 */
export function SwitchDoctor({
  visitId,
  petName,
  current,
  doctors,
  busy,
  canSwitch,
}: {
  visitId: string;
  petName: string;
  current: Doctor | null;
  doctors: Doctor[];
  busy: Record<string, string>;
  /** Only while the patient is with the vet. */
  canSwitch: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startPending] = useTransition();
  const others = doctors.filter((d) => d.id !== current?.id);

  function choose(doctor: Doctor) {
    startPending(async () => {
      const result = await switchDoctor(visitId, doctor.id);
      if ("error" in result) {
        toast.error(result.error);
        return;
      }
      toast.success(`Dr ${doctor.name} has taken over ${petName}.`);
      setOpen(false);
      window.dispatchEvent(new Event(DOCTOR_CHANGED_EVENT)); // sidebar shows the new doctor
      router.refresh();
    });
  }

  if (!current) return null;

  return (
    <div className="flex items-center gap-2">
      <span className="inline-flex items-center gap-1.5 rounded-lg bg-secondary px-2.5 py-1 text-sm font-medium text-secondary-foreground">
        <StethoscopeIcon className="size-4" /> Dr {current.name}
      </span>
      {canSwitch && others.length > 0 && (
        <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
          <ArrowLeftRightIcon /> Switch doctor
        </Button>
      )}

      <Dialog open={open} onOpenChange={(next) => !pending && setOpen(next)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Who takes over {petName}?</DialogTitle>
            <DialogDescription>
              Dr {current.name} hands {petName} over. The exam, vaccines, prescriptions and bill stay as they are.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            {others.map((d) => (
              <Button
                key={d.id}
                variant="outline"
                className="h-11 justify-between text-base"
                disabled={pending || !!busy[d.id]}
                onClick={() => choose(d)}
              >
                <span>Dr {d.name}</span>
                <span className="text-xs font-normal text-muted-foreground">
                  {busy[d.id] ? `With ${busy[d.id]}` : "Free"}
                </span>
              </Button>
            ))}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={pending}>
              Cancel
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
