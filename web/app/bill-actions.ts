"use server";

import { revalidatePath } from "next/cache";

import { requireRole } from "@/lib/auth";
import { addBillLine, editableVisit } from "@/lib/bill";
import {
  cents,
  customLineSchema,
  lineEditSchema,
  paymentSchema,
  type CustomLineInput,
  type LineEditInput,
  type PaymentInput,
} from "@/lib/billing";
import { isUuid } from "@/lib/owner";
import { todayInBeirut } from "@/lib/pet";
import { createClient } from "@/lib/supabase/server";
import { CLOSABLE_STATUSES } from "@/lib/visit";
import { addDays, addMonthsDays, FIRST_REMINDER_DAYS, fitsSpecies, invoiceItemSchema, type InvoiceItemInput } from "@/lib/vet";

export type BillResult = { ok: true } | { error: string };
export type CloseResult = { receiptNo: string | null } | { error: string };

const TRY_AGAIN = "Try again, or ask the administrator.";

/** Pages that show a visit's bill. */
function refresh(visitId: string, ownerId: string) {
  revalidatePath(`/vet/visits/${visitId}`);
  revalidatePath(`/reception/visits/${visitId}/checkout`);
  revalidatePath("/reception");
  revalidatePath("/hospitalization");
  revalidatePath(`/customers/${ownerId}`);
  revalidatePath(`/print/visits/${visitId}`);
  revalidatePath("/admin/reports", "layout");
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

  const billError = await addBillLine(
    supabase,
    visitId,
    parsed.data.catalogItemId,
    parsed.data.qty,
    parsed.data.lineId,
    found.visit.counter_sale ? { petSpecies: found.visit.pet?.species } : undefined,
  );
  if (billError) return billError;

  refresh(visitId, found.visit.owner_id);
  return { ok: true };
}

/**
 * Adds a line with a typed name and price (reception), for something that is not on the price list.
 * It is only on this bill; reports count it under "Other items", without a cost.
 */
export async function addCustomInvoiceItem(visitId: string, input: CustomLineInput): Promise<BillResult> {
  await requireRole(["reception"]);
  if (!isUuid(visitId)) return { error: "Unknown visit." };
  const parsed = customLineSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form." };

  const supabase = await createClient();
  const found = await editableVisit(supabase, visitId);
  if ("error" in found) return found;

  const { error } = await supabase.from("invoice_items").insert({
    id: parsed.data.lineId,
    visit_id: visitId,
    description: parsed.data.description,
    unit_price: parsed.data.price,
    qty: cents(parsed.data.qty),
  });
  if (error) {
    console.error("addCustomInvoiceItem failed", error);
    return { error: `The item could not be added to the bill. ${TRY_AGAIN}` };
  }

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

/** Changes a bill line's quantity or discount (USD off the line). Same rules as addInvoiceItem. */
export async function updateInvoiceItem(visitId: string, itemId: string, input: LineEditInput): Promise<BillResult> {
  await requireRole(["reception", "vet"]);
  if (!isUuid(visitId) || !isUuid(itemId)) return { error: "Unknown item." };
  const parsed = lineEditSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form." };
  const qty = cents(parsed.data.qty);
  const discount = cents(parsed.data.discount);

  const supabase = await createClient();
  const found = await editableVisit(supabase, visitId);
  if ("error" in found) return found;

  const { data: line } = await supabase
    .from("invoice_items")
    .select("unit_price")
    .eq("id", itemId)
    .eq("visit_id", visitId)
    .maybeSingle();
  if (!line) return { error: "This line is no longer on the bill." };
  if (discount > cents(qty * line.unit_price)) {
    return { error: "The discount cannot be more than the line's amount." };
  }

  const { error } = await supabase.from("invoice_items").update({ qty, discount }).eq("id", itemId).eq("visit_id", visitId);
  if (error) {
    console.error("updateInvoiceItem failed", error);
    return { error: `The line could not be changed. ${TRY_AGAIN}` };
  }

  refresh(visitId, found.visit.owner_id);
  return { ok: true };
}

/**
 * Sets when to remind the client about a deworming, tick or flea item sold on a counter bill (reception).
 * `nextDue` "" removes the reminder. It is saved as a dose given today, tied to the bill line: the database
 * then schedules the WhatsApp message, and drops it if the line is removed or the bill is cancelled.
 */
export async function setLineReminder(visitId: string, itemId: string, nextDue: string): Promise<BillResult> {
  await requireRole(["reception"]);
  if (!isUuid(visitId) || !isUuid(itemId)) return { error: "Unknown item." };

  const supabase = await createClient();
  const found = await editableVisit(supabase, visitId);
  if ("error" in found) return found;

  if (nextDue === "") {
    const { error } = await supabase.from("vaccinations").delete().eq("invoice_item_id", itemId).eq("visit_id", visitId);
    if (error) {
      console.error("setLineReminder delete failed", error);
      return { error: `The reminder could not be removed. ${TRY_AGAIN}` };
    }
    refresh(visitId, found.visit.owner_id);
    return { ok: true };
  }

  const today = todayInBeirut();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(nextDue) || Number.isNaN(Date.parse(nextDue))) return { error: "Enter a valid date." };
  if (nextDue < addDays(today, FIRST_REMINDER_DAYS)) {
    return { error: "Choose a date at least 4 days from today: the message is sent 3 days before." };
  }
  if (nextDue > addMonthsDays(today, 24, 0)) return { error: "Choose a date within 2 years." };

  const { data: line } = await supabase
    .from("invoice_items")
    .select("description, catalog_item_id, item:catalog_items(parasite_control, species), visit:visits(counter_sale, pet:pets(species))")
    .eq("id", itemId)
    .eq("visit_id", visitId)
    .maybeSingle();
  if (!line) return { error: "This line is no longer on the bill." };
  if (!line.visit?.counter_sale || !line.item?.parasite_control || !fitsSpecies(line.item, line.visit.pet?.species)) {
    return { error: "This item cannot have a reminder for this pet." };
  }

  const { error } = await supabase.from("vaccinations").upsert(
    {
      invoice_item_id: itemId,
      visit_id: visitId,
      pet_id: found.visit.pet_id,
      catalog_item_id: line.catalog_item_id,
      vaccine_name: line.description,
      date_given: today,
      next_due_date: nextDue,
    },
    { onConflict: "invoice_item_id" },
  );
  if (error) {
    console.error("setLineReminder failed", error);
    return { error: `The reminder could not be saved. ${TRY_AGAIN}` };
  }

  refresh(visitId, found.visit.owner_id);
  return { ok: true };
}

