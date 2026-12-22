"use server";

import type { SupabaseClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";

import {
  ACTIVE_APPOINTMENT,
  beirutParts,
  beirutToUtc,
  bookingSchema,
  slotSchema,
  type BookingInput,
  type SlotInput,
} from "@/lib/appointments";
import { requireRole } from "@/lib/auth";
import { isUuid } from "@/lib/owner";
import type { Database } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

export type AppointmentResult = { id: string } | { error: string };

const TRY_AGAIN = "Try again, or ask the administrator.";
/** A booking may start up to this long ago (e.g. booked while the customer is at the desk). */
const PAST_GRACE_MS = 15 * 60 * 1000;

function refresh(ownerId?: string) {
  revalidatePath("/reception/calendar");
  revalidatePath("/reception");
  if (ownerId) revalidatePath(`/customers/${ownerId}`);
}

/** UTC start and end of a slot; an error if it is in the past. */
function slotTimes(slot: { date: string; time: string; durationMin: number }): { start: string; end: string } | { error: string } {
  const start = beirutToUtc(slot.date, slot.time);
  if (new Date(start).getTime() < Date.now() - PAST_GRACE_MS) {
    return { error: "This time has already passed. Choose a later time." };
  }
  return { start, end: new Date(new Date(start).getTime() + slot.durationMin * 60_000).toISOString() };
}

/**
 * The message when the doctor is already booked (the database refuses overlapping appointments
 * for the same doctor): names the appointment in the way.
 */
async function clashMessage(
  supabase: SupabaseClient<Database>,
  doctorId: string,
  start: string,
  end: string,
  exceptId?: string,
): Promise<string> {
  let query = supabase
    .from("appointments")
    .select("scheduled_at, ends_at, pet:pets(name), doctor:doctors(name)")
    .eq("doctor_id", doctorId)
    .in("status", ACTIVE_APPOINTMENT)
    .lt("scheduled_at", end)
    .gt("ends_at", start)
    .order("scheduled_at")
    .limit(1);
  if (exceptId) query = query.neq("id", exceptId);
  const { data } = await query.maybeSingle();
  if (!data) return "The doctor already has an appointment at this time. Choose another time or doctor.";
  return `Dr ${data.doctor?.name ?? ""} is already booked ${beirutParts(data.scheduled_at).time}–${beirutParts(data.ends_at).time} (${data.pet?.name ?? "another patient"}). Choose another time, another doctor, or "Any doctor".`;
}

/** Books an appointment for a pet (reception). With a doctor, the database refuses a time the doctor is already booked. */
export async function bookAppointment(input: BookingInput): Promise<AppointmentResult> {
  await requireRole(["reception"]);
  const parsed = bookingSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form." };
  const b = parsed.data;
  const times = slotTimes(b);
  if ("error" in times) return times;

  const supabase = await createClient();
  const { data: pet } = await supabase.from("pets").select("owner_id, deceased_at").eq("id", b.petId).maybeSingle();
  if (!pet) return { error: "Unknown pet." };
  if (pet.deceased_at) return { error: "This pet is marked as deceased." };

  const { data, error } = await supabase
    .from("appointments")
    .insert({
      owner_id: pet.owner_id,
      pet_id: b.petId,
      scheduled_at: times.start,
      ends_at: times.end, // the database computes it again from the duration
      duration_min: b.durationMin,
      reason: b.reason,
      doctor_id: b.doctorId || null,
    })
    .select("id")
    .single();
  if (error?.code === "23P01" && b.doctorId) {
    return { error: await clashMessage(supabase, b.doctorId, times.start, times.end) };
  }
  if (error || !data) {
    console.error("bookAppointment failed", error);
    return { error: `The appointment could not be booked. ${TRY_AGAIN}` };
  }

  refresh(pet.owner_id);
  return { id: data.id };
}

/** Moves an appointment to another time, length or doctor. The WhatsApp reminders follow (database). */
export async function rescheduleAppointment(id: string, input: SlotInput): Promise<AppointmentResult> {
  await requireRole(["reception"]);
  if (!isUuid(id)) return { error: "Unknown appointment." };
  const parsed = slotSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form." };
  const s = parsed.data;
  const times = slotTimes(s);
  if ("error" in times) return times;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("appointments")
    .update({ scheduled_at: times.start, duration_min: s.durationMin, doctor_id: s.doctorId || null })
    .eq("id", id)
    .in("status", ACTIVE_APPOINTMENT)
    .select("id, owner_id")
    .maybeSingle();
  if (error?.code === "23P01" && s.doctorId) {
    return { error: await clashMessage(supabase, s.doctorId, times.start, times.end, id) };
  }
  if (error) {
    console.error("rescheduleAppointment failed", error);
    return { error: `The appointment could not be moved. ${TRY_AGAIN}` };
  }
  if (!data) return { error: "Only a booked appointment can be moved (this one is checked in, cancelled or a no-show)." };

  refresh(data.owner_id);
  return { id: data.id };
}

/** Cancels an appointment, or marks that the customer did not come. Pending reminders are cancelled (database). */
export async function setAppointmentOutcome(id: string, outcome: "cancelled" | "no_show"): Promise<AppointmentResult> {
  await requireRole(["reception"]);
  if (!isUuid(id) || (outcome !== "cancelled" && outcome !== "no_show")) return { error: "Unknown appointment." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("appointments")
    .update({ status: outcome })
    .eq("id", id)
    .in("status", ACTIVE_APPOINTMENT)
    .select("id, owner_id")
    .maybeSingle();
  if (error) {
    console.error("setAppointmentOutcome failed", error);
    return { error: `The appointment could not be changed. ${TRY_AGAIN}` };
  }
  if (!data) return { error: "This appointment is no longer booked (checked in, cancelled or a no-show already)." };

  refresh(data.owner_id);
  return { id: data.id };
}

/**
 * Checks in a customer who came for an appointment: opens the visit (reason from the appointment),
 * which joins the waiting board, and the appointment becomes "checked in" (database).
 */
export async function checkInAppointment(id: string): Promise<AppointmentResult> {
  await requireRole(["reception"]);
  if (!isUuid(id)) return { error: "Unknown appointment." };

  const supabase = await createClient();
  const { data: appt } = await supabase
    .from("appointments")
    .select("id, status, pet_id, owner_id, reason, pet:pets(deceased_at)")
    .eq("id", id)
    .maybeSingle();
  if (!appt) return { error: "Unknown appointment." };
  if (!ACTIVE_APPOINTMENT.includes(appt.status)) return { error: "This appointment is no longer booked." };
  if (appt.pet?.deceased_at) return { error: "This pet is marked as deceased." };

  const { data, error } = await supabase
    .from("visits")
    .insert({ pet_id: appt.pet_id, owner_id: appt.owner_id, reason: appt.reason, appointment_id: appt.id })
    .select("id")
    .single();
  if (error?.code === "23505") {
    return { error: "This pet already has an open visit. Find it on the waiting board." };
  }
  if (error || !data) {
    if (error?.hint === "appointment_not_active") return { error: "This appointment is no longer booked." };
    console.error("checkInAppointment failed", error);
    return { error: `The customer could not be checked in. ${TRY_AGAIN}` };
  }

  refresh(appt.owner_id);
  revalidatePath("/vet");
  return { id: data.id };
}
