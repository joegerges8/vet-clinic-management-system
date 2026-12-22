"use client";

import { CalendarClockIcon, Loader2Icon, LogInIcon, PawPrintIcon, SearchIcon, UserXIcon, XIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";

import {
  bookAppointment,
  checkInAppointment,
  rescheduleAppointment,
  setAppointmentOutcome,
} from "@/app/appointment-actions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  ACTIVE_APPOINTMENT,
  APPOINTMENT_REASONS,
  APPOINTMENT_STATUS_CLASS,
  APPOINTMENT_STATUS_LABEL,
  beirutParts,
  DEFAULT_DURATION,
  DURATIONS,
  formatLongDay,
  type CalendarAppointment,
} from "@/lib/appointments";
import type { Doctor } from "@/lib/board";
import { formatPhone, normalizeSearch } from "@/lib/format";
import { createClient } from "@/lib/supabase/client";
import { SELECT_CLASS } from "@/lib/utils";

export type BookingPet = { id: string; name: string; species: string; ownerName: string };

export type BookingDefaults = {
  date: string;
  time: string;
  doctorId: string;
  durationMin?: number;
  reason?: string;
  pet?: BookingPet | null;
};

const chip = (on: boolean) =>
  "h-8 rounded-lg border px-3 text-sm " + (on ? "border-primary bg-primary text-primary-foreground" : "bg-white hover:bg-zinc-50");

