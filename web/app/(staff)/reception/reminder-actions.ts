"use server";

import { revalidatePath } from "next/cache";

import { requireRole } from "@/lib/auth";
import { isUuid } from "@/lib/owner";
import { todayInBeirut } from "@/lib/pet";
import { createClient } from "@/lib/supabase/server";

export type ReminderResult = { ok: true } | { error: string };

/** The day comes from the page, so an Undo just after midnight still finds its reminder. */
const isDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && value <= todayInBeirut();

/** Removes a pet from today's reminders. Its vaccination record and due date are not touched. */
export async function dismissReminder(petId: string, dueDate: string): Promise<ReminderResult> {
  await requireRole(["reception"]);
  if (!isUuid(petId) || !isDate(dueDate)) return { error: "Unknown reminder." };

  const supabase = await createClient();
  const { error } = await supabase.from("dismissed_reminders").insert({ pet_id: petId, due_date: dueDate });
  // 23505: someone else deleted it already.
  if (error && error.code !== "23505") {
    console.error("dismissReminder failed", error);
    return { error: "The reminder could not be deleted. Try again, or ask the administrator." };
  }
  revalidatePath("/reception");
  return { ok: true };
}

/** Undo: puts the pet back on the list. */
export async function restoreReminder(petId: string, dueDate: string): Promise<ReminderResult> {
  await requireRole(["reception"]);
  if (!isUuid(petId) || !isDate(dueDate)) return { error: "Unknown reminder." };

  const supabase = await createClient();
  const { error } = await supabase.from("dismissed_reminders").delete().eq("pet_id", petId).eq("due_date", dueDate);
  if (error) {
    console.error("restoreReminder failed", error);
    return { error: "The reminder could not be put back. Try again, or ask the administrator." };
  }
  revalidatePath("/reception");
  return { ok: true };
}
