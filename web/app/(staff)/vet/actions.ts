"use server";

import { revalidatePath } from "next/cache";

import { requireRole } from "@/lib/auth";
import { isUuid } from "@/lib/owner";
import { todayInBeirut } from "@/lib/pet";
import { addBillLine, editableVisit } from "@/lib/bill";
import { createClient } from "@/lib/supabase/server";
import { UNDER_CARE_STATUSES } from "@/lib/visit";
import {
  addMonthsDays,
  consultationRow,
  consultationSchema,
  pastVaccinationSchema,
  prescriptionSchema,
  vaccinationSchema,
  type ConsultationInput,
  type PastVaccinationInput,
  type PrescriptionInput,
  type VaccinationInput,
} from "@/lib/vet";

export type ActionResult = { ok: true } | { error: string };

const TRY_AGAIN = "Try again, or ask the administrator.";
type Supabase = Awaited<ReturnType<typeof createClient>>;

/** Pages that show a visit's status or records. */
function refresh(visitId: string, ownerId?: string) {
  revalidatePath("/vet");
  revalidatePath("/hospitalization");
  revalidatePath(`/vet/visits/${visitId}`);
  revalidatePath(`/reception/visits/${visitId}/checkout`);
  revalidatePath("/reception");
  if (ownerId) revalidatePath(`/customers/${ownerId}`);
}

/**
 * The visit, if a doctor has the patient: with the vet right now, or hospitalized (for Finish and Switch doctor).
 * Records and the bill use editableVisit: they stay editable after Finish, until the visit is closed.
 */
async function visitUnderCare(
  supabase: Supabase,
  visitId: string,
): Promise<{ visit: { id: string; pet_id: string; owner_id: string } } | { error: string }> {
  if (!isUuid(visitId)) return { error: "Unknown visit." };
  const { data } = await supabase.from("visits").select("id, status, pet_id, owner_id").eq("id", visitId).maybeSingle();
  if (!data) return { error: "Unknown visit." };
  if (data.status === "waiting") return { error: "Start the consultation first." };
  if (!UNDER_CARE_STATUSES.includes(data.status)) {
    return { error: "This visit is already finished." };
  }
  return { visit: data };
}

// ---------------------------------------------------------------------------
// Visit status
// ---------------------------------------------------------------------------

/** True when the database refused because the doctor already has a patient (one consultation per doctor). */
function isBusyError(error: { code?: string; message?: string } | null): boolean {
  return error?.code === "23505" && !!error.message?.includes("visits_one_consultation_per_doctor");
}

/** "Dr Hayat is already with Max…", naming the patient the doctor is with. */
async function busyMessage(supabase: Supabase, doctorId: string): Promise<string> {
  const [{ data: doctor }, { data: current }] = await Promise.all([
    supabase.from("doctors").select("name").eq("id", doctorId).maybeSingle(),
    supabase.from("visits").select("pet:pets(name)").eq("doctor_id", doctorId).eq("status", "in_consultation").maybeSingle(),
  ]);
  const who = doctor ? `Dr ${doctor.name}` : "This doctor";
  const pet = current?.pet?.name;
  return `${who} is already with ${pet ?? "a patient"}. Finish that visit before taking another patient.`;
}

/**
 * Start: the chosen doctor takes the patient; the visit moves to "with the vet".
 * The vets share one login, so the doctor is picked on the Start button.
 * `leaving`: the browser goes to the visit page next. The page it leaves is then not reloaded, which
 * would only delay the visit; the patient list updates by itself (live).
 */
