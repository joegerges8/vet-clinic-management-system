import { z } from "zod";

import type { Database } from "@/lib/supabase/database.types";
import { addDays } from "@/lib/vet";

export type AppointmentStatus = Database["public"]["Enums"]["appointment_status"];

/** Statuses of an appointment that is still to come (they block the doctor's time and send reminders). */
export const ACTIVE_APPOINTMENT: AppointmentStatus[] = ["scheduled", "confirmed"];

export const APPOINTMENT_STATUS_LABEL: Record<AppointmentStatus, string> = {
  scheduled: "Booked",
  confirmed: "Confirmed",
  completed: "Checked in",
  cancelled: "Cancelled",
  no_show: "No-show",
};

/** Calendar colours per status (block and badge). */
export const APPOINTMENT_STATUS_CLASS: Record<AppointmentStatus, string> = {
  scheduled: "border-sky-300 bg-sky-50 text-sky-950",
  confirmed: "border-emerald-300 bg-emerald-50 text-emerald-950",
  completed: "border-zinc-300 bg-zinc-100 text-zinc-600",
  cancelled: "border-zinc-200 bg-white text-zinc-400 line-through",
  no_show: "border-red-300 bg-red-50 text-red-900",
};

export const DURATIONS = [15, 20, 30, 45, 60, 90, 120] as const;
export const DEFAULT_DURATION = 20;

export const APPOINTMENT_REASONS = ["Vaccine", "Checkup", "Follow-up", "Sick", "Grooming", "Surgery"] as const;

/** Day view hours (Beirut). The grid grows when an appointment falls outside them. */
export const DAY_START_HOUR = 8;
export const DAY_END_HOUR = 20;
export const SLOT_MINUTES = 15;

// ---------------------------------------------------------------------------
// Beirut time. Appointments are stored in UTC; staff see and type Beirut time.
// ---------------------------------------------------------------------------

const TZ = "Asia/Beirut";
const partsFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** Beirut date ("YYYY-MM-DD"), time ("HH:MM") and minutes since midnight of a timestamp. */
export function beirutParts(value: string | Date): { date: string; time: string; minutes: number } {
  const p = Object.fromEntries(partsFormat.formatToParts(typeof value === "string" ? new Date(value) : value).map((x) => [x.type, x.value]));
  const hour = Number(p.hour) % 24;
  return {
    date: `${p.year}-${p.month}-${p.day}`,
    time: `${String(hour).padStart(2, "0")}:${p.minute}`,
    minutes: hour * 60 + Number(p.minute),
  };
}

/** A Beirut date and time ("2027-01-05", "10:30") as a UTC timestamp. Beirut is UTC+2, or UTC+3 in summer. */
export function beirutToUtc(date: string, time: string): string {
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  for (const offset of [2, 3]) {
    const candidate = new Date(Date.UTC(y, m - 1, d, hh - offset, mm));
    const back = beirutParts(candidate);
    if (back.date === date && back.time === time) return candidate.toISOString();
  }
  // A time skipped by the change to summer time: take the hour after.
  return new Date(Date.UTC(y, m - 1, d, hh - 2, mm)).toISOString();
}

/** Monday of the week that contains `date`. */
export function weekStart(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = Sunday
  return addDays(date, -((weekday + 6) % 7));
}

