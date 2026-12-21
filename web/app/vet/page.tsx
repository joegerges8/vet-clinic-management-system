import type { Metadata } from "next";
import { Suspense } from "react";

import { ListSkeleton } from "@/components/skeletons";
import { getStaff } from "@/lib/auth";
import { loadBoard, loadSeenToday, startOfDayInBeirut } from "@/lib/board";
import { todayInBeirut } from "@/lib/pet";
import { createClient } from "@/lib/supabase/server";

import { PatientList } from "./patient-list";

export const metadata: Metadata = { title: "Patients" };

export default function VetHome() {
  return (
    <div className="max-w-5xl space-y-6">
      <h1 className="text-2xl font-semibold">Today&apos;s patients</h1>
      <Suspense fallback={<ListSkeleton />}>
        <Patients />
      </Suspense>
    </div>
  );
}

/** Loads the open visits and the vet's patients of the day on the server, then hands them to the live list. */
async function Patients() {
  const supabase = await createClient();
  const staff = await getStaff();
  const myId = staff?.id ?? "";
  const today = todayInBeirut();
  const since = startOfDayInBeirut(today);
  const [initial, seen] = await Promise.all([loadBoard(supabase), loadSeenToday(supabase, myId, since)]);
  return <PatientList initial={initial} initialSeen={seen} since={since} myId={myId} today={today} />;
}
