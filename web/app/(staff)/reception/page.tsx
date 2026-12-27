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
import { createClient } from "@/lib/supabase/server";
import { addDays } from "@/lib/vet";

import { OwnerSearch } from "../customers/owner-search";
import { TodayAppointments } from "./today-appointments";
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
        <Appointments />
      </Suspense>
    </div>
  );
}

/** Today's appointments (cancelled ones left out), with Check in. */
async function Appointments() {
  const supabase = await createClient();
  await io(); // the date is read below: keep it out of the prerender
  const today = todayInBeirut();
  const [doctors, { data }] = await Promise.all([
    loadDoctors(supabase),
    supabase
      .from("appointments")
      .select(APPOINTMENT_SELECT)
      .gte("scheduled_at", startOfDayInBeirut(today))
      .lt("scheduled_at", startOfDayInBeirut(addDays(today, 1)))
      .neq("status", "cancelled")
      .order("scheduled_at"),
  ]);
  return <TodayAppointments appointments={(data ?? []).map(toCalendarAppointment)} doctors={doctors} today={today} />;
}

/** Loads the open visits on the server, then hands them to the live board. */
async function Board() {
  const initial = await loadBoard(await createClient());
  return <WaitingBoard initial={initial} />;
}
