"use client";

import { BellIcon, XIcon } from "lucide-react";
import { useOptimistic, useTransition } from "react";
import { toast } from "sonner";

import { setLineReminder } from "@/app/bill-actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatDate } from "@/lib/format";
import { addDays, addMonthsDays, FIRST_REMINDER_DAYS, reminderPeriod, type ReminderOption } from "@/lib/vet";

/** The reminder of a deworming, tick or flea item sold on a counter bill. */
export type LineReminderInfo = {
  /** "Remind after" choices of the item; empty: only a date can be chosen. */
  options: ReminderOption[];
  /** When the next dose is due; null: no reminder chosen. */
  nextDue: string | null;
};

/** Under a bill line: when to remind the client. Saved as soon as it is chosen. */
export function LineReminder({
  visitId,
  itemId,
  name,
  today,
  readOnly,
  options,
  nextDue: saved,
}: LineReminderInfo & { visitId: string; itemId: string; name: string; today: string; readOnly: boolean }) {
  const [pending, startTransition] = useTransition();
  const [nextDue, showNextDue] = useOptimistic(saved);
  const minDate = addDays(today, FIRST_REMINDER_DAYS);

  function save(due: string | null) {
    if (due === nextDue) return;
    startTransition(async () => {
      showNextDue(due);
      try {
        const result = await setLineReminder(visitId, itemId, due ?? "");
        if ("error" in result) toast.error(result.error);
      } catch {
        toast.error("The reminder could not be saved. Check the connection and try again.");
      }
    });
  }

  if (readOnly) {
    if (!nextDue) return null;
    return (
      <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
        <BellIcon className="size-3" /> Next due {formatDate(nextDue)}
      </p>
    );
  }

  return (
    <div className="mt-1.5 mb-1 flex flex-wrap items-center gap-1.5 text-xs" role="group" aria-label={`Reminder for ${name}`}>
      <span className={`inline-flex items-center gap-1 ${options.length > 0 && !nextDue ? "font-medium text-amber-700" : "text-muted-foreground"}`}>
        <BellIcon className="size-3.5" /> {options.length > 0 ? "Remind the client after" : "Remind the client: next due"}
      </span>
      {options.map((o) => {
        const due = addMonthsDays(today, o.months, o.days);
        const selected = due === nextDue;
        return (
          <button
            key={o.id}
            type="button"
            aria-pressed={selected}
            disabled={pending}
            onClick={() => save(due)}
            className={
              "h-7 rounded-lg border px-2.5 transition-colors " +
              (selected ? "border-teal-700 bg-teal-700 text-white" : "bg-white hover:bg-zinc-100")
            }
          >
            {reminderPeriod(o)}
          </button>
        );
      })}
      {options.length > 0 && <span className="text-muted-foreground">or next due</span>}
      <Input
        key={nextDue ?? ""}
        type="date"
        aria-label={`Next due date of ${name}`}
        min={minDate}
        defaultValue={nextDue ?? ""}
        disabled={pending}
        // While a year is being typed the date is incomplete (0002, 0020...): wait for a real one.
        onChange={(e) => e.target.value >= minDate && save(e.target.value)}
        className="h-7 w-36 bg-white text-xs"
      />
      {nextDue && (
        <Button variant="ghost" size="xs" className="text-muted-foreground" disabled={pending} onClick={() => save(null)}>
          <XIcon /> No reminder
        </Button>
      )}
    </div>
  );
}
