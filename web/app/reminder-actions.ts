"use server";

import { revalidatePath } from "next/cache";

import { requireRole } from "@/lib/auth";
import { isUuid } from "@/lib/owner";
import { treatmentKey } from "@/lib/reminders";
import { createClient } from "@/lib/supabase/server";

export type ReminderResult = { ok: true } | { error: string };

const isDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));

/** Pages that list reminders: today's at reception, the coming ones on the vet's visit page and on the bill. */
function refresh() {
  revalidatePath("/reception");
  revalidatePath("/vet/visits/[id]", "page");
  revalidatePath("/reception/visits/[id]/checkout", "page");
}

/**
 * Deletes a pet's reminder of that due date, for one treatment or (without a name) for all of them: it leaves the lists and its automatic WhatsApp message is
 * cancelled (database). The vaccination record and its due date are not touched.
 */
export async function dismissReminder(petId: string, dueDate: string, treatment = ""): Promise<ReminderResult> {
  await requireRole(["reception", "vet"]);
  if (!isUuid(petId) || !isDate(dueDate) || treatment.length > 200) return { error: "Unknown reminder." };

  const supabase = await createClient();
  const { error } = await supabase.from("dismissed_reminders").insert({ pet_id: petId, due_date: dueDate, treatment: treatmentKey(treatment) });
  // 23505: someone else deleted it already.
  if (error && error.code !== "23505") {
    console.error("dismissReminder failed", error);
    return { error: "The reminder could not be deleted. Try again, or ask the administrator." };
  }
  refresh();
  return { ok: true };
}

/** Undo: the reminder and its WhatsApp message come back. */
export async function restoreReminder(petId: string, dueDate: string, treatment = ""): Promise<ReminderResult> {
  await requireRole(["reception", "vet"]);
  if (!isUuid(petId) || !isDate(dueDate) || treatment.length > 200) return { error: "Unknown reminder." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("dismissed_reminders")
    .delete()
    .eq("pet_id", petId)
    .eq("due_date", dueDate)
    .eq("treatment", treatmentKey(treatment));
  if (error) {
    console.error("restoreReminder failed", error);
    return { error: "The reminder could not be put back. Try again, or ask the administrator." };
  }
  refresh();
  return { ok: true };
}
