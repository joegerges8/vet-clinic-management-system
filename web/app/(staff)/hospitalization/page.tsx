import type { Metadata } from "next";
import { Suspense } from "react";

import { ListSkeleton } from "@/components/skeletons";
import { getStaff } from "@/lib/auth";
import { loadBoard } from "@/lib/board";
import { createClient } from "@/lib/supabase/server";

import { HospitalList } from "./hospital-list";

export const metadata: Metadata = { title: "Hospitalization" };

/** Patients staying at the clinic, for the vets and reception. */
export default function HospitalizationPage() {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold tracking-tight">Hospitalization</h1>
      <Suspense fallback={<ListSkeleton />}>
        <Patients />
      </Suspense>
    </div>
  );
}

async function Patients() {
  const supabase = await createClient();
  const [initial, staff] = await Promise.all([loadBoard(supabase), getStaff()]);
  return <HospitalList initial={initial} canTreat={staff?.role !== "reception"} canCheckout={staff?.role !== "vet"} />;
}
