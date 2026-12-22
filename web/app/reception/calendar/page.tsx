import type { Metadata } from "next";

import { APPOINTMENT_SELECT, toCalendarAppointment, weekStart } from "@/lib/appointments";
import { loadDoctors, startOfDayInBeirut } from "@/lib/board";
import { isUuid } from "@/lib/owner";
import { todayInBeirut } from "@/lib/pet";
import { createClient } from "@/lib/supabase/server";
import { addDays } from "@/lib/vet";

import { CalendarView } from "./calendar-view";

export const metadata: Metadata = { title: "Calendar" };

/**
 * Appointments calendar: day view (one column per doctor, plus "Any doctor") and week view, filter by doctor.
 * Address options: date, view=week, doctor=<id>|none, book=<petId> (opens the booking form, e.g. from checkout),
 * reason (prefills it), open=<appointmentId>.
 */
export default async function CalendarPage({ searchParams }: PageProps<"/reception/calendar">) {
  const q = await searchParams;
  const param = (name: string) => (typeof q[name] === "string" ? (q[name] as string) : "");
  const today = todayInBeirut();
  const date = /^\d{4}-\d{2}-\d{2}$/.test(param("date")) ? param("date") : today;
  const view = param("view") === "week" ? "week" : "day";
  const doctorFilter = param("doctor") === "none" || isUuid(param("doctor")) ? param("doctor") : "all";

  const first = view === "week" ? weekStart(date) : date;
  const days = view === "week" ? 7 : 1;

  const supabase = await createClient();
  const bookPetId = isUuid(param("book")) ? param("book") : null;
  const openId = isUuid(param("open")) ? param("open") : null;

  let query = supabase
    .from("appointments")
    .select(APPOINTMENT_SELECT)
    .gte("scheduled_at", startOfDayInBeirut(first))
    .lt("scheduled_at", startOfDayInBeirut(addDays(first, days)))
    .neq("status", "cancelled")
    .order("scheduled_at");
  if (doctorFilter === "none") query = query.is("doctor_id", null);
  else if (doctorFilter !== "all") query = query.eq("doctor_id", doctorFilter);

  const [doctors, { data: rows, error }, { data: bookPet }, { data: opened }] = await Promise.all([
    loadDoctors(supabase),
    query,
    bookPetId
      ? supabase.from("pets").select("id, name, species, deceased_at, owner:owners(first_name, last_name)").eq("id", bookPetId).maybeSingle()
      : Promise.resolve({ data: null }),
    openId ? supabase.from("appointments").select(APPOINTMENT_SELECT).eq("id", openId).maybeSingle() : Promise.resolve({ data: null }),
  ]);

  return (
    <CalendarView
      key={`${view}-${first}-${doctorFilter}`}
      view={view}
      date={date}
      firstDay={first}
      today={today}
      doctorFilter={doctorFilter}
      doctors={doctors}
      appointments={(rows ?? []).map(toCalendarAppointment)}
      loadError={error?.message ?? null}
      bookPet={
        bookPet && !bookPet.deceased_at
          ? {
              id: bookPet.id,
              name: bookPet.name,
              species: bookPet.species,
              ownerName: bookPet.owner ? `${bookPet.owner.first_name} ${bookPet.owner.last_name}` : "",
            }
          : null
      }
      bookReason={param("reason")}
      opened={opened ? toCalendarAppointment(opened) : null}
    />
  );
}
