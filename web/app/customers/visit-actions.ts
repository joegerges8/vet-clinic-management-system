"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireRole } from "@/lib/auth";
import { isUuid } from "@/lib/owner";
import { createClient } from "@/lib/supabase/server";

const openVisitSchema = z.object({
  petId: z.string().refine(isUuid, "Unknown pet."),
  reason: z.string().trim().min(1, "Choose or write a reason for the visit.").max(500, "Keep the reason under 500 characters."),
  vetId: z.string().refine((v) => v === "" || isUuid(v), "Unknown vet."),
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
  const { petId, reason, vetId } = parsed.data;

  const supabase = await createClient();
  const { data: pet } = await supabase.from("pets").select("owner_id, deceased_at").eq("id", petId).maybeSingle();
  if (!pet) return { error: "Unknown pet." };
  if (pet.deceased_at) return { error: "This pet is marked as deceased." };

  const { data, error } = await supabase
    .from("visits")
    .insert({ pet_id: petId, reason, vet_id: vetId || null, owner_id: pet.owner_id })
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