/**
 * Takes a payment for a visit (reception). Several payments are allowed, e.g. part cash and part
 * card, and a customer can pay off a balance after the visit is closed. The database refuses
 * a payment larger than the balance, and payments on visits that are waiting or cancelled.
 */
export async function takePayment(visitId: string, input: PaymentInput): Promise<BillResult> {
  await requireRole(["reception"]);
  if (!isUuid(visitId)) return { error: "Unknown visit." };
  const parsed = paymentSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form." };

  const supabase = await createClient();
  const [{ data: visit }, { data: money }] = await Promise.all([
    supabase.from("visits").select("status, owner_id").eq("id", visitId).maybeSingle(),
    supabase.from("visit_balance").select("balance").eq("visit_id", visitId).maybeSingle(),
  ]);
  if (!visit) return { error: "Unknown visit." };
  if (visit.status === "waiting" || visit.status === "cancelled") {
    return { error: `A payment cannot be taken on a ${visit.status} visit.` };
  }
  const balance = cents(money?.balance ?? 0);
  if (parsed.data.amount > balance) {
    return {
      error:
        balance > 0
          ? `The amount is more than the balance ($${balance.toFixed(2)}). Give the change back and enter the balance.`
          : "Nothing is left to pay on this visit.",
    };
  }

  const { error } = await supabase.from("payments").insert({
    visit_id: visitId,
    amount: parsed.data.amount,
    method: parsed.data.method,
    reference: parsed.data.reference || null,
  });
  if (error) {
    if (error.hint === "payment_over_balance") return { error: "The amount is more than the balance. Reload the page and try again." };
    console.error("takePayment failed", error);
    return { error: `The payment could not be saved. ${TRY_AGAIN}` };
  }

  refresh(visitId, visit.owner_id);
  return { ok: true };
}

/**
 * Closes a visit that is ready to pay, or a hospital stay when the patient goes home (reception). The bill and the record are locked from then on,
 * and the visit gets its receipt number (2027-0001...). The page warns first when the balance is not zero;
 * a customer who owes money can still pay it later on the same visit.
 */
export async function closeVisit(visitId: string): Promise<CloseResult> {
  await requireRole(["reception"]);
  if (!isUuid(visitId)) return { error: "Unknown visit." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("visits")
    .update({ status: "closed" })
    .eq("id", visitId)
    .in("status", CLOSABLE_STATUSES)
    .select("receipt_no, owner_id")
    .maybeSingle();
  if (error) {
    console.error("closeVisit failed", error);
    return { error: `The visit could not be closed. ${TRY_AGAIN}` };
  }
  if (!data) {
    const { data: now } = await supabase.from("visits").select("status").eq("id", visitId).maybeSingle();
    if (now?.status === "closed") return { error: "This visit is already closed." };
    return { error: "Only a visit that is ready to pay can be closed (the vet has not finished yet)." };
  }

  refresh(visitId, data.owner_id);
  return { receiptNo: data.receipt_no };
}
