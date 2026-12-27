"use client";

import { CalendarDaysIcon, LogInIcon, PhoneIcon, PlusIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { checkInAppointment } from "@/app/appointment-actions";
import { BookingDialog } from "@/components/appointment-dialogs";
import { PetFace, speciesLabel } from "@/components/pet-face";
import { Button, buttonVariants } from "@/components/ui/button";
import { calendarHref, suggestTime } from "@/lib/appointments";
import type { Doctor } from "@/lib/board";
import { formatPhone } from "@/lib/format";
import type { DueReminder } from "@/lib/reminders";

import { openVisit } from "../customers/visit-actions";

/** Pets with a vaccine or deworming due today, on reception home: pet, customer, what is due, phone and Check in. */
export function TodayReminders({ reminders, doctors, today }: { reminders: DueReminder[]; doctors: Doctor[]; today: string }) {
  const router = useRouter();
  const [booking, setBooking] = useState(false);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const waiting = reminders.filter((r) => r.status === "due").length;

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
        <ul className="mt-3 divide-y border-t">
          {reminders.map((r) => (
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
                <a href={`tel:${r.phone}`} className="inline-flex items-center gap-1.5 text-sm tabular-nums hover:underline">
                  <PhoneIcon className="size-3.5 text-muted-foreground" /> {formatPhone(r.phone)}
                </a>
              ) : (
                <span className="text-sm text-muted-foreground">No phone</span>
              )}
              {r.status === "due" ? (
                <Button variant="secondary" size="lg" className="font-semibold" onClick={() => checkIn(r)} disabled={pendingId !== null}>
                  <LogInIcon /> {pendingId === r.petId ? "Checking in…" : "Check in"}
                </Button>
              ) : (
                <span className="rounded-full border px-2 py-0.5 text-xs font-medium">
                  {r.status === "checked_in" ? "Checked in" : "No-show"}
                </span>
              )}
            </li>
          ))}
        </ul>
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
