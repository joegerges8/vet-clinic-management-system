"use client";

import { StethoscopeIcon, TriangleAlertIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

import { openVisit } from "./visit-actions";

/** One-tap reasons reception picks most often. Several can be chosen. */
const QUICK_REASONS = [
  "Vaccination",
  "Check-up",
  "Sick / not eating",
  "Vomiting / diarrhoea",
  "Skin / ears",
  "Injury",
  "Follow-up",
  "Surgery",
  "Grooming",
] as const;

export type VetOption = { id: string; name: string };

/**
 * "Open visit" button for a pet, with a dialog to pick the reason and, optionally, a vet.
 * The visit then appears on the waiting board.
 */
export function OpenVisitDialog({
  petId,
  petName,
  allergies,
  vets,
}: {
  petId: string;
  petName: string;
  allergies: string | null;
  vets: VetOption[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState<string[]>([]);
  const [details, setDetails] = useState("");
  const [vetId, setVetId] = useState("");
  const [error, setError] = useState("");
  const [saving, startSaving] = useTransition();

  const reason = [chosen.join(", "), details.trim()].filter(Boolean).join(" — ");

  function toggle(r: string) {
    setChosen((list) => (list.includes(r) ? list.filter((x) => x !== r) : [...list, r]));
    setError("");
  }

  function reset() {
    setChosen([]);
    setDetails("");
    setVetId("");
    setError("");
  }

  function submit() {
    if (!reason) {
      setError("Choose or write a reason for the visit.");
      return;
    }
    startSaving(async () => {
      const result = await openVisit({ petId, reason, vetId });
      if ("error" in result) {
        setError(result.error);
        return;
      }
      toast.success(`${petName} is on the waiting list.`);
      setOpen(false);
      reset();
      router.refresh();
    });
  }

  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        <StethoscopeIcon /> Open visit
      </Button>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (saving) return;
          setOpen(next);
          if (!next) reset();
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Open a visit for {petName}</DialogTitle>
            <DialogDescription>The visit goes on the waiting list for the vet.</DialogDescription>
          </DialogHeader>

          {allergies && (
            <p className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-2 text-sm text-red-800">
              <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" /> Allergies: {allergies}
            </p>
          )}

          <div className="space-y-2">
            <Label>Reason</Label>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Quick reasons">
              {QUICK_REASONS.map((r) => {
                const on = chosen.includes(r);
                return (
                  <button
                    key={r}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggle(r)}
                    className={
                      "h-8 rounded-lg border px-3 text-sm transition-colors " +
                      (on ? "border-primary bg-primary text-primary-foreground" : "hover:bg-zinc-50")
                    }
                  >
                    {r}
                  </button>
                );
              })}
            </div>
            <Textarea
              rows={2}
              placeholder="Details (optional), e.g. limping on the left back leg since yesterday"
              value={details}
              onChange={(e) => {
                setDetails(e.target.value);
                setError("");
              }}
              maxLength={400}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor={`vet-${petId}`}>Vet</Label>
            <select
              id={`vet-${petId}`}
              value={vetId}
              onChange={(e) => setVetId(e.target.value)}
              className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <option value="">Any vet (first available)</option>
              {vets.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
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
              {saving ? "Opening…" : "Open visit"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
