"use client";

import { BellIcon, Trash2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { dismissReminder, restoreReminder } from "@/app/reminder-actions";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/format";
import type { UpcomingReminder } from "@/lib/reminders";

/** The pet's coming vaccines and deworming, each on its own line. Deleting one keeps the vaccine and its due date. */
export function RemindersDue({
  petId,
  reminders,
  today,
  title = "Reminders due",
}: {
  petId: string;
  reminders: UpcomingReminder[];
  today: string;
  title?: string;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [, startTransition] = useTransition();

  function undo(r: UpcomingReminder) {
    startTransition(async () => {
      try {
        const result = await restoreReminder(petId, r.date, r.name);
        if ("error" in result) {
          toast.error(result.error);
          return;
        }
        router.refresh();
      } catch {
        toast.error("The reminder could not be put back. Check the connection and try again.");
      }
    });
  }

  function remove(r: UpcomingReminder) {
    setPending(true);
    startTransition(async () => {
      try {
        const result = await dismissReminder(petId, r.date, r.name);
        if ("error" in result) {
          toast.error(result.error);
          return;
        }
        toast.success(`${r.name} reminder of ${formatDate(r.date)} deleted.`, {
          duration: 10_000,
          action: { label: "Undo", onClick: () => undo(r) },
        });
        router.refresh();
      } catch {
        toast.error("The reminder could not be deleted. Check the connection and try again.");
      } finally {
        setPending(false);
      }
    });
  }

  return (
    <section className="space-y-2 rounded-xl border bg-white p-4">
      <h2 className="flex items-center gap-2 font-semibold">
        <BellIcon className="size-4 text-muted-foreground" /> {title}
      </h2>
      {reminders.length === 0 ? (
        <p className="text-sm text-muted-foreground">No reminders coming up.</p>
      ) : (
        <ul className="divide-y text-sm">
          {reminders.map((r) => (
            <li key={`${r.date} ${r.name}`} className="flex items-center gap-3 py-1.5">
              <span className="min-w-0 flex-1">
                {r.name} <span className="text-xs text-muted-foreground">{r.deworming ? "Deworming" : "Vaccine"}</span>
              </span>
              <span className="whitespace-nowrap">{r.date === today ? "Today" : formatDate(r.date)}</span>
              <Button
                variant="destructive"
                size="icon"
                aria-label={`Delete the reminder for ${r.name}`}
                title="Delete reminder"
                onClick={() => remove(r)}
                disabled={pending}
              >
                <Trash2Icon />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
