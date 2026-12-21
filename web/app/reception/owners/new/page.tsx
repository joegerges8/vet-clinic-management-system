import type { Metadata } from "next";

import { ownerFromSearch } from "@/lib/owner";

import { OwnerForm } from "../owner-form";

export const metadata: Metadata = { title: "New customer" };

/** /reception/owners/new?q=… — q (from the search box) pre-fills the name or the phone. */
export default async function NewOwnerPage({ searchParams }: PageProps<"/reception/owners/new">) {
  const { q } = await searchParams;
  const defaults = ownerFromSearch(typeof q === "string" ? q : undefined);

  return (
    <div className="max-w-3xl space-y-4">
      <h1 className="text-2xl font-semibold">New customer</h1>
      <OwnerForm defaults={defaults} />
    </div>
  );
}
