"use client";

import { FileClockIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { addDays, pastVaccinationSchema, type CatalogOption } from "@/lib/vet";

import { addPastVaccination } from "./actions";

export const SELECT_CLASS =
  "h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50";

const OTHER = "other";

/**
 * "Old vaccine" button: records a dose from the pet's paper booklet, with no visit and no bill.
 * The vaccine status and WhatsApp reminders then take it into account.
 */
export function OldVaccineDialog({ petId, vaccines, today }: { petId: string; vaccines: CatalogOption[]; today: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState("");
  const [name, setName] = useState("");
  const [dateGiven, setDateGiven] = useState("");
  const [nextDue, setNextDue] = useState("");
  const [dueTouched, setDueTouched] = useState(false);
  const [batchNo, setBatchNo] = useState("");
  const [error, setError] = useState("");
  const [saving, startSaving] = useTransition();

  /** Suggests the next due date from the vaccine's validity, until the vet types their own. */
  function suggestDue(vaccineId: string, given: string) {
    if (dueTouched) return;
    const days = vaccines.find((v) => v.id === vaccineId)?.validDays;
    setNextDue(given && days ? addDays(given, days) : "");
  }

  function reset() {
    setChoice("");
    setName("");
    setDateGiven("");
    setNextDue("");
    setDueTouched(false);
    setBatchNo("");
    setError("");
  }

  function submit() {
    const input = {
      catalogItemId: choice === OTHER ? "" : choice,
      vaccineName: choice === OTHER ? name : "",
      dateGiven,
      nextDueDate: nextDue,
      batchNo,
    };
    if (!choice) {
      setError("Choose the vaccine.");
      return;
    }
    const parsed = pastVaccinationSchema.safeParse(input);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the form.");
      return;
    }
    if (dateGiven > today) {
      setError("The date given cannot be in the future.");
      return;
    }
    startSaving(async () => {
      const result = await addPastVaccination(petId, input);
      if ("error" in result) {
        setError(result.error);
        return;
      }
      toast.success("Old vaccine recorded.");
      setOpen(false);
      reset();
      router.refresh();
    });
  }

  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        <FileClockIcon /> Old vaccine
      </Button>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (saving) return;
          setOpen(next);
          if (!next) reset();
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Vaccine from paper records</DialogTitle>
            <DialogDescription>For doses given before this system, or at another clinic. Nothing is billed.</DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor={`old-vacc-${petId}`}>Vaccine</Label>
              <select
                id={`old-vacc-${petId}`}
                className={SELECT_CLASS}
                value={choice}
                onChange={(e) => {
                  setChoice(e.target.value);
                  setError("");
                  suggestDue(e.target.value, dateGiven);
                }}
              >
                <option value="">Choose…</option>
                {vaccines.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
                <option value={OTHER}>Other (type the name)</option>
              </select>
              {choice === OTHER && (
                <Input
                  placeholder="Vaccine name"
                  value={name}
                  maxLength={100}
                  onChange={(e) => {
                    setName(e.target.value);
                    setError("");
                  }}
                />
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor={`old-given-${petId}`}>Date given</Label>
                <Input
                  id={`old-given-${petId}`}
                  type="date"
                  max={today}
                  value={dateGiven}
                  onChange={(e) => {
                    setDateGiven(e.target.value);
                    setError("");
                    suggestDue(choice, e.target.value);
                  }}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor={`old-due-${petId}`}>Next due (optional)</Label>
                <Input
                  id={`old-due-${petId}`}
                  type="date"
                  value={nextDue}
                  onChange={(e) => {
                    setNextDue(e.target.value);
                    setDueTouched(true);
                    setError("");
                  }}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor={`old-batch-${petId}`}>Batch number (optional)</Label>
              <Input id={`old-batch-${petId}`} value={batchNo} maxLength={60} onChange={(e) => setBatchNo(e.target.value)} />
            </div>
          </div>

          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={submit} disabled={saving}>
              {saving ? "Saving…" : "Save vaccine"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
