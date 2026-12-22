"use client";

import { ChevronLeftIcon, ChevronRightIcon, PlusIcon, TriangleAlertIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { AppointmentDialog, BookingDialog, type BookingDefaults, type BookingPet } from "@/components/appointment-dialogs";
import { Button } from "@/components/ui/button";
import {
  addMinutes,
  APPOINTMENT_STATUS_CLASS,
  APPOINTMENT_STATUS_LABEL,
  beirutParts,
  calendarHref,
  DAY_END_HOUR,
  DAY_START_HOUR,
  formatDay,
  formatLongDay,
  SLOT_MINUTES,
  suggestTime,
  type CalendarAppointment,
} from "@/lib/appointments";
import type { Doctor } from "@/lib/board";
import { addDays } from "@/lib/vet";

/** Height of a 15-minute slot in the day view, in pixels. */
const SLOT_PX = 22;

type Column = { key: string; doctorId: string; title: string };

export function CalendarView({
  view,
  date,
  firstDay,
  today,
  doctorFilter,
  doctors,
  appointments,
  loadError,
  bookPet,
  bookReason,
  opened,
}: {
  view: "day" | "week";
  date: string;
  firstDay: string;
  today: string;
  /** "all", "none" (no doctor) or a doctor's id. */
  doctorFilter: string;
  doctors: Doctor[];
  appointments: CalendarAppointment[];
  loadError: string | null;
  bookPet: BookingPet | null;
  bookReason: string;
  opened: CalendarAppointment | null;
}) {
  const router = useRouter();
  const defaultDoctor = doctorFilter !== "all" && doctorFilter !== "none" ? doctorFilter : "";
  const [booking, setBooking] = useState<BookingDefaults | null>(
    bookPet ? { date, time: suggestTime(date, today), doctorId: defaultDoctor, pet: bookPet, reason: bookReason } : null,
  );
  const [openedId, setOpenedId] = useState<string | null>(opened?.id ?? null);
  const openedAppointment = appointments.find((a) => a.id === openedId) ?? (opened?.id === openedId ? opened : null);

  /** Leaves the address without book= / open= once their dialog is closed, so a reload does not reopen it. */
  function clearUrlDialogs() {
    if (bookPet || opened) {
      router.replace(calendarHref({ date, view, doctor: doctorFilter === "all" ? undefined : doctorFilter }), { scroll: false });
    }
  }

  const href = (patch: { date?: string; view?: "day" | "week"; doctor?: string }) =>
    calendarHref({
      date: patch.date ?? date,
      view: patch.view ?? view,
      doctor: (patch.doctor ?? doctorFilter) === "all" ? undefined : (patch.doctor ?? doctorFilter),
    });

  const step = view === "week" ? 7 : 1;
  const title =
    view === "week" ? `${formatDay(firstDay)} – ${formatDay(addDays(firstDay, 6))} ${firstDay.slice(0, 4)}` : formatLongDay(date);
  const filterChip = (on: boolean) =>
    "rounded-md px-3 py-1.5 text-sm font-medium " + (on ? "bg-teal-50 text-teal-800" : "text-zinc-600 hover:bg-zinc-100");

  const columns: Column[] =
    doctorFilter === "all"
      ? [{ key: "none", doctorId: "", title: "Any doctor" }, ...doctors.map((d) => ({ key: d.id, doctorId: d.id, title: `Dr ${d.name}` }))]
      : doctorFilter === "none"
        ? [{ key: "none", doctorId: "", title: "Any doctor" }]
        : doctors.filter((d) => d.id === doctorFilter).map((d) => ({ key: d.id, doctorId: d.id, title: `Dr ${d.name}` }));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold">Calendar</h1>
        <div className="flex items-center gap-1">
          <Link href={href({ date: addDays(date, -step) })} className={iconLink} aria-label="Previous">
            <ChevronLeftIcon className="size-4" />
          </Link>
          <Link href={href({ date: today })} className="inline-flex h-8 items-center rounded-lg border bg-white px-3 text-sm hover:bg-zinc-50">
            Today
          </Link>
          <Link href={href({ date: addDays(date, step) })} className={iconLink} aria-label="Next">
            <ChevronRightIcon className="size-4" />
          </Link>
          <input
            type="date"
            aria-label="Go to date"
            className="ml-1 h-8 rounded-lg border bg-white px-2 text-sm"
            value={date}
            onChange={(e) => e.target.value && router.push(href({ date: e.target.value }))}
          />
        </div>
        <span className="font-medium">{title}</span>
        <div className="ml-auto flex items-center gap-1 rounded-lg border bg-white p-0.5">
          <Link href={href({ view: "day" })} className={filterChip(view === "day")}>
            Day
          </Link>
          <Link href={href({ view: "week" })} className={filterChip(view === "week")}>
            Week
          </Link>
        </div>
        <Button onClick={() => setBooking({ date, time: suggestTime(date, today), doctorId: defaultDoctor })}>
          <PlusIcon /> Book
        </Button>
      </div>

      <nav className="flex flex-wrap gap-1" aria-label="Doctor">
        <Link href={href({ doctor: "all" })} className={filterChip(doctorFilter === "all")}>
          All doctors
        </Link>
        {doctors.map((d) => (
          <Link key={d.id} href={href({ doctor: d.id })} className={filterChip(doctorFilter === d.id)}>
            Dr {d.name}
          </Link>
        ))}
        <Link href={href({ doctor: "none" })} className={filterChip(doctorFilter === "none")}>
          Any doctor
        </Link>
        <span className="ml-auto flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          {(["scheduled", "confirmed", "completed", "no_show"] as const).map((s) => (
            <span key={s} className={`rounded border px-1.5 py-0.5 ${APPOINTMENT_STATUS_CLASS[s]}`}>
              {APPOINTMENT_STATUS_LABEL[s]}
            </span>
          ))}
        </span>
      </nav>

      {loadError && <p className="text-sm text-destructive">The appointments could not be loaded: {loadError}</p>}

      {view === "day" ? (
        <DayGrid
          date={date}
          today={today}
          columns={columns}
          appointments={appointments}
          onOpen={setOpenedId}
          onBook={(time, doctorId) => setBooking({ date, time, doctorId })}
        />
      ) : (
        <WeekGrid
          firstDay={firstDay}
          today={today}
          appointments={appointments}
          dayHref={(d) => href({ date: d, view: "day" })}
          onOpen={setOpenedId}
          onBook={(d) => setBooking({ date: d, time: suggestTime(d, today), doctorId: defaultDoctor })}
        />
      )}

      {booking && (
        <BookingDialog
          defaults={booking}
          doctors={doctors}
          today={today}
          onClose={() => {
            setBooking(null);
            clearUrlDialogs();
          }}
        />
      )}
      {openedAppointment && (
        <AppointmentDialog
          key={openedAppointment.id}
          appointment={openedAppointment}
          doctors={doctors}
          today={today}
          onClose={() => {
            setOpenedId(null);
            clearUrlDialogs();
          }}
        />
      )}
    </div>
  );
}

