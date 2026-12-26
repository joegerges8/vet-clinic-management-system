"use server";

import { revalidatePath } from "next/cache";

import { requireRole } from "@/lib/auth";
import { catalogItemSchema, catalogRow, type CatalogItemInput } from "@/lib/billing";
import { isUuid } from "@/lib/owner";
import { createClient } from "@/lib/supabase/server";

export type CatalogResult = { ok: true; id: string } | { error: string; field?: keyof CatalogItemInput };

function refresh() {
  revalidatePath("/admin/catalog");
  revalidatePath("/reception/prices");
  // Price-list pickers on the vet's visit form and reception's checkout.
  revalidatePath("/vet", "layout");
  revalidatePath("/reception", "layout");
  revalidatePath("/customers", "layout");
}

/**
 * Adds a price-list item (id null) or changes one (admins and reception; the database enforces it too).
 * A new price applies to lines added from now on; bills already made keep the price they had.
 */
export async function saveCatalogItem(id: string | null, input: CatalogItemInput): Promise<CatalogResult> {
  await requireRole(["admin", "reception"]);
  if (id !== null && !isUuid(id)) return { error: "Unknown item." };
  const parsed = catalogItemSchema.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { error: issue?.message ?? "Check the form.", field: issue?.path[0] as keyof CatalogItemInput | undefined };
  }

  const supabase = await createClient();
  const row = catalogRow(parsed.data);
  const { data: saved, error } =
    id === null
      ? await supabase.from("catalog_items").insert(row).select("id")
      : await supabase.from("catalog_items").update(row).eq("id", id).select("id");

  if (error?.code === "23505" && error.message.includes("catalog_items_barcode_key")) {
    const { data: other } = await supabase
      .from("catalog_items")
      .select("name, active")
      .eq("barcode", parsed.data.barcode)
      .maybeSingle();
    return {
      error: other
        ? `This barcode is already used by "${other.name}"${other.active ? "" : " (deactivated)"}.`
        : "This barcode is already used by another item.",
      field: "barcode",
    };
  }
  if (error?.code === "23505") {
    return { error: "An item with this name and type is already on the price list.", field: "name" };
  }
  if (error || !saved?.length) {
    if (error) console.error("saveCatalogItem failed", error);
    return { error: "The item could not be saved. Try again." };
  }

  // The cost is kept with its history: a new row only when it changes, so past months keep theirs.
  if (parsed.data.cost !== "") {
    const itemId = saved[0].id;
    const cost = Number(parsed.data.cost);
    const { data: current } = await supabase
      .from("item_costs")
      .select("cost")
      .eq("catalog_item_id", itemId)
      .order("valid_from", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (current?.cost !== cost) {
      const { error: costError } = await supabase.from("item_costs").insert({ catalog_item_id: itemId, cost });
      if (costError) {
        console.error("saveCatalogItem cost failed", costError);
        refresh();
        return { error: "The item was saved, but its cost was not. Try again.", field: "cost" };
      }
    }
  }

  refresh();
  revalidatePath("/admin");
  return { ok: true, id: saved[0].id };
}

/**
 * Deactivates an item (it disappears from the pickers; old bills and records keep it), or brings it back.
 * Items are never deleted, because past bills point to them.
 */
export async function setCatalogItemActive(id: string, active: boolean): Promise<CatalogResult> {
  await requireRole(["admin", "reception"]);
  if (!isUuid(id)) return { error: "Unknown item." };

  const supabase = await createClient();
  const { error, count } = await supabase.from("catalog_items").update({ active }, { count: "exact" }).eq("id", id);
  if (error || !count) {
    if (error) console.error("setCatalogItemActive failed", error);
    return { error: "The item could not be changed. Try again." };
  }

  refresh();
  return { ok: true, id };
}
