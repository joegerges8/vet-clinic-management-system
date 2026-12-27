"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const markReadSchema = z.object({
  phone: z.string().min(1).max(30).nullable(),
  upTo: z.iso.datetime({ offset: true }),
});

/**
 * Marks messages as read (admin only): one number's, or everyone's when `phone` is null.
 * Only messages up to `upTo` (the newest one on screen), so one that arrives meanwhile stays new.
 */
export async function markMessagesRead(input: { phone: string | null; upTo: string }): Promise<{ ok: true } | { error: string }> {
  await requireRole(["admin"]);
  const parsed = markReadSchema.safeParse(input);
  if (!parsed.success) return { error: "The messages could not be marked as read." };

  const supabase = await createClient();
  let query = supabase
    .from("whatsapp_messages_in")
    .update({ seen_at: new Date().toISOString() })
    .is("seen_at", null)
    .lte("received_at", parsed.data.upTo);
  if (parsed.data.phone) query = query.eq("from_phone", parsed.data.phone);
  const { error } = await query;
  if (error) {
    console.error("markMessagesRead failed", error);
    return { error: "The messages could not be marked as read. Try again." };
  }

  revalidatePath("/admin", "layout"); // the sidebar shows how many are new
  return { ok: true };
}