const iconLink = "inline-flex size-8 items-center justify-center rounded-lg border bg-white hover:bg-zinc-50";

/** Current time in Beirut (minutes since midnight), updated every minute; null before the page is shown. */
function useNowMinutes(): number | null {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(beirutParts(new Date()).minutes);
    tick();
    const t = setInterval(tick, 60_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

// ---------------------------------------------------------------------------
// Day view
// ---------------------------------------------------------------------------

type Placed = { a: CalendarAppointment; top: number; height: number; lane: number; lanes: number };

/** Positions appointments in a column; overlapping ones sit side by side. */
function place(list: CalendarAppointment[], startMin: number): Placed[] {
  const items = list
    .map((a) => {
      const s = beirutParts(a.scheduledAt).minutes;
      return { a, s, e: Math.max(s + 10, s + a.durationMin) };
    })
    .sort((x, y) => x.s - y.s || y.e - x.e);
  const placed: Placed[] = [];
  let cluster: (Placed & { e: number })[] = [];
  let clusterEnd = -1;
  const flush = () => {
    const lanes = Math.max(0, ...cluster.map((c) => c.lane)) + 1;
    cluster.forEach((c) => placed.push({ a: c.a, top: c.top, height: c.height, lane: c.lane, lanes }));
    cluster = [];
  };
  for (const it of items) {
    if (it.s >= clusterEnd && cluster.length) flush();
    const used = new Set(cluster.filter((c) => c.e > it.s).map((c) => c.lane));
    let lane = 0;
    while (used.has(lane)) lane++;
    cluster.push({
      a: it.a,
      e: it.e,
      lane,
      lanes: 1,
      top: ((it.s - startMin) / SLOT_MINUTES) * SLOT_PX,
      height: Math.max(SLOT_PX, ((it.e - it.s) / SLOT_MINUTES) * SLOT_PX) - 2,
    });
    clusterEnd = Math.max(clusterEnd, it.e);
  }
  if (cluster.length) flush();
  return placed;
}

function DayGrid({
  date,
  today,
  columns,
  appointments,
  onOpen,
  onBook,
}: {
  date: string;
  today: string;
  columns: Column[];
  appointments: CalendarAppointment[];
  onOpen: (id: string) => void;
  onBook: (time: string, doctorId: string) => void;
}) {
  const now = useNowMinutes();
  // Hours shown: the clinic's day, widened when an appointment is earlier or later.
  const mins = appointments.map((a) => beirutParts(a.scheduledAt).minutes);
  const ends = appointments.map((a) => beirutParts(a.scheduledAt).minutes + a.durationMin);
  const startHour = Math.min(DAY_START_HOUR, ...mins.map((m) => Math.floor(m / 60)));
  const endHour = Math.min(24, Math.max(DAY_END_HOUR, ...ends.map((m) => Math.ceil(m / 60))));
  const startMin = startHour * 60;
  const slots = ((endHour - startHour) * 60) / SLOT_MINUTES;
  const height = slots * SLOT_PX;

  const byColumn = useMemo(() => {
    const map = new Map<string, Placed[]>();
    for (const c of columns) {
      map.set(
        c.key,
        place(
          appointments.filter((a) => (a.doctorId ?? "") === c.doctorId),
          startMin,
        ),
      );
    }
    return map;
  }, [appointments, columns, startMin]);

  const isPastDay = date < today;
  const slotIsPast = (slotStart: number) => isPastDay || (date === today && now !== null && slotStart + SLOT_MINUTES <= now);

  return (
    <div className="overflow-x-auto rounded-xl border bg-white">
      <div className="flex min-w-[720px]">
        {/* Hours */}
        <div className="w-14 shrink-0 border-r">
          <div className="h-9 border-b" />
          <div className="relative" style={{ height }}>
            {Array.from({ length: endHour - startHour }, (_, i) => (
              <div key={i} className="absolute right-1.5 -translate-y-1/2 text-xs text-muted-foreground tabular-nums" style={{ top: i * 4 * SLOT_PX }}>
                {i === 0 ? "" : `${String(startHour + i).padStart(2, "0")}:00`}
              </div>
            ))}
          </div>
        </div>

        {columns.map((col) => (
          <div key={col.key} className={`min-w-40 border-r last:border-r-0 ${col.doctorId === "" ? "flex-[1.4]" : "flex-1"}`}>
            <div className="sticky top-0 flex h-9 items-center justify-center border-b bg-zinc-50 text-sm font-medium">{col.title}</div>
            <div className="relative" style={{ height }}>
              {/* Empty slots: click to book */}
              {Array.from({ length: slots }, (_, i) => {
                const slotStart = startMin + i * SLOT_MINUTES;
                const time = addMinutes("00:00", slotStart);
                const past = slotIsPast(slotStart);
                return (
                  <button
                    key={i}
                    type="button"
                    disabled={past}
                    aria-label={`Book ${time} with ${col.title}`}
                    onClick={() => onBook(time, col.doctorId)}
                    className={
                      "absolute inset-x-0 block " +
                      (i % 4 === 0 ? "border-t border-zinc-200 " : "border-t border-dashed border-zinc-100 ") +
                      (past ? "cursor-default bg-zinc-50/70" : "hover:bg-teal-50/60")
                    }
                    style={{ top: i * SLOT_PX, height: SLOT_PX }}
                  />
                );
              })}

              {(byColumn.get(col.key) ?? []).map(({ a, top, height: h, lane, lanes }) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => onOpen(a.id)}
                  title={`${beirutParts(a.scheduledAt).time} ${a.petName} · ${a.ownerName} · ${a.reason}`}
                  className={`absolute overflow-hidden rounded-md border px-1.5 py-0.5 text-left text-xs leading-tight shadow-sm hover:z-10 hover:shadow ${APPOINTMENT_STATUS_CLASS[a.status]}`}
                  style={{ top: top + 1, height: h, left: `calc(${(lane / lanes) * 100}% + 2px)`, width: `calc(${100 / lanes}% - 4px)` }}
                >
                  <span className="font-semibold tabular-nums">{beirutParts(a.scheduledAt).time}</span> <span className="font-medium">{a.petName}</span>
                  {h > SLOT_PX && <span className="block truncate opacity-80">{a.ownerName}</span>}
                  {h > SLOT_PX * 2 && <span className="block truncate opacity-80">{a.reason}</span>}
                </button>
              ))}

              {date === today && now !== null && now >= startMin && now <= endHour * 60 && (
                <div className="pointer-events-none absolute inset-x-0 z-20 border-t-2 border-red-500" style={{ top: ((now - startMin) / SLOT_MINUTES) * SLOT_PX }} />
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Week view
// ---------------------------------------------------------------------------

function WeekGrid({
  firstDay,
  today,
  appointments,
  dayHref,
  onOpen,
  onBook,
}: {
  firstDay: string;
  today: string;
  appointments: CalendarAppointment[];
  dayHref: (date: string) => string;
  onOpen: (id: string) => void;
  onBook: (date: string) => void;
}) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(firstDay, i));
  const byDay = new Map(days.map((d) => [d, [] as CalendarAppointment[]]));
  for (const a of appointments) byDay.get(beirutParts(a.scheduledAt).date)?.push(a);

  return (
    <div className="grid gap-2 overflow-x-auto sm:grid-cols-7">
      {days.map((d) => {
        const list = byDay.get(d) ?? [];
        const sunday = new Date(`${d}T12:00:00Z`).getUTCDay() === 0;
        return (
          <section key={d} className={`flex min-h-48 flex-col rounded-xl border bg-white ${d === today ? "ring-2 ring-teal-600" : ""} ${sunday ? "bg-zinc-50" : ""}`}>
            <div className="flex items-center justify-between border-b px-2 py-1.5">
              <Link href={dayHref(d)} className="text-sm font-medium hover:underline">
                {formatDay(d)}
              </Link>
              <span className="text-xs text-muted-foreground">{list.length || ""}</span>
            </div>
            <ul className="flex-1 space-y-1 p-1.5">
              {list.map((a) => (
                <li key={a.id}>
                  <button
                    type="button"
                    onClick={() => onOpen(a.id)}
                    className={`w-full rounded-md border px-1.5 py-1 text-left text-xs leading-tight hover:shadow ${APPOINTMENT_STATUS_CLASS[a.status]}`}
                  >
                    <span className="font-semibold tabular-nums">{beirutParts(a.scheduledAt).time}</span> {a.petName}
                    <span className="block truncate opacity-80">
                      {a.doctorName ? `Dr ${a.doctorName}` : "Any doctor"} · {a.reason}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            {d >= today && (
              <button type="button" onClick={() => onBook(d)} className="m-1.5 mt-0 rounded-md py-1 text-xs text-muted-foreground hover:bg-zinc-100">
                + Book
              </button>
            )}
          </section>
        );
      })}
      {appointments.some((a) => a.status === "no_show") && (
        <p className="flex items-center gap-1 text-xs text-muted-foreground sm:col-span-7">
          <TriangleAlertIcon className="size-3" /> Red: the customer did not come.
        </p>
      )}
    </div>
  );
}
