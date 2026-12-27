import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/supabase/database.types";
import { OPEN_STATUSES, type VisitStatus } from "@/lib/visit";

/** One card on the waiting board. */
export type BoardVisit = {
  id: string;
  status: VisitStatus;
  /** A bill opened at the counter, without a visit. */
  counterSale: boolean;
  reason: string;
  arrivedAt: string;
  startedAt: string | null;
  readyAt: string | null;
  /** When the hospital stay began. */
  hospitalizedAt: string | null;
  /** The latest daily note of the hospital stay. */
  lastNote: { day: string; note: string } | null;
  petId: string;
  ownerId: string;
  ownerName: string;
  phone: string;
  petName: string;
  species: string;
  allergies: string | null;
  birthDate: string | null;
  /** The doctor treating the patient (set when a doctor takes the patient). */
  doctorId: string | null;
  doctorName: string | null;
  /** What is left to pay (bill minus payments); shown on "Ready to pay" cards. */
  balance: number;
};

/**
 * All visits still in progress (waiting, with the vet, hospitalized, ready to pay), oldest first.
 * Works with the server or the browser Supabase client; the database's role rules apply.
 */
export async function loadBoard(supabase: SupabaseClient<Database>): Promise<BoardVisit[]> {
  const { data, error } = await supabase
    .from("visits")
    .select(
      "id, status, counter_sale, reason, arrived_at, consultation_started_at, ready_at, hospitalized_at, pet_id, owner_id, doctor_id, pet:pets(name, species, allergies, birth_date), owner:owners(first_name, last_name, phone), doctor:doctors(name), invoice_items(line_total), payments(amount), hospital_notes(day, note)",
    )
    .in("status", OPEN_STATUSES)
    .order("arrived_at")
    .order("day", { referencedTable: "hospital_notes", ascending: false })
    .order("created_at", { referencedTable: "hospital_notes", ascending: false })
    .limit(1, { referencedTable: "hospital_notes" });
  if (error) throw error;

  return (data ?? []).map((v) => ({
    id: v.id,
    status: v.status,
    counterSale: v.counter_sale,
    reason: v.reason,
    arrivedAt: v.arrived_at,
    startedAt: v.consultation_started_at,
    readyAt: v.ready_at,
    hospitalizedAt: v.hospitalized_at,
    lastNote: v.hospital_notes[0] ?? null,
    petId: v.pet_id,
    ownerId: v.owner_id,
    ownerName: v.owner ? `${v.owner.first_name} ${v.owner.last_name}` : "",
    phone: v.owner?.phone ?? "",
    petName: v.pet?.name ?? "",
    species: v.pet?.species ?? "",
    allergies: v.pet?.allergies ?? null,
    birthDate: v.pet?.birth_date ?? null,
    doctorId: v.doctor_id,
    doctorName: v.doctor?.name ?? null,
    balance:
      Math.round(
        (v.invoice_items.reduce((sum, i) => sum + (i.line_total ?? 0), 0) - v.payments.reduce((sum, p) => sum + p.amount, 0)) * 100,
      ) / 100,
  }));
}

/** A patient the vet has already treated today (visit finished or closed). */
export type SeenVisit = {
  id: string;
  status: VisitStatus;
  reason: string;
  startedAt: string;
  ownerId: string;
  ownerName: string;
  petName: string;
  species: string;
  diagnosis: string | null;
  doctorName: string | null;
};

/**
 * "Seen today": patients a doctor is with now, then visits started since `sinceIso` (midnight in
 * Beirut) and finished, newest first. Lets the vets go back to a patient without searching.
 */
export async function loadSeenToday(supabase: SupabaseClient<Database>, sinceIso: string): Promise<SeenVisit[]> {
  const { data, error } = await supabase
    .from("visits")
    .select(
      "id, status, reason, consultation_started_at, owner_id, pet:pets(name, species), owner:owners(first_name, last_name), consultation:consultations(diagnosis), doctor:doctors(name)",
    )
    // Patients a doctor is still with (whenever started), and those finished since midnight.
    .or(
      `status.eq.in_consultation,and(status.in.(ready_for_payment,closed),consultation_started_at.gte.${sinceIso})`,
    )
    .order("consultation_started_at", { ascending: false });
  if (error) throw error;

  // Still with a doctor first, then the finished ones, newest first.
  const rows = [...(data ?? [])].sort(
    (a, b) => Number(b.status === "in_consultation") - Number(a.status === "in_consultation"),
  );
  return rows.map((v) => ({
    id: v.id,
    status: v.status,
    reason: v.reason,
    startedAt: v.consultation_started_at ?? "",
    ownerId: v.owner_id,
    ownerName: v.owner ? `${v.owner.first_name} ${v.owner.last_name}` : "",
    petName: v.pet?.name ?? "",
    species: v.pet?.species ?? "",
    diagnosis: v.consultation?.diagnosis ?? null,
    doctorName: v.doctor?.name ?? null,
  }));
}

/** A visit closed today: the customer paid and left. */
export type FinishedVisit = {
  id: string;
  closedAt: string;
  reason: string;
  receiptNo: string | null;
  ownerId: string;
  ownerName: string;
  phone: string;
  petName: string;
  species: string;
  doctorName: string | null;
  /** What the customer paid for this visit. */
  paid: number;
};

/** Visits closed since `sinceIso` (midnight in Beirut), newest first. */
export async function loadFinishedToday(supabase: SupabaseClient<Database>, sinceIso: string): Promise<FinishedVisit[]> {
  const { data, error } = await supabase
    .from("visits")
    .select(
      "id, closed_at, reason, receipt_no, owner_id, pet:pets(name, species), owner:owners(first_name, last_name, phone), doctor:doctors(name), payments(amount)",
    )
    .eq("status", "closed")
    .gte("closed_at", sinceIso)
    .order("closed_at", { ascending: false });
  if (error) throw error;

  return (data ?? []).map((v) => ({
    id: v.id,
    closedAt: v.closed_at ?? "",
    reason: v.reason,
    receiptNo: v.receipt_no,
    ownerId: v.owner_id,
    ownerName: v.owner ? `${v.owner.first_name} ${v.owner.last_name}` : "",
    phone: v.owner?.phone ?? "",
    petName: v.pet?.name ?? "",
    species: v.pet?.species ?? "",
    doctorName: v.doctor?.name ?? null,
    paid: Math.round(v.payments.reduce((sum, p) => sum + p.amount, 0) * 100) / 100,
  }));
}

/** Midnight in Beirut on `day` ("YYYY-MM-DD"), as a UTC timestamp. Beirut is UTC+2 or UTC+3 (summer time). */
export function startOfDayInBeirut(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  const hour = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Beirut", hour: "2-digit", hourCycle: "h23" });
  for (const offset of [2, 3]) {
    const candidate = new Date(Date.UTC(y, m - 1, d, -offset));
    if (hour.format(candidate) === "00") return candidate.toISOString();
  }
  return new Date(Date.UTC(y, m - 1, d, -2)).toISOString();
}

/** A doctor of the clinic. The vets share one login; each visit records its doctor. */
export type Doctor = { id: string; name: string };

/** Active doctors, in the clinic's chosen order (Dr Vera, Dr Hayat, Dr George). */
export async function loadDoctors(supabase: SupabaseClient<Database>): Promise<Doctor[]> {
  const { data, error } = await supabase
    .from("doctors")
    .select("id, name")
    .eq("active", true)
    .order("position")
    .order("name");
  if (error) throw error;
  return data ?? [];
}
