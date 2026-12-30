"use client";

import { XIcon } from "lucide-react";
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

import { cancelVisit } from "./visit-actions";

const QUICK_REASONS = ["Customer left", "Opened by mistake", "Rebooked for another day"] as const;

/** Small "Cancel" button that asks why, then cancels the visit (or, with `what`, a counter bill). */
export function CancelVisitDialog({
  visitId,
  petName,
  what = "visit",
  beforeCancel,
  goTo,
}: {
  visitId: string;
  petName: string;
  what?: "visit" | "bill";
  /** Runs just before cancelling (the vet's form finishes its autosave, so nothing is saved after the visit is cancelled). */
  beforeCancel?: () => Promise<unknown>;
  /** Page to open once cancelled; by default the current page is refreshed. */
  goTo?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [saving, startSaving] = useTransition();

  const reason = [chosen, note.trim()].filter(Boolean).join(" — ");

  function reset() {
    setChosen("");
    setNote("");
    setError("");
  }

  function submit() {
    if (!reason) {
      setError(`Choose or write why the ${what} is cancelled.`);
      return;
    }
    startSaving(async () => {
      await beforeCancel?.();
      const result = await cancelVisit({ visitId, reason });
      if ("error" in result) {
        setError(result.error);
        return;
      }
      toast.success(`${what === "bill" ? "Bill" : "Visit"} for ${petName} cancelled.`);
      setOpen(false);
      reset();
      if (goTo) router.push(goTo);
      else router.refresh();
    });
  }

  return (
    <>
      <Button variant="ghost" size="xs" className="text-muted-foreground hover:text-destructive" onClick={() => setOpen(true)}>
        <XIcon /> Cancel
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
            <DialogTitle>Cancel the {what} for {petName}?</DialogTitle>
            <DialogDescription>
              {what === "bill"
                ? "Its items, and any reminders they created, are deleted."
                : "Everything recorded in this visit is deleted: vaccines, deworming and their reminders, the consultation, prescriptions and the bill."}{" "}
              Only the cancelled {what} and its reason stay in the history.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2">
            <Label>Why?</Label>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Reason">
              {QUICK_REASONS.filter((r) => what === "visit" || r !== "Rebooked for another day").map((r) => (
                <button
                  key={r}
                  type="button"
                  role="radio"
                  aria-checked={chosen === r}
                  onClick={() => {
                    setChosen(chosen === r ? "" : r);
                    setError("");
                  }}
                  className={
                    "h-8 rounded-lg border px-3 text-sm transition-colors " +
                    (chosen === r ? "border-primary bg-primary text-primary-foreground" : "hover:bg-zinc-50")
                  }
                >
                  {r}
                </button>
              ))}
            </div>
            <Textarea
              rows={2}
              placeholder="Note (optional)"
              value={note}
              maxLength={250}
              onChange={(e) => {
                setNote(e.target.value);
                setError("");
              }}
            />
          </div>

          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={saving}>
              Keep the {what}
            </Button>
            <Button variant="destructive" onClick={submit} disabled={saving}>
              {saving ? "Cancelling…" : `Cancel ${what}`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
