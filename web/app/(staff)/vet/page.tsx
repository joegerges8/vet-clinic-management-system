import { io } from "next/cache";
import type { Metadata } from "next";
import { Suspense } from "react";

import { ListSkeleton } from "@/components/skeletons";
import { getStaff } from "@/lib/auth";
import { loadBoard, loadDoctors, loadSeenToday, startOfDayInBeirut } from "@/lib/board";
import { todayInBeirut } from "@/lib/pet";
import { createClient } from "@/lib/supabase/server";

import { PatientList } from "./patient-list";

export const metadata: Metadata = { title: "Patients" };

export default function VetHome() {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold tracking-tight">Today&apos;s patients</h1>
      <Suspense fallback={<ListSkeleton />}>
        <Patients />
      </Suspense>
    </div>
  );
}

/** Loads the open visits, today's finished ones and the doctors on the server, then hands them to the live list. */
async function Patients() {
  const supabase = await createClient();
  await io(); // the date is read below: keep it out of the prerender
  const today = todayInBeirut();
  const since = startOfDayInBeirut(today);
  const [initial, seen, doctors, staff] = await Promise.all([
    loadBoard(supabase),
    loadSeenToday(supabase, since),
    loadDoctors(supabase),
    getStaff(),
  ]);
  // Only the vets take patients: an admin sees the list without the Start buttons.
  const canStart = staff?.role === "vet";
  return <PatientList initial={initial} initialSeen={seen} since={since} today={today} doctors={doctors} canStart={canStart} />;
}
