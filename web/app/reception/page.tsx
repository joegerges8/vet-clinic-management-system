import type { Metadata } from "next";

import { ComingSoon } from "@/components/coming-soon";

import { OwnerSearch } from "./owner-search";

export const metadata: Metadata = { title: "Reception" };

export default function ReceptionHome() {
  return (
    <div className="space-y-8">
      <section className="max-w-3xl space-y-3">
        <h1 className="text-2xl font-semibold">Find a customer</h1>
        <OwnerSearch />
      </section>

      <ComingSoon
        phase="Phase 2"
        items={[
          "New customer and new pet forms",
          "Customer profile with pets and visit history",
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
