"use server";

import { revalidatePath } from "next/cache";

import { requireRole } from "@/lib/auth";
import { ownerRow, ownerSchema, type OwnerInput } from "@/lib/owner";
import { createClient } from "@/lib/supabase/server";

export type CreateOwnerResult = { id: string } | { error: string };

/** Saves a new customer. Runs as the logged-in user, so the database's role rules apply. */
export async function createOwner(input: OwnerInput): Promise<CreateOwnerResult> {
  await requireRole(["reception", "vet"]);

  const parsed = ownerSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the form and try again." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("owners")
    .insert(ownerRow(parsed.data))
    .select("id")
    .single();

  if (error || !data) {
    console.error("createOwner failed", error);
    return { error: "The customer could not be saved. Try again, or ask the administrator." };
  }
  return { id: data.id };
}

/** Saves changes to a customer's details. Same rules as createOwner. */
export async function updateOwner(id: string, input: OwnerInput): Promise<CreateOwnerResult> {
  await requireRole(["reception", "vet"]);

  const parsed = ownerSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the form and try again." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("owners")
    .update(ownerRow(parsed.data))
    .eq("id", id)
    .select("id")
    .maybeSingle();

  if (error || !data) {
    console.error("updateOwner failed", error);
    return { error: "The changes could not be saved. Try again, or ask the administrator." };
  }
  // The profile page shows these details: drop any copy the browser kept.
  revalidatePath(`/customers/${id}`);
  return { id: data.id };
}
