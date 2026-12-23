"use server";

import { revalidatePath } from "next/cache";

import { requireRole } from "@/lib/auth";
import { clinicSettingsSchema, type ClinicSettingsInput } from "@/lib/billing";
import { createClient } from "@/lib/supabase/server";

/** Saves the clinic details printed on receipts and visit summaries (admin only). */
export async function saveClinicSettings(input: ClinicSettingsInput): Promise<{ ok: true } | { error: string }> {
  await requireRole(["admin"]);
  const parsed = clinicSettingsSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form." };

  const supabase = await createClient();
  const { error, count } = await supabase
    .from("clinic_settings")
    .update(
      {
        name: parsed.data.name,
        address: parsed.data.address || null,
        phone: parsed.data.phone || null,
        receipt_footer: parsed.data.receipt_footer || null,
      },
      { count: "exact" },
    )
    .eq("id", true);
  if (error || !count) {
    if (error) console.error("saveClinicSettings failed", error);
    return { error: "The clinic details could not be saved. Try again." };
  }

  revalidatePath("/admin", "layout"); // the sidebar shows the clinic name
  revalidatePath("/print", "layout");
  return { ok: true };
}
