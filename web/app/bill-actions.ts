"use server";

import { revalidatePath } from "next/cache";

import { requireRole } from "@/lib/auth";
import { addBillLine, editableVisit } from "@/lib/bill";
import { isUuid } from "@/lib/owner";
import { createClient } from "@/lib/supabase/server";
import { invoiceItemSchema, type InvoiceItemInput } from "@/lib/vet";

export type BillResult = { ok: true } | { error: string };

/** Pages that show a visit's bill. */
function refresh(visitId: string, ownerId: string) {
  revalidatePath(`/vet/visits/${visitId}`);
  revalidatePath(`/reception/visits/${visitId}/checkout`);
  revalidatePath("/reception");
  revalidatePath(`/customers/${ownerId}`);
}

/**
 * Adds a price-list item to a visit's bill. The vet during or after the consultation, and
 * reception after the vet finishes (e.g. food bought at the counter), until the visit is closed.
 */
export async function addInvoiceItem(visitId: string, input: InvoiceItemInput): Promise<BillResult> {
  await requireRole(["reception", "vet"]);
  if (!isUuid(visitId)) return { error: "Unknown visit." };
  const parsed = invoiceItemSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form." };

  const supabase = await createClient();
  const found = await editableVisit(supabase, visitId);
  if ("error" in found) return found;

  const billError = await addBillLine(supabase, visitId, parsed.data.catalogItemId, parsed.data.qty);
  if (billError) return billError;

  refresh(visitId, found.visit.owner_id);
  return { ok: true };
}

/** Removes a line from a visit's bill. Same rules as addInvoiceItem. */
export async function removeInvoiceItem(visitId: string, itemId: string): Promise<BillResult> {
  await requireRole(["reception", "vet"]);
  if (!isUuid(visitId) || !isUuid(itemId)) return { error: "Unknown item." };

  const supabase = await createClient();
  const found = await editableVisit(supabase, visitId);
  if ("error" in found) return found;

  const { error, count } = await supabase
    .from("invoice_items")
    .delete({ count: "exact" })
    .eq("id", itemId)
    .eq("visit_id", visitId);
  if (error || !count) {
    if (error) console.error("removeInvoiceItem failed", error);
    return { error: "The item could not be removed. Try again, or ask the administrator." };
  }

  refresh(visitId, found.visit.owner_id);
  return { ok: true };
}
