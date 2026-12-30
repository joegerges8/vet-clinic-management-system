import type { SupabaseClient } from "@supabase/supabase-js";

import { ACTIVE_APPOINTMENT, beirutParts, type CalendarAppointment } from "@/lib/appointments";
import { startOfDayInBeirut } from "@/lib/board";
import type { Database } from "@/lib/supabase/database.types";

/** Vaccine recalls of the old system were imported as appointments with this reason. Their time means nothing. */
export const RECALL_PREFIX = "Vaccine due: ";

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

/** How a deleted reminder names its treatment (dismissed_reminders.treatment); "" = all of that day. */
export const treatmentKey = doseName;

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

/** Dewormers of the old system: its records have no price-list item to tell them from vaccines. */
const DEWORMER_NAME = /^(antikyste|meltra|milbemax|veko|deworming|ak\b)/i;

type ItemKind = { type: string; parasite_control: boolean } | null;

/** The item due next decides (else the one given); a record without an item goes by its name. */
function isDeworming(name: string, item: ItemKind): boolean {
  return item ? item.parasite_control || item.type !== "vaccine" : DEWORMER_NAME.test(name.trim());
}

const dueReason = (name: string, deworming: boolean) => `${deworming ? "Deworming" : "Vaccine"} due: ${name}`;
const recallName = (reason: string) => reason.slice(RECALL_PREFIX.length).trim();

/** One treatment a pet is due for, on a coming day. */
export type UpcomingReminder = { date: string; name: string; deworming: boolean };

/** A pet's reminders from today on, soonest first, one per treatment, without the deleted ones. */
export function upcomingReminders(
  doses: (Dose & { next_due_date: string | null; next_vaccine_name: string | null; item: ItemKind; next: ItemKind })[],
  recalls: { date: string; reason: string }[],
  deleted: { due_date: string; treatment: string }[],
  today: string,
): UpcomingReminder[] {
  const due = [
    ...doses
      .filter((v) => !isSuperseded(v, doses))
      .map((v) => ({ date: v.next_due_date, name: (v.next_vaccine_name ?? v.vaccine_name).trim(), item: v.next ?? v.item })),
    // The import kept most recalls twice: as a dose's due date and as an appointment.
    ...recalls.map((r) => ({ date: r.date, name: recallName(r.reason), item: null })),
  ];
  const upcoming = new Map<string, UpcomingReminder>();
  for (const { date, name, item } of due) {
    if (!date || date < today) continue;
    if (deleted.some((d) => d.due_date === date && (d.treatment === "" || d.treatment === treatmentKey(name)))) continue;
    const key = `${date} ${treatmentKey(name)}`;
    if (!upcoming.has(key)) upcoming.set(key, { date, name, deworming: isDeworming(name, item) });
  }
  return [...upcoming.values()].sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
}

/** Loads a pet's coming vaccine and deworming reminders, for the bill. */
export async function loadUpcomingReminders(supabase: SupabaseClient<Database>, petId: string, today: string): Promise<UpcomingReminder[]> {
  const [doses, recalls, deleted] = await Promise.all([
    supabase
      .from("vaccinations")
      .select(
        `${DOSE_COLUMNS}, next_due_date, next_vaccine_name, item:catalog_items!vaccinations_catalog_item_id_fkey(type, parasite_control), next:catalog_items!vaccinations_next_catalog_item_id_fkey(type, parasite_control)`,
      )
      .eq("pet_id", petId),
    supabase
      .from("appointments")
      .select("scheduled_at, reason")
      .eq("pet_id", petId)
      .in("status", ACTIVE_APPOINTMENT)
      .is("doctor_id", null)
      .like("reason", `${RECALL_PREFIX}%`)
      .gte("scheduled_at", startOfDayInBeirut(today)),
    supabase.from("dismissed_reminders").select("due_date, treatment").eq("pet_id", petId).gte("due_date", today),
  ]);
  const failed = doses.error ?? recalls.error ?? deleted.error;
  if (failed) throw new Error(`The coming reminders could not be loaded: ${failed.message}`);
  return upcomingReminders(
    doses.data ?? [],
    (recalls.data ?? []).map((r) => ({ date: beirutParts(r.scheduled_at).date, reason: r.reason })),
    deleted.data ?? [],
    today,
  );
}

/**
 * What is due today: the doses recorded with that due date, together with the imported recalls of the day.
 * Leaves out the reminders staff deleted.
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
      `${DOSE_COLUMNS}, next_vaccine_name, item:catalog_items!vaccinations_catalog_item_id_fkey(type, parasite_control), next:catalog_items!vaccinations_next_catalog_item_id_fkey(type, parasite_control), pet:pets!inner(name, species, deceased_at, owner:owners(id, first_name, last_name, phone))`,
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
    supabase.from("dismissed_reminders").select("pet_id, treatment").eq("due_date", today),
  ]);
  const failed = doses.error ?? visits.error ?? living.error ?? dismissed.error;
  if (failed) throw new Error(`Today's reminders could not be loaded: ${failed.message}`);
  const cameToday = new Set(visits.data?.map((v) => v.pet_id));
  const alive = new Set(living.data?.map((p) => p.id));

  const isDeleted = (petId: string, name: string) =>
    !!dismissed.data?.some((d) => d.pet_id === petId && (d.treatment === "" || d.treatment === treatmentKey(name)));

  const byPet = new Map<string, DueReminder>();
  for (const r of recalls) {
    if (!alive.has(r.petId)) continue;
    const name = recallName(r.reason);
    if (isDeleted(r.petId, name)) continue;
    const reason = dueReason(name, isDeworming(name, null));
    const known = byPet.get(r.petId);
    if (known) {
      if (!known.reason.includes(reason)) known.reason += ` · ${reason}`;
      continue;
    }
    byPet.set(r.petId, {
      petId: r.petId,
      petName: r.petName,
      species: r.species,
      ownerId: r.ownerId,
      ownerName: r.ownerName,
      phone: r.phone,
      reason,
      appointmentId: r.id,
      status: cameToday.has(r.petId) || r.status === "completed" ? "checked_in" : r.status === "no_show" ? "no_show" : "due",
    });
  }

  for (const v of due) {
    const owner = v.pet.owner;
    if (!owner || isSuperseded(v, doses.data ?? [])) continue;
    const name = (v.next_vaccine_name ?? v.vaccine_name).trim();
    if (isDeleted(v.pet_id, name)) continue;
    const reason = dueReason(name, isDeworming(name, v.next ?? v.item));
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