export async function startVisit(visitId: string, doctorId: string, leaving: boolean): Promise<ActionResult> {
  const supabase = await createClient();
  const [staff, { data: doctor }] = await Promise.all([
    requireRole(["vet"]),
    supabase.from("doctors").select("active").eq("id", doctorId).maybeSingle(),
  ]);
  if (staff.role !== "vet") return { error: "Only the vets can take a patient." }; // admins may look, not take
  if (!isUuid(visitId)) return { error: "Unknown visit." };
  if (!isUuid(doctorId)) return { error: "Choose the doctor who takes this patient." };
  if (!doctor?.active) return { error: "Unknown doctor." };

  const { data, error } = await supabase
    .from("visits")
    .update({ status: "in_consultation", vet_id: staff.id, doctor_id: doctorId })
    .eq("id", visitId)
    .eq("status", "waiting")
    .select("id, owner_id")
    .maybeSingle();

  if (isBusyError(error)) return { error: await busyMessage(supabase, doctorId) };
  if (error) {
    console.error("startVisit failed", error);
    return { error: `The consultation could not be started. ${TRY_AGAIN}` };
  }
  if (!data) {
    const { data: now } = await supabase
      .from("visits")
      .select("status, doctor:doctors(name)")
      .eq("id", visitId)
      .maybeSingle();
    if (now?.status === "in_consultation") {
      return { error: `${now.doctor?.name ? "Dr " + now.doctor.name : "Another doctor"} has already taken this patient.` };
    }
    return { error: "This visit is no longer waiting." };
  }

  if (!leaving) refresh(visitId, data.owner_id);
  return { ok: true };
}

/**
 * Hand a patient over to another doctor (e.g. the first one has to leave). Only the doctor
 * changes: exam, vaccines, prescriptions and bill stay as they are. The new doctor must be free, unless the patient is hospitalized.
 */
export async function switchDoctor(visitId: string, doctorId: string): Promise<ActionResult> {
  await requireRole(["vet"]);
  if (!isUuid(doctorId)) return { error: "Choose the doctor who takes over." };

  const supabase = await createClient();
  const found = await visitUnderCare(supabase, visitId);
  if ("error" in found) return found;

  const { data: doctor } = await supabase.from("doctors").select("name, active").eq("id", doctorId).maybeSingle();
  if (!doctor?.active) return { error: "Unknown doctor." };

  const { error } = await supabase
    .from("visits")
    .update({ doctor_id: doctorId })
    .eq("id", visitId)
    .in("status", UNDER_CARE_STATUSES);
  if (isBusyError(error)) return { error: await busyMessage(supabase, doctorId) };
  if (error) {
    console.error("switchDoctor failed", error);
    return { error: `The doctor could not be changed. ${TRY_AGAIN}` };
  }

  refresh(visitId, found.visit.owner_id);
  return { ok: true };
}

/**
 * Hospitalize: the patient stays at the clinic and the visit stays open, so treatments and bill items can be
 * added every day. The doctor is free to take other patients.
 */
