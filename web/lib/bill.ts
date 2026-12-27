import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/supabase/database.types";
import { counterRefusal } from "@/lib/vet";
import { EDITABLE_STATUSES } from "@/lib/visit";

type Supabase = SupabaseClient<Database>;

/**
 * The visit, if its record and bill can still be changed (with the vet, or finished and waiting to pay).
 * Closed and cancelled visits are locked (the database enforces it too); a waiting visit has not started.
 */
export async function editableVisit(
  supabase: Supabase,
  visitId: string,
): Promise<{ visit: { id: string; pet_id: string; owner_id: string; counter_sale: boolean; pet: { species: string } | null } } | { error: string }> {
  const { data } = await supabase.from("visits").select("id, status, pet_id, owner_id, counter_sale, pet:pets(species)").eq("id", visitId).maybeSingle();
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
  /** The line's id, when the browser already chose it. */
  lineId?: string,
  /** Set for a bill without a visit: only what may be sold at the counter for this pet. */
  counterSale?: { petSpecies: string | null | undefined },
): Promise<{ error: string } | null> {
  const { data: item } = await supabase
    .from("catalog_items")
    .select("name, price, active, type, parasite_control, price_group, species")
    .eq("id", catalogItemId)
    .maybeSingle();
  if (!item || !item.active) return { error: "This item is not on the price list any more." };
  if (counterSale) {
    const refusal = counterRefusal(
      { name: item.name, type: item.type, parasiteControl: item.parasite_control, priceGroup: item.price_group, species: item.species },
      counterSale.petSpecies,
    );
    if (refusal) return { error: refusal };
  }

  const { error } = await supabase
    .from("invoice_items")
    .insert({ id: lineId, visit_id: visitId, catalog_item_id: catalogItemId, description: item.name, unit_price: item.price, qty });
  if (error) {
    console.error("add invoice item failed", error);
    return { error: "The item could not be added to the bill. Try again, or ask the administrator." };
  }
  return null;
}

/**
 * The pet's latest recorded weight (from the exam of its most recent visit that has one), for
 * weight-priced services. Today's visit counts as soon as the vet saves the weight.
 */
export async function latestWeight(
  supabase: Supabase,
  petId: string,
): Promise<{ weightKg: number | null; weighedOn: string | null }> {
  const { data } = await supabase
    .from("visits")
    .select("arrived_at, consultation:consultations!inner(weight_kg)")
    .eq("pet_id", petId)
    .neq("status", "cancelled")
    .not("consultation.weight_kg", "is", null)
    .order("arrived_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const kg = data?.consultation?.weight_kg ?? null;
  if (!data || kg == null) return { weightKg: null, weighedOn: null };
  return { weightKg: kg, weighedOn: new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Beirut" }).format(new Date(data.arrived_at)) };
}