/** "10:30" plus minutes, as "HH:MM" (same day). */
export function addMinutes(time: string, minutes: number): string {
  const [h, m] = time.split(":").map(Number);
  const total = h * 60 + m + minutes;
  return `${String(Math.floor(total / 60) % 24).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

/** A time to offer when booking: the next quarter hour today, or 09:00 on another day. */
export function suggestTime(date: string, today: string): string {
  if (date !== today) return "09:00";
  const now = beirutParts(new Date()).minutes;
  const next = Math.ceil((now + 1) / SLOT_MINUTES) * SLOT_MINUTES;
  return next >= 24 * 60 ? "23:45" : addMinutes("00:00", next);
}

const dayFormat = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const longDayFormat = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** "Tue 5 Jan" for a "YYYY-MM-DD" day. */
export function formatDay(date: string): string {
  return dayFormat.format(new Date(`${date}T12:00:00Z`));
}

/** "Tuesday 5 January 2027" for a "YYYY-MM-DD" day. */
export function formatLongDay(date: string): string {
  return longDayFormat.format(new Date(`${date}T12:00:00Z`));
}

// ---------------------------------------------------------------------------
// Forms
// ---------------------------------------------------------------------------

const uuid = /^[0-9a-f-]{36}$/i;

/** When and with whom: used to book and to reschedule. */
export const slotSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose the date."),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Choose the time."),
  durationMin: z.number().int().min(5, "Too short.").max(480, "Too long."),
  /** "" = any doctor. */
  doctorId: z.string().refine((v) => v === "" || uuid.test(v), "Unknown doctor."),
});
export type SlotInput = z.input<typeof slotSchema>;

export const bookingSchema = slotSchema.extend({
  petId: z.string().regex(uuid, "Choose the pet."),
  reason: z.string().trim().min(1, "Choose or write the reason.").max(300, "Keep the reason under 300 characters."),
});
export type BookingInput = z.input<typeof bookingSchema>;

/** One appointment as the calendar and the lists show it. */
export type CalendarAppointment = {
  id: string;
  status: AppointmentStatus;
  scheduledAt: string;
  endsAt: string;
  durationMin: number;
  reason: string;
  doctorId: string | null;
  doctorName: string | null;
  petId: string;
  petName: string;
  species: string;
  ownerId: string;
  ownerName: string;
  phone: string;
};

/** Columns of the Supabase select that `toCalendarAppointment` reads. */
export const APPOINTMENT_SELECT =
  "id, status, scheduled_at, ends_at, duration_min, reason, doctor_id, pet_id, owner_id, doctor:doctors(name), pet:pets(name, species), owner:owners(first_name, last_name, phone)";

export function toCalendarAppointment(a: {
  id: string;
  status: AppointmentStatus;
  scheduled_at: string;
  ends_at: string;
  duration_min: number;
  reason: string;
  doctor_id: string | null;
  pet_id: string;
  owner_id: string;
  doctor: { name: string } | null;
  pet: { name: string; species: string } | null;
  owner: { first_name: string; last_name: string; phone: string } | null;
}): CalendarAppointment {
  return {
    id: a.id,
    status: a.status,
    scheduledAt: a.scheduled_at,
    endsAt: a.ends_at,
    durationMin: a.duration_min,
    reason: a.reason,
    doctorId: a.doctor_id,
    doctorName: a.doctor?.name ?? null,
    petId: a.pet_id,
    petName: a.pet?.name ?? "",
    species: a.pet?.species ?? "",
    ownerId: a.owner_id,
    ownerName: a.owner ? `${a.owner.first_name} ${a.owner.last_name}` : "",
    phone: a.owner?.phone ?? "",
  };
}

/** Address of the calendar, for links from other pages. */
export function calendarHref(opts: {
  date?: string;
  view?: "day" | "week";
  doctor?: string;
  /** Opens the booking form for this pet. */
  bookPet?: string;
  reason?: string;
  /** Opens this appointment. */
  open?: string;
}): string {
  const q = new URLSearchParams();
  if (opts.date) q.set("date", opts.date);
  if (opts.view && opts.view !== "day") q.set("view", opts.view);
  if (opts.doctor) q.set("doctor", opts.doctor);
  if (opts.bookPet) q.set("book", opts.bookPet);
  if (opts.reason) q.set("reason", opts.reason);
  if (opts.open) q.set("open", opts.open);
  const s = q.toString();
  return `/reception/calendar${s ? `?${s}` : ""}`;
}
