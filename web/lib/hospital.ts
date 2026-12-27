import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/supabase/database.types";

/** The daily notes of a hospital stay, newest day first, with who wrote each one. */
export function loadHospitalNotes(supabase: SupabaseClient<Database>, visitId: string) {
  return supabase
    .from("hospital_notes")
    .select("id, day, note, created_at, author:profiles(full_name, role)")
    .eq("visit_id", visitId)
    .order("day", { ascending: false })
    .order("created_at", { ascending: false });
}

/** Which day of the stay `now` is: 1 on the day the patient was hospitalized (Beirut days). */
export function stayDay(hospitalizedAt: string, now: Date): number {
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Beirut" });
  return Math.round((Date.parse(day.format(now)) - Date.parse(day.format(new Date(hospitalizedAt)))) / 86_400_000) + 1;
}
