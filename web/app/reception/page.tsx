import { PlusIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { ComingSoon } from "@/components/coming-soon";
import { buttonVariants } from "@/components/ui/button";

import { OwnerSearch } from "./owner-search";

export const metadata: Metadata = { title: "Reception" };

export default function ReceptionHome() {
  return (
    <div className="space-y-8">
      <section className="max-w-3xl space-y-3">
        <div className="flex items-center justify-between gap-4">
          <h1 className="text-2xl font-semibold">Find a customer</h1>
          <Link href="/reception/owners/new" className={buttonVariants()}>
            <PlusIcon /> New customer
          </Link>
        </div>
        <OwnerSearch />
      </section>

      <ComingSoon
        phase="Phase 2"
        items={[
          "Edit customers, add and edit pets",
          "Visit history on the customer profile",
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
