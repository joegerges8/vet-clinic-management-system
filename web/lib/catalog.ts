import type { SupabaseClient } from "@supabase/supabase-js";

import { fetchAll } from "@/lib/fetch-all";
import type { Database } from "@/lib/supabase/database.types";
import type { CatalogOption } from "@/lib/vet";

/** The active price-list items, for picking and scanning. Works with the server or the browser client. */
export async function loadCatalog(
  supabase: SupabaseClient<Database>,
): Promise<{ data: CatalogOption[]; error: { message: string } | null }> {
  const { data, error } = await fetchAll((from, to) =>
    supabase
      .from("catalog_items")
      .select("id, name, type, price, unit, vaccine_valid_days, barcode, species, price_group, min_kg, max_kg, kg_per_unit, parasite_control")
      .eq("active", true)
      .order("name")
      .order("id")
      .range(from, to),
  );
  return {
    error,
    data: data.map((c) => ({
      id: c.id,
      name: c.name,
      type: c.type,
      price: c.price,
      unit: c.unit,
      validDays: c.vaccine_valid_days,
      barcode: c.barcode,
      species: c.species,
      priceGroup: c.price_group,
      minKg: c.min_kg,
      maxKg: c.max_kg,
      kgPerUnit: c.kg_per_unit,
      parasiteControl: c.parasite_control,
    })),
  };
}
