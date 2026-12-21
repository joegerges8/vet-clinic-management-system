import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/supabase/database.types";
import { EDITABLE_STATUSES } from "@/lib/visit";

type Supabase = SupabaseClient<Database>;

/**
 * The visit, if its record and bill can still be changed (with the vet, or finished and waiting to pay).
 * Closed and cancelled visits are locked (the database enforces it too); a waiting visit has not started.
 */
export async function editableVisit(
  supabase: Supabase,
  visitId: string,
): Promise<{ visit: { id: string; pet_id: string; owner_id: string } } | { error: string }> {
  const { data } = await supabase.from("visits").select("id, status, pet_id, owner_id").eq("id", visitId).maybeSingle();
  if (!data) return { error: "Unknown visit." };
  if (data.status === "waiting") return { error: "Start the consultation first." };
  if (!EDITABLE_STATUSES.includes(data.status)) {
    return { error: `This visit is ${data.status} and can no longer be changed.` };
  }
  return { visit: data };
}

/** Adds a bill line for a price-list item (name and today's price are copied onto the line). */
export async function addBillLine(
  supabase: Supabase,
  visitId: string,
  catalogItemId: string,
  qty: number,
): Promise<{ error: string } | null> {
  const { data: item } = await supabase
    .from("catalog_items")
    .select("name, price, active")
    .eq("id", catalogItemId)
    .maybeSingle();
  if (!item || !item.active) return { error: "This item is not on the price list any more." };

  const { error } = await supabase
    .from("invoice_items")
    .insert({ visit_id: visitId, catalog_item_id: catalogItemId, description: item.name, unit_price: item.price, qty });
  if (error) {
    console.error("add invoice item failed", error);
    return { error: "The item could not be added to the bill. Try again, or ask the administrator." };
  }
  return null;
}
