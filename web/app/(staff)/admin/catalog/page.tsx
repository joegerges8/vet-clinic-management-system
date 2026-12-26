import type { Metadata } from "next";

import { fetchAll } from "@/lib/fetch-all";
import { createClient } from "@/lib/supabase/server";

import { CatalogTable } from "./catalog-table";

export const metadata: Metadata = { title: "Price list" };

/** Admin: the clinic's price list (services, vaccines, medications, products). */
export default async function CatalogPage() {
  const supabase = await createClient();
  const [{ data, error }, { data: costs }] = await Promise.all([
    fetchAll((from, to) =>
      supabase
        .from("catalog_items")
        .select("id, name, type, price, unit, vaccine_valid_days, active, barcode, species, price_group, min_kg, max_kg, kg_per_unit, parasite_control")
        .order("type")
        .order("name")
        .order("id")
        .range(from, to),
    ),
    supabase.from("item_costs").select("catalog_item_id, cost").order("valid_from", { ascending: false }),
  ]);
  // The latest cost of each item (rows come newest first).
  const costOf = new Map<string, number>();
  for (const c of costs ?? []) if (!costOf.has(c.catalog_item_id)) costOf.set(c.catalog_item_id, c.cost);
  const items = (data ?? []).map((i) => ({ ...i, cost: costOf.get(i.id) ?? null }));

  return (
    <div className="max-w-5xl space-y-4">
      <div>
        <h1 className="text-2xl font-medium tracking-[-0.02em]">Price list</h1>
        <p className="text-sm text-muted-foreground">
          What the vets and reception can put on a bill. A new price applies to items billed from now on; bills already
          made keep their price. The cost (what the clinic pays) is only seen by admins and is used for the profit on the
          dashboard.
        </p>
      </div>
      {error ? (
        <p className="text-sm text-destructive">The price list could not be loaded: {error.message}</p>
      ) : (
        <CatalogTable items={items} />
      )}
    </div>
  );
}
