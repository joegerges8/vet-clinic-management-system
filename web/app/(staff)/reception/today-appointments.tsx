"use client";

import { CalendarDaysIcon, LogInIcon, PlusIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { checkInAppointment } from "@/app/appointment-actions";
import { AppointmentDialog, BookingDialog } from "@/components/appointment-dialogs";
import { PetFace, speciesLabel } from "@/components/pet-face";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  ACTIVE_APPOINTMENT,
  APPOINTMENT_STATUS_CLASS,
  APPOINTMENT_STATUS_LABEL,
  beirutParts,
  calendarHref,
  suggestTime,
  type CalendarAppointment,
} from "@/lib/appointments";
import type { Doctor } from "@/lib/board";

/** Today's appointments on reception home: time, pet, customer, reason, doctor, status and Check in. */
export function TodayAppointments({
  appointments,
  doctors,
  today,
}: {
  appointments: CalendarAppointment[];
  doctors: Doctor[];
  today: string;
}) {
  const router = useRouter();
  const [openedId, setOpenedId] = useState<string | null>(null);
  const [booking, setBooking] = useState(false);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const opened = appointments.find((a) => a.id === openedId);
  const waiting = appointments.filter((a) => ACTIVE_APPOINTMENT.includes(a.status)).length;

  function checkIn(a: CalendarAppointment) {
    setPendingId(a.id);
    startTransition(async () => {
      const result = await checkInAppointment(a.id);
      setPendingId(null);
      if ("error" in result) {
        toast.error(result.error);
        return;
      }
      toast.success(`${a.petName} checked in: now on the waiting board.`);
      router.refresh();
    });
  }

  return (
    <section className="rounded-xl border bg-card px-4 py-3">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-base font-semibold">Today&apos;s appointments</h2>
        {appointments.length > 0 && (
          <span className="text-sm text-muted-foreground">
            {waiting} still to come · {appointments.length} in all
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

      {appointments.length === 0 ? (
        <p className="pt-3 pb-1 text-sm text-muted-foreground">No appointments today.</p>
      ) : (
        <ul className="mt-3 divide-y border-t">
          {appointments.map((a) => {
            const active = ACTIVE_APPOINTMENT.includes(a.status);
            return (
              <li key={a.id} className={`flex flex-wrap items-center gap-x-3 gap-y-2 py-2 last:pb-0 ${active ? "" : "text-muted-foreground"}`}>
                <span className="w-12 font-semibold tabular-nums">{beirutParts(a.scheduledAt).time}</span>
                <PetFace species={a.species} className="size-9" />
                <button type="button" onClick={() => setOpenedId(a.id)} className="min-w-40 flex-1 text-left hover:underline">
                  <span className="font-medium">{a.petName}</span> <span className="text-sm text-muted-foreground">({speciesLabel(a.species)})</span>{" "}
                  <span className="text-sm">· {a.ownerName}</span>
                  <span className="block truncate text-sm text-muted-foreground">{a.reason}</span>
                </button>
                <span className="hidden text-sm sm:inline">{a.doctorName ? `Dr ${a.doctorName}` : "Any doctor"}</span>
                <span className={`rounded-full border px-2 py-0.5 text-xs font-medium no-underline ${APPOINTMENT_STATUS_CLASS[a.status]}`}>
                  {APPOINTMENT_STATUS_LABEL[a.status]}
                </span>
                {active ? (
                  <Button variant="secondary" size="lg" className="font-semibold" onClick={() => checkIn(a)} disabled={pendingId !== null}>
                    <LogInIcon /> {pendingId === a.id ? "Checking in…" : "Check in"}
                  </Button>
                ) : (
                  <span className="hidden w-24 sm:block" />
                )}
              </li>
            );
          })}
        </ul>
      )}

      {opened && <AppointmentDialog key={opened.id} appointment={opened} doctors={doctors} today={today} onClose={() => setOpenedId(null)} />}
      {booking && (
        <BookingDialog defaults={{ date: today, time: suggestTime(today, today), doctorId: "" }} doctors={doctors} today={today} onClose={() => setBooking(false)} />
      )}
    </section>
  );
}
