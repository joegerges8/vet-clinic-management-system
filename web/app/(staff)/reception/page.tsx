import { io } from "next/cache";
import { PlusIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { BoardSkeleton } from "@/components/skeletons";
import { buttonVariants } from "@/components/ui/button";
import { APPOINTMENT_SELECT, toCalendarAppointment } from "@/lib/appointments";
import { loadBoard, loadDoctors, startOfDayInBeirut } from "@/lib/board";
import { todayInBeirut } from "@/lib/pet";
import { isRecall, loadDueToday } from "@/lib/reminders";
import { createClient } from "@/lib/supabase/server";
import { addDays } from "@/lib/vet";

import { OwnerSearch } from "../customers/owner-search";
import { TodayAppointments } from "./today-appointments";
import { TodayReminders } from "./today-reminders";
import { WaitingBoard } from "./waiting-board";

export const metadata: Metadata = { title: "Reception" };

export default function ReceptionHome() {
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start gap-3">
        <h1 className="mr-3 flex h-11 items-center text-2xl font-bold tracking-tight">Reception</h1>
        <div className="order-last min-w-0 basis-full md:order-none md:flex-1 md:basis-0">
          <OwnerSearch />
        </div>
        <Link href="/customers/new" className={buttonVariants({ className: "ml-auto h-11 px-4 font-semibold" })}>
          <PlusIcon /> New customer
        </Link>
      </header>

      {/* The search shows at once; the board streams in when its data is loaded. */}
      <Suspense fallback={<BoardSkeleton />}>
        <Board />
      </Suspense>

      <Suspense fallback={<div className="h-24 animate-pulse rounded-xl bg-white" />}>
        <Today />
      </Suspense>
    </div>
  );
}

/** Vaccines and deworming due today, then today's booked appointments if there are any (cancelled ones left out). */
async function Today() {
  const supabase = await createClient();
  await io(); // the date is read below: keep it out of the prerender
  const today = todayInBeirut();
  const dayStart = startOfDayInBeirut(today);
  const [doctors, { data }, { data: clinic }] = await Promise.all([
    loadDoctors(supabase),
    supabase
      .from("appointments")
      .select(APPOINTMENT_SELECT)
      .gte("scheduled_at", dayStart)
      .lt("scheduled_at", startOfDayInBeirut(addDays(today, 1)))
      .neq("status", "cancelled")
      .order("scheduled_at"),
    supabase.from("clinic_settings").select("name, phone").maybeSingle(),
  ]);
  const all = (data ?? []).map(toCalendarAppointment);
  const booked = all.filter((a) => !isRecall(a));
  const reminders = await loadDueToday(supabase, today, dayStart, all.filter(isRecall));
  return (
    <div className="space-y-6">
      <TodayReminders
        reminders={reminders}
        doctors={doctors}
        today={today}
        clinic={{ name: clinic?.name || "Vet Clinic", phone: clinic?.phone ?? null }}
      />
      {booked.length > 0 && <TodayAppointments appointments={booked} doctors={doctors} today={today} />}
    </div>
  );
}

/** Loads the open visits on the server, then hands them to the live board. */
async function Board() {
  const initial = await loadBoard(await createClient());
  return <WaitingBoard initial={initial} />;
}
