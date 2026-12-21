"use server";

import { requireRole } from "@/lib/auth";
import { ownerRow, ownerSchema, type OwnerInput } from "@/lib/owner";
import { createClient } from "@/lib/supabase/server";

export type CreateOwnerResult = { id: string } | { error: string };

/** Saves a new customer. Runs as the logged-in user, so the database's role rules apply. */
export async function createOwner(input: OwnerInput): Promise<CreateOwnerResult> {
  await requireRole(["reception"]);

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
