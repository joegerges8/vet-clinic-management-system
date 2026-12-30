"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireRole } from "@/lib/auth";
import { isUuid } from "@/lib/owner";
import { createClient } from "@/lib/supabase/server";
import { COUNTER_SALE_REASON, OPEN_STATUSES } from "@/lib/visit";

const openVisitSchema = z.object({
  petId: z.string().refine(isUuid, "Unknown pet."),
  reason: z.string().trim().min(1, "Choose or write a reason for the visit.").max(500, "Keep the reason under 500 characters."),
});

export type OpenVisitInput = z.infer<typeof openVisitSchema>;
export type OpenVisitResult = { id: string } | { error: string };

/**
 * Opens a visit for a pet: it joins the waiting list.
 * Runs as the logged-in user; the database allows reception, vets and admins,
 * and refuses a second open visit for the same pet.
 */
export async function openVisit(input: OpenVisitInput): Promise<OpenVisitResult> {
  await requireRole(["reception", "vet"]);

  const parsed = openVisitSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the form and try again." };
  }
  const { petId, reason } = parsed.data;

  const supabase = await createClient();
  const { data: pet } = await supabase.from("pets").select("owner_id, deceased_at").eq("id", petId).maybeSingle();
  if (!pet) return { error: "Unknown pet." };
  if (pet.deceased_at) return { error: "This pet is marked as deceased." };

  const { data, error } = await supabase
    .from("visits")
    .insert({ pet_id: petId, reason, owner_id: pet.owner_id }) // no vet yet: the vet who clicks Start takes it
    .select("id")
    .single();

  if (error?.code === "23505") {
    return { error: "This pet already has an open visit. Find it on the waiting board." };
  }
  if (error || !data) {
    console.error("openVisit failed", error);
    return { error: "The visit could not be opened. Try again, or ask the administrator." };
  }

  revalidatePath(`/customers/${pet.owner_id}`);
  revalidatePath("/reception");
  revalidatePath("/vet");
  return { id: data.id };
}

/**
 * Opens a bill for something bought at the counter, without a visit (reception). It starts at "ready to pay",
 * so it does not join the vets' waiting list. The bill belongs to this pet, which has one open bill at a time:
 * opening again returns that one.
 */
export async function openBill(petId: string): Promise<OpenVisitResult> {
  await requireRole(["reception"]);
  if (!isUuid(petId)) return { error: "Unknown pet." };

  const supabase = await createClient();
  const { data: pet } = await supabase.from("pets").select("owner_id").eq("id", petId).maybeSingle();
  if (!pet) return { error: "Unknown pet." };

  const { data, error } = await supabase
    .from("visits")
    .insert({ pet_id: petId, owner_id: pet.owner_id, reason: COUNTER_SALE_REASON, status: "ready_for_payment", counter_sale: true })
    .select("id")
    .single();

  if (error?.code === "23505") {
    const { data: current } = await supabase
      .from("visits")
      .select("id")
      .eq("pet_id", petId)
      .eq("counter_sale", true)
      .in("status", OPEN_STATUSES)
      .maybeSingle();
    if (current) return { id: current.id };
  }
  if (error || !data) {
    console.error("openBill failed", error);
    return { error: "The bill could not be opened. Try again, or ask the administrator." };
  }

  revalidatePath(`/customers/${pet.owner_id}`);
  revalidatePath("/reception");
  return { id: data.id };
}

const cancelVisitSchema = z.object({
  visitId: z.string().refine(isUuid, "Unknown visit."),
  reason: z.string().trim().min(1, "Choose or write why the visit is cancelled.").max(300, "Keep it under 300 characters."),
});

/**
 * Cancels a visit that is still open (customer left, opened by mistake, ...).
 * The database deletes everything recorded in it (doses with their reminders, consultation, bill...).
 * The database refuses when a payment was already taken; staff may cancel, admins always.
 */
export async function cancelVisit(input: z.infer<typeof cancelVisitSchema>): Promise<OpenVisitResult> {
  await requireRole(["reception", "vet"]);

  const parsed = cancelVisitSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the form and try again." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("visits")
    .update({ status: "cancelled", cancel_reason: parsed.data.reason })
    .eq("id", parsed.data.visitId)
    .in("status", OPEN_STATUSES) // only visits still in progress
    .select("id, owner_id")
    .maybeSingle();

  if (error?.hint === "visit_has_payment") {
    return { error: "A payment was already taken for this visit, so it cannot be cancelled. Finish it at checkout." };
  }
  if (error) {
    console.error("cancelVisit failed", error);
    return { error: "The visit could not be cancelled. Try again, or ask the administrator." };
  }
  if (!data) return { error: "This visit is already finished or cancelled." };

  revalidatePath(`/customers/${data.owner_id}`);
  revalidatePath("/hospitalization");
  revalidatePath("/reception");
  revalidatePath("/vet");
  return { id: data.id };
}
