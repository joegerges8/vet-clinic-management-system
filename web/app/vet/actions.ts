"use server";

import { revalidatePath } from "next/cache";

import { requireRole } from "@/lib/auth";
import { isUuid } from "@/lib/owner";
import { todayInBeirut } from "@/lib/pet";
import { createClient } from "@/lib/supabase/server";
import {
  consultationRow,
  consultationSchema,
  invoiceItemSchema,
  pastVaccinationSchema,
  prescriptionSchema,
  vaccinationSchema,
  type ConsultationInput,
  type InvoiceItemInput,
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
  revalidatePath(`/vet/visits/${visitId}`);
  revalidatePath("/reception");
  if (ownerId) revalidatePath(`/customers/${ownerId}`);
}

/**
 * The visit, if the vet may still write to it (status "with the vet").
 * Records can only be added during the consultation; after Finish the vet reopens it first.
 */
async function visitInConsultation(
  supabase: Supabase,
  visitId: string,
): Promise<{ visit: { id: string; pet_id: string; owner_id: string } } | { error: string }> {
  if (!isUuid(visitId)) return { error: "Unknown visit." };
  const { data } = await supabase.from("visits").select("id, status, pet_id, owner_id").eq("id", visitId).maybeSingle();
  if (!data) return { error: "Unknown visit." };
  if (data.status === "waiting") return { error: "Start the consultation first." };
  if (data.status !== "in_consultation") {
    return { error: "This visit is finished. Reopen it to make changes." };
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
 */
export async function startVisit(visitId: string, doctorId: string): Promise<ActionResult> {
  const staff = await requireRole(["vet"]);
  if (!isUuid(visitId)) return { error: "Unknown visit." };
  if (!isUuid(doctorId)) return { error: "Choose the doctor who takes this patient." };

  const supabase = await createClient();
  const { data: doctor } = await supabase.from("doctors").select("active").eq("id", doctorId).maybeSingle();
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

  refresh(visitId, data.owner_id);
  return { ok: true };
}

/**
 * Hand a patient over to another doctor (e.g. the first one has to leave). Only the doctor
 * changes: exam, vaccines, prescriptions and bill stay as they are. The new doctor must be free.
 */
export async function switchDoctor(visitId: string, doctorId: string): Promise<ActionResult> {
  await requireRole(["vet"]);
  if (!isUuid(doctorId)) return { error: "Choose the doctor who takes over." };

  const supabase = await createClient();
  const found = await visitInConsultation(supabase, visitId);
  if ("error" in found) return found;

  const { data: doctor } = await supabase.from("doctors").select("name, active").eq("id", doctorId).maybeSingle();
  if (!doctor?.active) return { error: "Unknown doctor." };

  const { error } = await supabase
    .from("visits")
    .update({ doctor_id: doctorId })
    .eq("id", visitId)
    .eq("status", "in_consultation");
  if (isBusyError(error)) return { error: await busyMessage(supabase, doctorId) };
  if (error) {
    console.error("switchDoctor failed", error);
    return { error: `The doctor could not be changed. ${TRY_AGAIN}` };
  }

  refresh(visitId, found.visit.owner_id);
  return { ok: true };
}

/** Finish: the visit moves to "ready to pay" on the reception board. */
export async function finishVisit(visitId: string): Promise<ActionResult> {
  await requireRole(["vet"]);
  const supabase = await createClient();
  const found = await visitInConsultation(supabase, visitId);
  if ("error" in found) return found;

  const { error } = await supabase
    .from("visits")
    .update({ status: "ready_for_payment" })
    .eq("id", visitId)
    .eq("status", "in_consultation");
  if (error) {
    console.error("finishVisit failed", error);
    return { error: `The visit could not be finished. ${TRY_AGAIN}` };
  }

  refresh(visitId, found.visit.owner_id);
  return { ok: true };
}

/** Reopen a finished visit to correct it, as long as reception has not taken a payment. */
export async function reopenVisit(visitId: string): Promise<ActionResult> {
  await requireRole(["vet"]);
  if (!isUuid(visitId)) return { error: "Unknown visit." };

  const supabase = await createClient();
  const { count } = await supabase.from("payments").select("id", { count: "exact", head: true }).eq("visit_id", visitId);
  if (count) return { error: "Reception has already taken a payment for this visit, so it cannot be reopened." };

  const { data, error } = await supabase
    .from("visits")
    .update({ status: "in_consultation" })
    .eq("id", visitId)
    .eq("status", "ready_for_payment")
    .select("id, owner_id")
    .maybeSingle();
  if (isBusyError(error)) {
    // The visit goes back to its own doctor, who is with another patient right now.
    const { data: visit } = await supabase.from("visits").select("doctor_id").eq("id", visitId).maybeSingle();
    return { error: visit?.doctor_id ? await busyMessage(supabase, visit.doctor_id) : `The visit could not be reopened. ${TRY_AGAIN}` };
  }
  if (error) {
    console.error("reopenVisit failed", error);
    return { error: `The visit could not be reopened. ${TRY_AGAIN}` };
  }
  if (!data) return { error: "Only a visit that is ready to pay can be reopened." };

  refresh(visitId, data.owner_id);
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
  const found = await visitInConsultation(supabase, visitId);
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

/** Adds a billing line for a price-list item (description and price are copied by the database). */
async function addBillLine(supabase: Supabase, visitId: string, catalogItemId: string, qty: number) {
  const { data: item } = await supabase
    .from("catalog_items")
    .select("name, price, active")
    .eq("id", catalogItemId)
    .maybeSingle();
  if (!item || !item.active) return { error: "This item is not on the price list any more." };

  const { error } = await supabase
    .from("invoice_items")
    .insert({ visit_id: visitId, catalog_item_id: catalogItemId, description: item.name, unit_price: item.price, qty });
  if (error) {
    console.error("add invoice item failed", error);
    return { error: `The item could not be added to the bill. ${TRY_AGAIN}` };
  }
  return null;
}

export async function addVaccination(visitId: string, input: VaccinationInput): Promise<ActionResult> {
  await requireRole(["vet"]);
  const parsed = vaccinationSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form." };
  const v = parsed.data;
  if (v.dateGiven > todayInBeirut()) return { error: "The date given cannot be in the future." };

  const supabase = await createClient();
  const found = await visitInConsultation(supabase, visitId);
  if ("error" in found) return found;

  const { data: vaccine } = await supabase
    .from("catalog_items")
    .select("name, type, active")
    .eq("id", v.catalogItemId)
    .maybeSingle();
  if (!vaccine || vaccine.type !== "vaccine" || !vaccine.active) return { error: "Choose a vaccine from the price list." };

  const { error } = await supabase.from("vaccinations").insert({
    visit_id: visitId,
    pet_id: found.visit.pet_id,
    catalog_item_id: v.catalogItemId,
    vaccine_name: vaccine.name,
    date_given: v.dateGiven,
    next_due_date: v.nextDueDate || null, // empty: the database fills it from the price list
    batch_no: v.batchNo || null,
  });
  if (error) {
    console.error("addVaccination failed", error);
    return { error: `The vaccine could not be saved. ${TRY_AGAIN}` };
  }

  if (v.addToBill) {
    const billError = await addBillLine(supabase, visitId, v.catalogItemId, 1);
    if (billError) return { error: `Vaccine saved, but ${billError.error.charAt(0).toLowerCase()}${billError.error.slice(1)}` };
  }

  refresh(visitId, found.visit.owner_id);
  return { ok: true };
}

export async function removeVaccination(visitId: string, vaccinationId: string): Promise<ActionResult> {
  await requireRole(["vet"]);
  if (!isUuid(vaccinationId)) return { error: "Unknown vaccine." };
  const supabase = await createClient();
  const found = await visitInConsultation(supabase, visitId);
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
  const found = await visitInConsultation(supabase, visitId);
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
  const found = await visitInConsultation(supabase, visitId);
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

// ---------------------------------------------------------------------------
// Billing
// ---------------------------------------------------------------------------

export async function addInvoiceItem(visitId: string, input: InvoiceItemInput): Promise<ActionResult> {
  await requireRole(["vet"]);
  const parsed = invoiceItemSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form." };

  const supabase = await createClient();
  const found = await visitInConsultation(supabase, visitId);
  if ("error" in found) return found;

  const billError = await addBillLine(supabase, visitId, parsed.data.catalogItemId, parsed.data.qty);
  if (billError) return billError;

  refresh(visitId, found.visit.owner_id);
  return { ok: true };
}

export async function removeInvoiceItem(visitId: string, itemId: string): Promise<ActionResult> {
  await requireRole(["vet"]);
  if (!isUuid(itemId)) return { error: "Unknown item." };
  const supabase = await createClient();
  const found = await visitInConsultation(supabase, visitId);
  if ("error" in found) return found;

  const { error, count } = await supabase
    .from("invoice_items")
    .delete({ count: "exact" })
    .eq("id", itemId)
    .eq("visit_id", visitId);
  if (error || !count) {
    if (error) console.error("removeInvoiceItem failed", error);
    return { error: `The item could not be removed. ${TRY_AGAIN}` };
  }
  refresh(visitId, found.visit.owner_id);
  return { ok: true };
}
