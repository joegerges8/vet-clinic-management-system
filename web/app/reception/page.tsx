import type { Metadata } from "next";

import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = { title: "Reception" };

export default function ReceptionHome() {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Reception</h1>
      <ComingSoon
        phase="Phase 2"
        items={[
          "Search customers by name, last name, phone or pet name",
          "New customer and new pet forms",
          "Open a visit with the reason",
          "Waiting board: Waiting · With the vet · Ready to pay",
        ]}
      />
      <ComingSoon
        phase="Phases 4–5"
        items={["Checkout, payments and printed receipt", "Calendar and next appointments"]}
      />
    </div>
  );
}
