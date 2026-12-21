"use server";

import { revalidatePath } from "next/cache";

import { requireRole } from "@/lib/auth";
import { isUuid } from "@/lib/owner";
import { petRow, petSchema, type PetInput } from "@/lib/pet";
import { createClient } from "@/lib/supabase/server";

export type SavePetResult = { id: string } | { error: string; field?: keyof PetInput };

/** Turns a database error into a message staff can act on. */
function saveError(error: { code?: string; message?: string } | null): SavePetResult {
  if (error?.code === "23505" && error.message?.includes("microchip")) {
    return { error: "Another pet already has this microchip number.", field: "microchip_no" };
  }
  console.error("save pet failed", error);
  return { error: "The pet could not be saved. Try again, or ask the administrator." };
}

/** Adds a pet to a customer. Runs as the logged-in user, so the database's role rules apply. */
export async function createPet(ownerId: string, input: PetInput): Promise<SavePetResult> {
  await requireRole(["reception", "vet"]);
  if (!isUuid(ownerId)) return { error: "Unknown customer." };

  const parsed = petSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the form and try again." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("pets")
    .insert({ ...petRow(parsed.data), owner_id: ownerId })
    .select("id")
    .single();
  if (error || !data) return saveError(error);

  revalidatePath(`/reception/owners/${ownerId}`);
  return { id: data.id };
}

/** Saves changes to a pet. Same rules as createPet. */
export async function updatePet(petId: string, input: PetInput): Promise<SavePetResult> {
  await requireRole(["reception", "vet"]);
  if (!isUuid(petId)) return { error: "Unknown pet." };

  const parsed = petSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the form and try again." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("pets")
    .update(petRow(parsed.data))
    .eq("id", petId)
    .select("id, owner_id")
    .maybeSingle();
  if (error || !data) return saveError(error);

  revalidatePath(`/reception/owners/${data.owner_id}`);
  return { id: data.id };
}
