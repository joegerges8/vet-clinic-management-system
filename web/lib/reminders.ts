import type { SupabaseClient } from "@supabase/supabase-js";

import type { CalendarAppointment } from "@/lib/appointments";
import type { Database } from "@/lib/supabase/database.types";

/** Vaccine recalls of the old system were imported as appointments with this reason. Their time means nothing. */
const RECALL_PREFIX = "Vaccine due: ";

/** An imported vaccine recall, not a booking: nobody chose its time (or a doctor). */
export function isRecall(a: { reason: string; doctorId: string | null }): boolean {
  return a.reason.startsWith(RECALL_PREFIX) && !a.doctorId;
}

/** A pet with a vaccine or deworming treatment due today. One per pet. */
export type DueReminder = {
  petId: string;
  petName: string;
  species: string;
  ownerId: string;
  ownerName: string;
  /** "0" = missing. */
  phone: string;
  /** "Vaccine due: PCHR · Deworming due: MILBEMAX"; also the reason of the visit at check-in. */
  reason: string;
  /** The imported recall behind it: checking in also closes it. */
  appointmentId: string | null;
  status: "due" | "checked_in" | "no_show";
};

const DOSE_COLUMNS = "pet_id, vaccine_name, catalog_item_id, date_given, next_catalog_item_id";
type Dose = {
  pet_id: string;
  vaccine_name: string;
  catalog_item_id: string | null;
  date_given: string;
  next_catalog_item_id: string | null;
};

const doseName = (name: string) => name.trim().toLowerCase();

/** The pet has since had this treatment again, or the one that was to follow it. */
function isSuperseded(v: Dose, doses: Dose[]): boolean {
  return doses.some(
    (d) =>
      d.pet_id === v.pet_id &&
      ((d.date_given > v.date_given &&
        (v.catalog_item_id ? d.catalog_item_id === v.catalog_item_id : doseName(d.vaccine_name) === doseName(v.vaccine_name))) ||
        (!!v.next_catalog_item_id &&
          v.next_catalog_item_id !== v.catalog_item_id &&
          d.catalog_item_id === v.next_catalog_item_id &&
          d.date_given >= v.date_given)),
  );
}

/**
 * What is due today: the doses recorded with that due date, together with the imported recalls of the day.
 * Leaves out the pets reception deleted from the list.
 */
export async function loadDueToday(
  supabase: SupabaseClient<Database>,
  today: string,
  dayStart: string,
  recalls: CalendarAppointment[],
): Promise<DueReminder[]> {
  const { data: due, error } = await supabase
    .from("vaccinations")
    .select(
      `${DOSE_COLUMNS}, next_vaccine_name, item:catalog_items!vaccinations_catalog_item_id_fkey(type), next:catalog_items!vaccinations_next_catalog_item_id_fkey(type), pet:pets!inner(name, species, deceased_at, owner:owners(id, first_name, last_name, phone))`,
    )
    .eq("next_due_date", today)
    .is("pet.deceased_at", null);
  if (error) throw new Error(`Today's reminders could not be loaded: ${error.message}`);

  const petIds = [...new Set([...due.map((v) => v.pet_id), ...recalls.map((r) => r.petId)])];
  if (petIds.length === 0) return [];

  const [doses, visits, living, dismissed] = await Promise.all([
    supabase.from("vaccinations").select(DOSE_COLUMNS).in("pet_id", petIds),
    supabase
      .from("visits")
      .select("pet_id")
      .in("pet_id", petIds)
      .gte("arrived_at", dayStart)
      .eq("counter_sale", false)
      .neq("status", "cancelled"),
    supabase.from("pets").select("id").in("id", petIds).is("deceased_at", null),
    supabase.from("dismissed_reminders").select("pet_id").eq("due_date", today),
  ]);
  const failed = doses.error ?? visits.error ?? living.error ?? dismissed.error;
  if (failed) throw new Error(`Today's reminders could not be loaded: ${failed.message}`);
  const cameToday = new Set(visits.data?.map((v) => v.pet_id));
  const alive = new Set(living.data?.map((p) => p.id));

  const deleted = new Set(dismissed.data?.map((d) => d.pet_id));

  const byPet = new Map<string, DueReminder>();
  for (const r of recalls) {
    if (!alive.has(r.petId) || deleted.has(r.petId)) continue;
    const known = byPet.get(r.petId);
    if (known) {
      if (!known.reason.includes(r.reason)) known.reason += ` · ${r.reason}`;
      continue;
    }
    byPet.set(r.petId, {
      petId: r.petId,
      petName: r.petName,
      species: r.species,
      ownerId: r.ownerId,
      ownerName: r.ownerName,
      phone: r.phone,
      reason: r.reason,
      appointmentId: r.id,
      status: cameToday.has(r.petId) || r.status === "completed" ? "checked_in" : r.status === "no_show" ? "no_show" : "due",
    });
  }

  for (const v of due) {
    const owner = v.pet.owner;
    if (!owner || deleted.has(v.pet_id) || isSuperseded(v, doses.data ?? [])) continue;
    const name = (v.next_vaccine_name ?? v.vaccine_name).trim();
    // The item due next decides; an old paper record (no item) is a vaccine. Same rule as the WhatsApp message.
    const isVaccine = (v.next?.type ?? v.item?.type ?? "vaccine") === "vaccine";
    const reason = `${isVaccine ? "Vaccine" : "Deworming"} due: ${name}`;
    const known = byPet.get(v.pet_id);
    if (known) {
      // The import kept most recalls twice: as a dose's due date and as an appointment.
      if (!known.reason.toLowerCase().includes(name.toLowerCase())) known.reason += ` · ${reason}`;
      continue;
    }
    byPet.set(v.pet_id, {
      petId: v.pet_id,
      petName: v.pet.name,
      species: v.pet.species,
      ownerId: owner.id,
      ownerName: `${owner.first_name} ${owner.last_name}`,
      phone: owner.phone,
      reason,
      appointmentId: null,
      status: cameToday.has(v.pet_id) ? "checked_in" : "due",
    });
  }

  // Still to come first, then by pet name.
  return [...byPet.values()].sort(
    (a, b) => Number(a.status !== "due") - Number(b.status !== "due") || a.petName.localeCompare(b.petName),
  );
}
