"use client";

import { CalendarDaysIcon, ChevronDownIcon, LogInIcon, PlusIcon, Trash2Icon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { checkInAppointment } from "@/app/appointment-actions";
import { dismissReminder, restoreReminder } from "@/app/reminder-actions";
import { BookingDialog } from "@/components/appointment-dialogs";
import { PetFace, speciesLabel } from "@/components/pet-face";
import { Button, buttonVariants } from "@/components/ui/button";
import { WhatsAppIcon } from "@/components/whatsapp-icon";
import { calendarHref, suggestTime } from "@/lib/appointments";
import type { Doctor } from "@/lib/board";
import { formatLocalPhone } from "@/lib/format";
import type { DueReminder } from "@/lib/reminders";
import { dueTodayMessage, whatsappHref, type ClinicContact } from "@/lib/whatsapp";

import { openVisit } from "../customers/visit-actions";

/** Rows shown before the rest are folded away. */
const VISIBLE_COUNT = 2;

/** Pets with a vaccine or deworming due today, on reception home: pet, customer, what is due, phone and Check in. */
export function TodayReminders({
  reminders,
  doctors,
  today,
  clinic,
}: {
  reminders: DueReminder[];
  doctors: Doctor[];
  today: string;
  clinic: ClinicContact;
}) {
  const router = useRouter();
  const [booking, setBooking] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);
  const [, startTransition] = useTransition();
  const waiting = reminders.filter((r) => r.status === "due").length;
  const hiddenCount = Math.max(reminders.length - VISIBLE_COUNT, 0);
  const shown = expanded ? reminders : reminders.slice(0, VISIBLE_COUNT);

  function checkIn(r: DueReminder) {
    setPendingId(r.petId);
    startTransition(async () => {
      try {
        const result = r.appointmentId
          ? await checkInAppointment(r.appointmentId)
          : await openVisit({ petId: r.petId, reason: r.reason });
        if ("error" in result) {
          toast.error(result.error);
          return;
        }
        toast.success(`${r.petName} checked in: now on the waiting board.`);
        router.refresh();
      } catch {
        toast.error("The customer could not be checked in. Check the connection and try again.");
      } finally {
        setPendingId(null);
      }
    });
  }

  function undoRemove(r: DueReminder) {
    startTransition(async () => {
      try {
        const result = await restoreReminder(r.petId, today);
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

  function remove(r: DueReminder) {
    setPendingId(r.petId);
    setRemoving(true);
    startTransition(async () => {
      try {
        const result = await dismissReminder(r.petId, today);
        if ("error" in result) {
          toast.error(result.error);
          return;
        }
        toast.success(`Reminder for ${r.petName} deleted.`, {
          duration: 10_000,
          action: { label: "Undo", onClick: () => undoRemove(r) },
        });
        router.refresh();
      } catch {
        toast.error("The reminder could not be deleted. Check the connection and try again.");
      } finally {
        setPendingId(null);
        setRemoving(false);
      }
    });
  }

  return (
    <section className="rounded-xl border bg-card px-4 py-3">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-base font-semibold">Today&apos;s reminders</h2>
        {reminders.length > 0 && (
          <span className="text-sm text-muted-foreground">
            {waiting} still to come · {reminders.length} in all
          </span>
        )}
        <div className="ml-auto flex gap-2">
          <Button variant="outline" size="sm" onClick={() => setBooking(true)}>
            <PlusIcon /> Book
          </Button>
          <Link href={calendarHref({})} className={buttonVariants({ variant: "outline", size: "sm" })}>
            <CalendarDaysIcon /> Calendar
          </Link>
        </div>
      </div>

      {reminders.length === 0 ? (
        <p className="pt-3 pb-1 text-sm text-muted-foreground">No vaccines or deworming due today.</p>
      ) : (
        <ul id="today-reminders-list" className="mt-3 divide-y border-t">
          {shown.map((r) => (
            <li
              key={r.petId}
              className={`flex flex-wrap items-center gap-x-3 gap-y-2 py-2 last:pb-0 ${r.status === "due" ? "" : "text-muted-foreground"}`}
            >
              <PetFace species={r.species} className="size-9" />
              <Link href={`/customers/${r.ownerId}`} className="min-w-40 flex-1 hover:underline">
                <span className="font-medium">{r.petName}</span>{" "}
                <span className="text-sm text-muted-foreground">({speciesLabel(r.species)})</span>{" "}
                <span className="text-sm">· {r.ownerName}</span>
                <span className="block truncate text-sm text-muted-foreground">{r.reason}</span>
              </Link>
              {r.phone !== "0" ? (
                <a
                  // Someone who already came needs no reminder: their chat opens empty.
                  href={whatsappHref(r.phone, r.status === "checked_in" ? undefined : dueTodayMessage(r, clinic))}
                  target="_blank"
                  rel="noreferrer"
                  title={`Message ${r.ownerName} on WhatsApp`}
                  className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#25D366] px-3 text-sm font-bold text-white tabular-nums transition-colors hover:bg-[#1EBE5A]"
                >
                  <WhatsAppIcon className="size-5" /> {formatLocalPhone(r.phone)}
                </a>
              ) : (
                <span className="text-sm text-muted-foreground">No phone</span>
              )}
              {r.status === "due" ? (
                <Button variant="secondary" size="lg" className="font-semibold" onClick={() => checkIn(r)} disabled={pendingId !== null}>
                  <LogInIcon /> {pendingId === r.petId && !removing ? "Checking in…" : "Check in"}
                </Button>
              ) : (
                <span className="rounded-full border px-2 py-0.5 text-xs font-medium">
                  {r.status === "checked_in" ? "Checked in" : "No-show"}
                </span>
              )}
              <Button
                variant="destructive"
                size="icon-lg"
                aria-label={`Delete the reminder for ${r.petName}`}
                title="Delete reminder"
                onClick={() => remove(r)}
                disabled={pendingId !== null}
              >
                <Trash2Icon />
              </Button>
            </li>
          ))}
        </ul>
      )}

      {hiddenCount > 0 && (
        <Button
          variant="ghost"
          className="mt-2 w-full"
          aria-expanded={expanded}
          aria-controls="today-reminders-list"
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? "Show less" : `Show ${hiddenCount} more`}
          <ChevronDownIcon className={`transition-transform ${expanded ? "rotate-180" : ""}`} />
        </Button>
      )}

      {booking && (
        <BookingDialog
          defaults={{ date: today, time: suggestTime(today, today), doctorId: "" }}
          doctors={doctors}
          today={today}
          onClose={() => setBooking(false)}
        />
      )}
    </section>
  );
}
