import { fetchAll } from "@/lib/fetch-all";
import { createClient } from "@/lib/supabase/server";

import { CatalogTable } from "./catalog-table";

/** The price list with its costs, to manage: the same for admins and reception. */
export async function CatalogList() {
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
  if (error) return <p className="text-sm text-destructive">The price list could not be loaded: {error.message}</p>;

  // The latest cost of each item (rows come newest first).
  const costOf = new Map<string, number>();
  for (const c of costs ?? []) if (!costOf.has(c.catalog_item_id)) costOf.set(c.catalog_item_id, c.cost);
  return <CatalogTable items={data.map((i) => ({ ...i, cost: costOf.get(i.id) ?? null }))} />;
}
