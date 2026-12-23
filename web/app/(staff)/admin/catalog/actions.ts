"use server";

import { revalidatePath } from "next/cache";

import { requireRole } from "@/lib/auth";
import { catalogItemSchema, catalogRow, type CatalogItemInput } from "@/lib/billing";
import { isUuid } from "@/lib/owner";
import { createClient } from "@/lib/supabase/server";

export type CatalogResult = { ok: true } | { error: string; field?: keyof CatalogItemInput };

function refresh() {
  revalidatePath("/admin/catalog");
  // Price-list pickers on the vet's visit form and reception's checkout.
  revalidatePath("/vet", "layout");
  revalidatePath("/reception", "layout");
  revalidatePath("/customers", "layout");
}

/**
 * Adds a price-list item (id null) or changes one (admin only; the database enforces it too).
 * A new price applies to lines added from now on; bills already made keep the price they had.
 */
export async function saveCatalogItem(id: string | null, input: CatalogItemInput): Promise<CatalogResult> {
  await requireRole(["admin"]);
  if (id !== null && !isUuid(id)) return { error: "Unknown item." };
  const parsed = catalogItemSchema.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { error: issue?.message ?? "Check the form.", field: issue?.path[0] as keyof CatalogItemInput | undefined };
  }

  const supabase = await createClient();
  const row = catalogRow(parsed.data);
  const { error, count } =
    id === null
      ? await supabase.from("catalog_items").insert(row, { count: "exact" })
      : await supabase.from("catalog_items").update(row, { count: "exact" }).eq("id", id);

  if (error?.code === "23505") {
    return { error: "An item with this name and type is already on the price list.", field: "name" };
  }
  if (error || !count) {
    if (error) console.error("saveCatalogItem failed", error);
    return { error: "The item could not be saved. Try again." };
  }

  refresh();
  return { ok: true };
}

/**
 * Deactivates an item (it disappears from the pickers; old bills and records keep it), or brings it back.
 * Items are never deleted, because past bills point to them.
 */
export async function setCatalogItemActive(id: string, active: boolean): Promise<CatalogResult> {
  await requireRole(["admin"]);
  if (!isUuid(id)) return { error: "Unknown item." };

  const supabase = await createClient();
  const { error, count } = await supabase.from("catalog_items").update({ active }, { count: "exact" }).eq("id", id);
  if (error || !count) {
    if (error) console.error("setCatalogItemActive failed", error);
    return { error: "The item could not be changed. Try again." };
  }

  refresh();
  return { ok: true };
}
