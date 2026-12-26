import type { Metadata } from "next";

import { CatalogTable } from "@/app/(staff)/admin/catalog/catalog-table";
import { fetchAll } from "@/lib/fetch-all";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Price list" };

/** Reception: the clinic's price list, to look up only. Costs are admin-only, so they are never read here. */
export default async function PricesPage() {
  const supabase = await createClient();
  const { data, error } = await fetchAll((from, to) =>
    supabase
      .from("catalog_items")
      .select("id, name, type, price, unit, vaccine_valid_days, active, barcode, species, price_group, min_kg, max_kg, kg_per_unit, parasite_control")
      .eq("active", true)
      .order("type")
      .order("name")
      .order("id")
      .range(from, to),
  );

  return (
    <div className="max-w-5xl space-y-4">
      <h1 className="text-2xl font-semibold">Price list</h1>
      {error ? (
        <p className="text-sm text-destructive">The price list could not be loaded: {error.message}</p>
      ) : (
        <CatalogTable items={data.map((i) => ({ ...i, cost: null }))} readOnly />
      )}
    </div>
  );
}
