import type { Metadata } from "next";

import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = { title: "Patients" };

export default function VetHome() {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Today&apos;s patients</h1>
      <ComingSoon
        phase="Phase 3"
        items={[
          "Waiting list with tabs Mine / All and allergy warnings",
          "Patient history: past visits, vaccines, medications, weight",
          "Visit form: exam, vaccines, prescriptions, billing, follow-up",
        ]}
      />
    </div>
  );
}
