import type { Metadata } from "next";

import { createClient } from "@/lib/supabase/server";

import { CatalogTable } from "./catalog-table";

export const metadata: Metadata = { title: "Price list" };

/** Admin: the clinic's price list (services, vaccines, medications, products). */
export default async function CatalogPage() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("catalog_items")
    .select("id, name, type, price, unit, vaccine_valid_days, active")
    .order("type")
    .order("name");

  return (
    <div className="max-w-5xl space-y-4">
      <div>
        <h1 className="text-2xl font-medium tracking-[-0.02em]">Price list</h1>
        <p className="text-sm text-muted-foreground">
          What the vets and reception can put on a bill. A new price applies to items billed from now on; bills already
          made keep their price.
        </p>
      </div>
      {error ? (
        <p className="text-sm text-destructive">The price list could not be loaded: {error.message}</p>
      ) : (
        <CatalogTable items={data ?? []} />
      )}
    </div>
  );
}
