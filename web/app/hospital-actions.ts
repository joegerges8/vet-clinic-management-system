"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireRole } from "@/lib/auth";
import { editableVisit } from "@/lib/bill";
import { isUuid } from "@/lib/owner";
import { todayInBeirut } from "@/lib/pet";
import { createClient } from "@/lib/supabase/server";

export type NoteResult = { ok: true } | { error: string };

const noteSchema = z.object({
  day: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid date.")
    .refine((d) => !Number.isNaN(Date.parse(d)), "Enter a valid date."),
  note: z.string().trim().min(1, "Write what was done.").max(2000, "Keep the note under 2000 characters."),
});

const TRY_AGAIN = "Try again, or ask the administrator.";

/** Pages that show the notes of a hospital stay. */
function refresh(visitId: string, ownerId: string) {
  revalidatePath("/hospitalization");
  revalidatePath(`/vet/visits/${visitId}`);
  revalidatePath(`/reception/visits/${visitId}/checkout`);
  revalidatePath(`/customers/${ownerId}`);
}

/**
 * Adds a daily note to a hospital stay, or changes one (`noteId`). Vets and reception, until the visit is closed
 * (the database enforces it too).
 */
export async function saveHospitalNote(
  visitId: string,
  input: z.infer<typeof noteSchema>,
  noteId?: string,
): Promise<NoteResult> {
  await requireRole(["reception", "vet"]);
  if (noteId !== undefined && !isUuid(noteId)) return { error: "Unknown note." };
  const parsed = noteSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form." };
  if (parsed.data.day > todayInBeirut()) return { error: "The date cannot be in the future." };

  const supabase = await createClient();
  const found = await editableVisit(supabase, visitId);
  if ("error" in found) return found;

  const { data, error } = noteId
    ? await supabase.from("hospital_notes").update(parsed.data).eq("id", noteId).eq("visit_id", visitId).select("id")
    : await supabase.from("hospital_notes").insert({ ...parsed.data, visit_id: visitId }).select("id");
  if (error) {
    console.error("saveHospitalNote failed", error);
    return { error: `The note could not be saved. ${TRY_AGAIN}` };
  }
  if (!data.length) return { error: "This note was removed. Reload the page." };

  refresh(visitId, found.visit.owner_id);
  return { ok: true };
}

export async function removeHospitalNote(visitId: string, noteId: string): Promise<NoteResult> {
  await requireRole(["reception", "vet"]);
  if (!isUuid(noteId)) return { error: "Unknown note." };

  const supabase = await createClient();
  const found = await editableVisit(supabase, visitId);
  if ("error" in found) return found;

  const { error } = await supabase.from("hospital_notes").delete().eq("id", noteId).eq("visit_id", visitId);
  if (error) {
    console.error("removeHospitalNote failed", error);
    return { error: `The note could not be removed. ${TRY_AGAIN}` };
  }

  refresh(visitId, found.visit.owner_id);
  return { ok: true };
}