/** Date, time, length and doctor: used to book and to reschedule. */
function SlotFields({
  doctors,
  date,
  time,
  duration,
  doctorId,
  today,
  onChange,
}: {
  doctors: Doctor[];
  date: string;
  time: string;
  duration: number;
  doctorId: string;
  today: string;
  onChange: (patch: Partial<{ date: string; time: string; duration: number; doctorId: string }>) => void;
}) {
  const durations: number[] = DURATIONS.includes(duration as (typeof DURATIONS)[number]) ? [...DURATIONS] : [...DURATIONS, duration].sort((a, b) => a - b);
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <div className="col-span-2 space-y-1.5 sm:col-span-1">
        <Label htmlFor="appt-date">Date</Label>
        <Input id="appt-date" type="date" min={today} value={date} onChange={(e) => onChange({ date: e.target.value })} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="appt-time">Time</Label>
        <Input id="appt-time" type="time" step={300} value={time} onChange={(e) => onChange({ time: e.target.value })} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="appt-duration">Length</Label>
        <select id="appt-duration" className={SELECT_CLASS} value={duration} onChange={(e) => onChange({ duration: Number(e.target.value) })}>
          {durations.map((d) => (
            <option key={d} value={d}>
              {d} min
            </option>
          ))}
        </select>
      </div>
      <div className="col-span-2 space-y-1.5 sm:col-span-1">
        <Label htmlFor="appt-doctor">Doctor</Label>
        <select id="appt-doctor" className={SELECT_CLASS} value={doctorId} onChange={(e) => onChange({ doctorId: e.target.value })}>
          <option value="">Any doctor</option>
          {doctors.map((d) => (
            <option key={d.id} value={d.id}>
              Dr {d.name}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Booking
// ---------------------------------------------------------------------------

/** Books an appointment: the pet (searched, or already chosen), the reason, and when / with whom. */
export function BookingDialog({
  defaults,
  doctors,
  today,
  onClose,
}: {
  defaults: BookingDefaults;
  doctors: Doctor[];
  today: string;
  onClose: (bookedId?: string) => void;
}) {
  const router = useRouter();
  const [pet, setPet] = useState<BookingPet | null>(defaults.pet ?? null);
  const [slot, setSlot] = useState({
    date: defaults.date,
    time: defaults.time,
    duration: defaults.durationMin ?? DEFAULT_DURATION,
    doctorId: defaults.doctorId,
  });
  const [reason, setReason] = useState(defaults.reason ?? "");
  const [error, setError] = useState("");
  const [saving, startSaving] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!pet) {
      setError("Find the customer and choose the pet.");
      return;
    }
    startSaving(async () => {
      const result = await bookAppointment({
        petId: pet.id,
        reason,
        date: slot.date,
        time: slot.time,
        durationMin: slot.duration,
        doctorId: slot.doctorId,
      });
      if ("error" in result) {
        setError(result.error);
        return;
      }
      const doctor = doctors.find((d) => d.id === slot.doctorId);
      toast.success(`${pet.name} booked ${formatLongDay(slot.date)} at ${slot.time}${doctor ? ` with Dr ${doctor.name}` : ""}.`);
      router.refresh();
      onClose(result.id);
    });
  }

  return (
    <Dialog open onOpenChange={(next) => !next && !saving && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Book an appointment</DialogTitle>
            <DialogDescription>The customer gets a WhatsApp confirmation and a reminder the day before (from Phase 6).</DialogDescription>
          </DialogHeader>

          <div className="space-y-1.5">
            <Label>Pet</Label>
            {pet ? (
              <div className="flex items-center gap-2 rounded-lg border bg-zinc-50 px-3 py-2 text-sm">
                <PawPrintIcon className="size-4 text-muted-foreground" />
                <span className="font-medium">{pet.name}</span>
                <span className="text-muted-foreground">
                  ({pet.species}) · {pet.ownerName}
                </span>
                {!defaults.pet && (
                  <Button type="button" variant="ghost" size="xs" className="ml-auto" onClick={() => setPet(null)}>
                    Change
                  </Button>
                )}
              </div>
            ) : (
              <PetPicker
                onPick={(p) => {
                  setPet(p);
                  setError("");
                }}
              />
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="appt-reason">Reason</Label>
            <div className="flex flex-wrap gap-2">
              {APPOINTMENT_REASONS.map((r) => (
                <button key={r} type="button" className={chip(reason === r)} onClick={() => setReason(reason === r ? "" : r)}>
                  {r}
                </button>
              ))}
            </div>
            <Input id="appt-reason" placeholder="Or write it, e.g. Rabies booster" value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} />
          </div>

          <SlotFields
            doctors={doctors}
            today={today}
            date={slot.date}
            time={slot.time}
            duration={slot.duration}
            doctorId={slot.doctorId}
            onChange={(patch) => {
              setSlot((s) => ({ ...s, ...patch }));
              setError("");
            }}
          />

          {error && (
            <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-2 text-sm text-red-900">
              {error}
            </p>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onClose()} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Booking…" : "Book"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

type FoundOwner = { id: string; name: string; phone: string; pets: { id: string; name: string; species: string }[] };

/** Search a customer (name, phone or pet name) and choose one of their pets. */
function PetPicker({ onPick }: { onPick: (pet: BookingPet) => void }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<FoundOwner[] | null>(null);
  const [loading, setLoading] = useState(false);
  const latest = useRef(0);
  const q = normalizeSearch(query);

  useEffect(() => {
    const request = ++latest.current;
    if (q.length < 2) return;
    const timer = setTimeout(async () => {
      setLoading(true);
      const supabase = createClient();
      const { data: owners } = await supabase.rpc("search_owners", { q });
      const found = (owners ?? []).filter((o) => o.id).slice(0, 8);
      const { data: pets } = found.length
        ? await supabase
            .from("pets")
            .select("id, owner_id, name, species")
            .in("owner_id", found.map((o) => o.id!))
            .is("deceased_at", null)
            .order("name")
        : { data: [] };
      if (request !== latest.current) return;
      setResults(
        found.map((o) => ({
          id: o.id!,
          name: o.full_name ?? "",
          phone: o.phone ?? "",
          pets: (pets ?? []).filter((p) => p.owner_id === o.id),
        })),
      );
      setLoading(false);
    }, 250);
    return () => clearTimeout(timer);
  }, [q]);

  const shown = q.length < 2 ? null : results;

  return (
    <div className="space-y-2">
      <div className="relative">
        <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          autoFocus
          type="search"
          autoComplete="off"
          placeholder="Customer name, phone or pet name…"
          className="pl-8"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {loading && <Loader2Icon className="absolute top-1/2 right-2.5 size-4 -translate-y-1/2 animate-spin text-muted-foreground" />}
      </div>
      {shown && (
        <ul className="max-h-56 divide-y overflow-y-auto rounded-lg border text-sm">
          {shown.length === 0 && <li className="px-3 py-2 text-muted-foreground">No customer found.</li>}
          {shown.map((o) => (
            <li key={o.id} className="px-3 py-2">
              <div>
                <span className="font-medium">{o.name}</span>{" "}
                <span className="text-muted-foreground">{o.phone !== "0" ? formatPhone(o.phone) : ""}</span>
              </div>
              <div className="mt-1 flex flex-wrap gap-1">
                {o.pets.length === 0 && <span className="text-xs text-muted-foreground">No pets</span>}
                {o.pets.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className="inline-flex h-7 items-center gap-1 rounded-md border bg-white px-2 text-sm hover:border-primary hover:bg-teal-50"
                    onClick={() => onPick({ id: p.id, name: p.name, species: p.species, ownerName: o.name })}
                  >
                    <PawPrintIcon className="size-3.5" /> {p.name}
                  </button>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// One appointment: details, check in, reschedule, no-show, cancel
// ---------------------------------------------------------------------------

export function AppointmentDialog({
  appointment: a,
  doctors,
  today,
  onClose,
}: {
  appointment: CalendarAppointment;
  doctors: Doctor[];
  today: string;
  onClose: () => void;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<"view" | "reschedule" | "cancel">("view");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const start = beirutParts(a.scheduledAt);
  const end = beirutParts(a.endsAt);
  const [slot, setSlot] = useState({ date: start.date, time: start.time, duration: a.durationMin, doctorId: a.doctorId ?? "" });

  const active = ACTIVE_APPOINTMENT.includes(a.status);
  const canCheckIn = active && start.date === today;
  // No-show is offered once the appointment time has come (checked when the dialog opens).
  const [openedAt] = useState(() => Date.now());
  const started = new Date(a.scheduledAt).getTime() <= openedAt;

  function run(action: () => Promise<{ id: string } | { error: string }>, success: string, after?: (id: string) => void) {
    setError("");
    startTransition(async () => {
      const result = await action();
      if ("error" in result) {
        setError(result.error);
        return;
      }
      toast.success(success);
      router.refresh();
      if (after) after(result.id);
      else onClose();
    });
  }

  return (
    <Dialog open onOpenChange={(next) => !next && !pending && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <PawPrintIcon className="size-4" /> {a.petName}
            <span className={`rounded-full border px-2 py-0.5 text-xs font-medium no-underline ${APPOINTMENT_STATUS_CLASS[a.status]}`}>
              {APPOINTMENT_STATUS_LABEL[a.status]}
            </span>
          </DialogTitle>
          <DialogDescription>
            {formatLongDay(start.date)}, {start.time}–{end.time} · {a.doctorName ? `Dr ${a.doctorName}` : "Any doctor"}
          </DialogDescription>
        </DialogHeader>

        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          <dt className="text-muted-foreground">Reason</dt>
          <dd>{a.reason}</dd>
          <dt className="text-muted-foreground">Customer</dt>
          <dd>
            <Link href={`/customers/${a.ownerId}`} className="font-medium hover:underline">
              {a.ownerName}
            </Link>{" "}
            {a.phone !== "0" && <span className="text-muted-foreground">{formatPhone(a.phone)}</span>}
          </dd>
          <dt className="text-muted-foreground">Pet</dt>
          <dd>
            {a.petName} ({a.species})
          </dd>
        </dl>

        {mode === "reschedule" && (
          <div className="space-y-3 rounded-lg border bg-zinc-50/60 p-3">
            <p className="text-sm font-medium">Move to</p>
            <SlotFields
              doctors={doctors}
              today={today}
              date={slot.date}
              time={slot.time}
              duration={slot.duration}
              doctorId={slot.doctorId}
              onChange={(patch) => {
                setSlot((s) => ({ ...s, ...patch }));
                setError("");
              }}
            />
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setMode("view")} disabled={pending}>
                Back
              </Button>
              <Button
                disabled={pending}
                onClick={() =>
                  run(
                    () => rescheduleAppointment(a.id, { date: slot.date, time: slot.time, durationMin: slot.duration, doctorId: slot.doctorId }),
                    `Moved to ${formatLongDay(slot.date)} at ${slot.time}.`,
                  )
                }
              >
                {pending ? "Saving…" : "Save new time"}
              </Button>
            </div>
          </div>
        )}

        {mode === "cancel" && (
          <div className="space-y-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-950">
            <p>Cancel this appointment? The reminders for it are cancelled too.</p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setMode("view")} disabled={pending}>
                Keep it
              </Button>
              <Button variant="destructive" disabled={pending} onClick={() => run(() => setAppointmentOutcome(a.id, "cancelled"), "Appointment cancelled.")}>
                {pending ? "Cancelling…" : "Cancel appointment"}
              </Button>
            </div>
          </div>
        )}

        {error && (
          <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-2 text-sm text-red-900">
            {error}
          </p>
        )}

        {active && mode === "view" && (
          <DialogFooter className="flex-wrap gap-2 sm:justify-between">
            <div className="flex gap-2">
              <Button variant="ghost" className="text-destructive" onClick={() => setMode("cancel")} disabled={pending}>
                <XIcon /> Cancel
              </Button>
              {started && (
                <Button
                  variant="ghost"
                  disabled={pending}
                  onClick={() => run(() => setAppointmentOutcome(a.id, "no_show"), `${a.petName} marked as no-show.`)}
                >
                  <UserXIcon /> No-show
                </Button>
              )}
            </div>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setMode("reschedule")} disabled={pending}>
                <CalendarClockIcon /> Reschedule
              </Button>
              {canCheckIn && (
                <Button
                  disabled={pending}
                  onClick={() => run(() => checkInAppointment(a.id), `${a.petName} checked in: now on the waiting board.`)}
                >
                  <LogInIcon /> {pending ? "Checking in…" : "Check in"}
                </Button>
              )}
            </div>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