export async function hospitalizeVisit(visitId: string): Promise<ActionResult> {
  await requireRole(["vet"]);
  if (!isUuid(visitId)) return { error: "Unknown visit." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("visits")
    .update({ status: "hospitalized" })
    .eq("id", visitId)
    .eq("status", "in_consultation")
    .select("owner_id")
    .maybeSingle();
  if (error) {
    console.error("hospitalizeVisit failed", error);
    return { error: `The patient could not be hospitalized. ${TRY_AGAIN}` };
  }
  if (!data) return { error: "Only a patient who is with the vet can be hospitalized. Reload the page." };

  refresh(visitId, data.owner_id);
  return { ok: true };
}

/** Finish (or, after a hospital stay, Discharge): the visit moves to "ready to pay" on the reception board. */
export async function finishVisit(visitId: string): Promise<ActionResult> {
  await requireRole(["vet"]);
  const supabase = await createClient();
  const found = await visitUnderCare(supabase, visitId);
  if ("error" in found) return found;

  const { error } = await supabase
    .from("visits")
    .update({ status: "ready_for_payment" })
    .eq("id", visitId)
    .in("status", UNDER_CARE_STATUSES);
  if (error) {
    console.error("finishVisit failed", error);
    return { error: `The visit could not be finished. ${TRY_AGAIN}` };
  }

  refresh(visitId, found.visit.owner_id);
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Exam and follow-up (saved automatically)
// ---------------------------------------------------------------------------

export async function saveConsultation(visitId: string, input: ConsultationInput): Promise<ActionResult> {
  await requireRole(["vet"]);
  const parsed = consultationSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form." };

  const supabase = await createClient();
  const found = await editableVisit(supabase, visitId);
  if ("error" in found) return found;

  const { error } = await supabase
    .from("consultations")
    .upsert({ visit_id: visitId, ...consultationRow(parsed.data) }, { onConflict: "visit_id" });
  if (error) {
    console.error("saveConsultation failed", error);
    return { error: "Not saved. Check the connection; it will try again when you type." };
  }
  // No revalidate here: the form already shows what was typed, and this runs every few seconds.
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Vaccines
// ---------------------------------------------------------------------------

export async function addVaccination(visitId: string, input: VaccinationInput): Promise<ActionResult> {
  await requireRole(["vet"]);
  const parsed = vaccinationSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form." };
  const v = parsed.data;
  if (v.dateGiven > todayInBeirut()) return { error: "The date given cannot be in the future." };

  const supabase = await createClient();
  const found = await editableVisit(supabase, visitId);
  if ("error" in found) return found;

  const { data: vaccine } = await supabase
    .from("catalog_items")
    .select("name, type, active, parasite_control")
    .eq("id", v.catalogItemId)
    .maybeSingle();
  const { data: schedules } = await supabase
    .from("vaccine_schedules")
    .select("id, months, days, next_catalog_item_id, next:catalog_items!vaccine_schedules_next_catalog_item_id_fkey(name)")
    .eq("catalog_item_id", v.catalogItemId);
  // Deworming, tick and flea items are given here too, whatever their own type.
  if (!vaccine || !vaccine.active || (vaccine.type !== "vaccine" && !vaccine.parasite_control && !schedules?.length)) {
    return { error: "Choose an item from the price list." };
  }

  // The vet must pick when to remind the client when the item has a schedule.
  let nextDue = v.nextDueDate;
  let nextItemId: string | null = null;
  let nextName: string | null = null;
  if (schedules?.length) {
    const choice = schedules.find((s) => s.id === v.scheduleId);
    if (!choice) return { error: "Choose when to remind the client." };
    nextDue ||= addMonthsDays(v.dateGiven, choice.months, choice.days);
    nextItemId = choice.next_catalog_item_id;
    nextName = choice.next?.name ?? null;
  }

  const { error } = await supabase.from("vaccinations").insert({
    visit_id: visitId,
    pet_id: found.visit.pet_id,
    catalog_item_id: v.catalogItemId,
    vaccine_name: vaccine.name,
    date_given: v.dateGiven,
    next_due_date: nextDue || null, // empty: the database fills it from the price list
    next_catalog_item_id: nextItemId,
    next_vaccine_name: nextName,
    batch_no: v.batchNo || null,
  });
  if (error) {
    console.error("addVaccination failed", error);
    return { error: `The vaccine could not be saved. ${TRY_AGAIN}` };
  }

  if (v.addToBill) {
    // Pills dosed by weight come with the quantity the form worked out (the vet can change it there).
    const billError = await addBillLine(supabase, visitId, v.catalogItemId, v.billQty ?? 1);
    if (billError) return { error: `Vaccine saved, but ${billError.error.charAt(0).toLowerCase()}${billError.error.slice(1)}` };
  }

  refresh(visitId, found.visit.owner_id);
  return { ok: true };
}

export async function removeVaccination(visitId: string, vaccinationId: string): Promise<ActionResult> {
  await requireRole(["vet"]);
  if (!isUuid(vaccinationId)) return { error: "Unknown vaccine." };
  const supabase = await createClient();
  const found = await editableVisit(supabase, visitId);
  if ("error" in found) return found;

  const { error, count } = await supabase
    .from("vaccinations")
    .delete({ count: "exact" })
    .eq("id", vaccinationId)
    .eq("visit_id", visitId);
  if (error || !count) {
    if (error) console.error("removeVaccination failed", error);
    return { error: `The vaccine could not be removed. ${TRY_AGAIN}` };
  }
  refresh(visitId, found.visit.owner_id);
  return { ok: true };
}

/** A vaccine from the pet's old paper records: no visit, no bill. */
export async function addPastVaccination(petId: string, input: PastVaccinationInput): Promise<ActionResult> {
  await requireRole(["vet"]);
  if (!isUuid(petId)) return { error: "Unknown pet." };
  const parsed = pastVaccinationSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form." };
  const v = parsed.data;
  if (v.dateGiven > todayInBeirut()) return { error: "The date given cannot be in the future." };

  const supabase = await createClient();
  const { data: pet } = await supabase.from("pets").select("owner_id, birth_date").eq("id", petId).maybeSingle();
  if (!pet) return { error: "Unknown pet." };
  if (pet.birth_date && v.dateGiven < pet.birth_date) return { error: "The date given is before the pet's birth date." };

  let name = v.vaccineName;
  if (v.catalogItemId) {
    const { data: vaccine } = await supabase.from("catalog_items").select("name, type").eq("id", v.catalogItemId).maybeSingle();
    if (!vaccine || vaccine.type !== "vaccine") return { error: "Choose a vaccine from the list." };
    name = vaccine.name;
  }

  const { error } = await supabase.from("vaccinations").insert({
    pet_id: petId,
    visit_id: null,
    catalog_item_id: v.catalogItemId || null,
    vaccine_name: name,
    date_given: v.dateGiven,
    next_due_date: v.nextDueDate || null,
    batch_no: v.batchNo || null,
  });
  if (error) {
    console.error("addPastVaccination failed", error);
    return { error: `The vaccine could not be saved. ${TRY_AGAIN}` };
  }

  revalidatePath(`/customers/${pet.owner_id}`);
  revalidatePath("/vet/visits/[id]", "page");
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Prescriptions
// ---------------------------------------------------------------------------

export async function addPrescription(visitId: string, input: PrescriptionInput): Promise<ActionResult> {
  await requireRole(["vet"]);
  const parsed = prescriptionSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form." };
  const p = parsed.data;

  const supabase = await createClient();
  const found = await editableVisit(supabase, visitId);
  if ("error" in found) return found;

  const { error } = await supabase.from("prescriptions").insert({
    visit_id: visitId,
    catalog_item_id: p.catalogItemId || null,
    medication: p.medication,
    dose: p.dose || null,
    frequency: p.frequency || null,
    duration: p.duration || null,
    route: p.route || null,
    instructions: p.instructions || null,
  });
  if (error) {
    console.error("addPrescription failed", error);
    return { error: `The prescription could not be saved. ${TRY_AGAIN}` };
  }

  if (p.catalogItemId && p.billQty > 0) {
    const billError = await addBillLine(supabase, visitId, p.catalogItemId, p.billQty);
    if (billError) return { error: `Prescription saved, but ${billError.error.charAt(0).toLowerCase()}${billError.error.slice(1)}` };
  }

  refresh(visitId, found.visit.owner_id);
  return { ok: true };
}

export async function removePrescription(visitId: string, prescriptionId: string): Promise<ActionResult> {
  await requireRole(["vet"]);
  if (!isUuid(prescriptionId)) return { error: "Unknown prescription." };
  const supabase = await createClient();
  const found = await editableVisit(supabase, visitId);
  if ("error" in found) return found;

  const { error, count } = await supabase
    .from("prescriptions")
    .delete({ count: "exact" })
    .eq("id", prescriptionId)
    .eq("visit_id", visitId);
  if (error || !count) {
    if (error) console.error("removePrescription failed", error);
    return { error: `The prescription could not be removed. ${TRY_AGAIN}` };
  }
  refresh(visitId, found.visit.owner_id);
  return { ok: true };
}
