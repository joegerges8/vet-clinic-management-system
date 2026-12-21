import { PlusIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";

import { OwnerSearch } from "./owner-search";

export const metadata: Metadata = { title: "Customers" };

/** Customers: search and create. Used by vets (and reception, which also has search on its home). */
export default function CustomersPage() {
  return (
    <section className="max-w-3xl space-y-3">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Customers</h1>
        <Link href="/customers/new" className={buttonVariants()}>
          <PlusIcon /> New customer
        </Link>
      </div>
      <OwnerSearch />
    </section>
  );
}
