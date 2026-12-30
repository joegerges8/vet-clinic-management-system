import { io } from "next/cache";
import { CalendarPlusIcon, PencilIcon, PlusIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { PetFace } from "@/components/pet-face";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ACTIVE_APPOINTMENT, APPOINTMENT_STATUS_CLASS, APPOINTMENT_STATUS_LABEL, beirutParts, calendarHref, formatLongDay } from "@/lib/appointments";
import { getStaff } from "@/lib/auth";
import { startOfDayInBeirut } from "@/lib/board";
import { formatDate, formatMoney, formatPhone, formatTime } from "@/lib/format";
import { stayDay } from "@/lib/hospital";
import { isUuid } from "@/lib/owner";
import { petAge, todayInBeirut } from "@/lib/pet";
import { createClient } from "@/lib/supabase/server";
import { fitsSpecies, type CatalogOption } from "@/lib/vet";
import { OPEN_STATUSES, VISIT_STATUS_CLASS, VISIT_STATUS_LABEL, visitReason } from "@/lib/visit";

import { OldVaccineDialog } from "../../vet/old-vaccine-dialog";
import { VisitRecord } from "../../vet/visits/[id]/patient-panel";

import { CancelVisitDialog } from "../cancel-visit-dialog";
import { OpenBillButton } from "../open-bill-button";
import { OpenVisitDialog } from "../open-visit-dialog";
import { VisitHistoryRows } from "../visit-history-rows";
import { VisitSummaryRow } from "../visit-summary-row";

export const metadata: Metadata = { title: "Customer" };

/** Visits (and hospital stays) shown in the history before the older ones are folded away. */
const RECENT_VISITS = 3;

/** Customer profile: details, pets and visit history. */
export default async function OwnerPage({ params }: PageProps<"/customers/[id]">) {
  const { id } = await params;
  if (!isUuid(id)) notFound();

  const supabase = await createClient();
  await io(); // the date is read below: keep it out of the prerender
  const [{ data: owner }, { data: pets }, { data: visits }, staff, { data: vaccineRows }, { data: appointments }] = await Promise.all([
    supabase.from("owner_overview").select("*").eq("id", id).maybeSingle(),
    supabase
      .from("pets")
      .select("id, name, species, breed, sex, neutered, birth_date, allergies, chronic_conditions, deceased_at")
      .eq("owner_id", id)
      .order("deceased_at", { ascending: false, nullsFirst: true }) // living pets first
      .order("name"),
    supabase
      .from("visits")
      .select(
        "id, pet_id, status, counter_sale, reason, cancel_reason, arrived_at, hospitalized_at, ready_at, pet:pets(name), doctor:doctors(name), consultation:consultations(weight_kg, temperature_c, diagnosis, treatment_done, notes, follow_up_days), vaccinations(vaccine_name, next_due_date), prescriptions(medication, dose, frequency, duration, route, instructions), hospital_notes(day, note), invoice_items(description, qty, line_total), payments(amount)",
      )
      .eq("owner_id", id)
      .order("arrived_at", { ascending: false })
      .limit(100),
    getStaff(),
    supabase.from("catalog_items").select("id, name, price, unit, vaccine_valid_days, species").eq("type", "vaccine").eq("active", true).order("name"),
    // Upcoming appointments, from the start of today.
    supabase
      .from("appointments")
      .select("id, scheduled_at, reason, status, pet:pets(name), doctor:doctors(name)")
      .eq("owner_id", id)
      .in("status", ACTIVE_APPOINTMENT)
      .gte("scheduled_at", startOfDayInBeirut(todayInBeirut()))
      .order("scheduled_at")
      .limit(20),
  ]);
  if (!owner) notFound();

  // Vets (and admins) record old vaccines from paper records and open the visit form.
  const isVet = staff?.role === "vet" || staff?.role === "admin";
  // Reception (and admins) open a visit's checkout from the history: pay an old balance, reprint.
  const isReception = staff?.role === "reception" || staff?.role === "admin";
  const vaccines: CatalogOption[] = (vaccineRows ?? []).map((v) => ({
    id: v.id,
    name: v.name,
    type: "vaccine",
    price: v.price,
    unit: v.unit,
    validDays: v.vaccine_valid_days,
    species: v.species,
  }));
  // A pet with an open visit shows its status instead of the "Open visit" button.
  const openVisitOf = new Map(
    (visits ?? [])
      .filter((v) => OPEN_STATUSES.includes(v.status) && !v.counter_sale)
      .map((v) => [v.pet_id, { id: v.id, status: v.status }]),
  );
  // Pets with a bill opened at the counter, without a visit, that is not closed yet.
  const petsWithOpenBill = new Set((visits ?? []).filter((v) => v.counter_sale && OPEN_STATUSES.includes(v.status)).map((v) => v.pet_id));
  const today = todayInBeirut();

  // Total and balance per visit, worked out the same way as the visit_balance view
  // (sum of invoice lines minus sum of payments), but loaded with the visits in one request.
  const balanceOf = new Map(
    (visits ?? []).map((v) => {
      const total = v.invoice_items.reduce((sum, i) => sum + (i.line_total ?? 0), 0);
      const paid = v.payments.reduce((sum, p) => sum + p.amount, 0);
      return [v.id, { total, balance: total - paid }];
    }),
  );

  // Hospital stays, newest first. A stay is part of its visit, so it is in the visit history too.
  const stays = (visits ?? [])
    .flatMap((v) => (v.hospitalized_at ? [{ visit: v, admittedAt: v.hospitalized_at }] : []))
    .sort((a, b) => Date.parse(b.admittedAt) - Date.parse(a.admittedAt));
  const now = new Date();

  /** What both history tables show of a visit: its money, and the summary that opens on click. */
  const visitView = (v: NonNullable<typeof visits>[number]) => {
    const money = balanceOf.get(v.id);
    const owes = (money?.balance ?? 0) > 0 && v.status !== "cancelled";
    const canCheckout = isReception && v.status !== "waiting" && v.status !== "in_consultation" && ((money?.total ?? 0) > 0 || v.status === "hospitalized");
    const summary = (
      <div className="space-y-4 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${VISIT_STATUS_CLASS[v.status]}`}>
            {VISIT_STATUS_LABEL[v.status]}
          </span>
          {v.status === "cancelled" && v.cancel_reason && (
            <span className="text-muted-foreground">{v.cancel_reason}</span>
          )}
        </div>
        <div>
          <span className="text-xs text-muted-foreground">Reason</span>
          <p className="whitespace-pre-line">{visitReason(v.reason)}</p>
        </div>
        {!v.counter_sale && <VisitRecord visit={v} />}
        {v.invoice_items.length > 0 && (
          <div className="border-t pt-3">
            <span className="text-xs text-muted-foreground">Bill</span>
            <ul className="mt-1 space-y-0.5">
              {v.invoice_items.map((item, i) => (
                <li key={i} className="flex gap-2">
                  <span className="min-w-0 flex-1">
                    {item.description}
                    {item.qty !== 1 && <span className="text-muted-foreground"> × {item.qty}</span>}
                  </span>
                  <span className="tabular-nums">{formatMoney(item.line_total)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-0.5 border-t pt-3">
          <dt className="text-muted-foreground">Total</dt>
          <dd className="text-right tabular-nums">{formatMoney(money?.total)}</dd>
          <dt className="text-muted-foreground">Paid</dt>
          <dd className="text-right tabular-nums">{formatMoney((money?.total ?? 0) - (money?.balance ?? 0))}</dd>
          <dt className="font-medium">Balance</dt>
          <dd className={`text-right font-medium tabular-nums ${owes ? "text-destructive" : ""}`}>
            {formatMoney(money?.balance)}
          </dd>
        </dl>
        {canCheckout && (
          <Link href={`/reception/visits/${v.id}/checkout`} className={buttonVariants({ variant: "outline", size: "sm" })}>
            Open the checkout
          </Link>
        )}
      </div>
    );
    return { money, owes, canCheckout, summary };
  };

  const unpaidAfterRecent = (list: NonNullable<typeof visits>) =>
    list
      .slice(RECENT_VISITS)
      .filter((v) => v.status !== "cancelled")
      .reduce((sum, v) => sum + Math.max(balanceOf.get(v.id)?.balance ?? 0, 0), 0);

  const details: [string, string | null][] = [
    ["Phone", formatPhone(owner.phone)],
    ["Second phone", formatPhone(owner.phone_alt) || null],
    ["Email", owner.email],
    ["Address", owner.address],
    ["Customer since", formatDate(owner.created_at)],
    ["Last visit", owner.last_visit_at ? formatDate(owner.last_visit_at) : "No visits yet"],
  ];

  return (
    <div className="max-w-5xl space-y-6">
      <div className="flex items-center gap-3">
        <h1 className="text-2xl font-semibold">{owner.full_name}</h1>
        {owner.is_returning ? <Badge variant="secondary">Returning</Badge> : <Badge variant="outline">New</Badge>}
        <Link href={`/customers/${id}/edit`} className={buttonVariants({ variant: "outline", className: "ml-auto" })}>
          <PencilIcon /> Edit details
        </Link>
      </div>

      <section className="rounded-xl border bg-white p-6">
        <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
          {details.map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="text-sm">{value || "—"}</dd>
            </div>
          ))}
        </dl>
        {owner.notes && (
          <p className="mt-4 border-t pt-4 text-sm whitespace-pre-line">
            <span className="block text-xs text-muted-foreground">Notes</span>
            {owner.notes}
          </p>
        )}
      </section>

      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Pets</h2>
          <Link href={`/customers/${id}/pets/new`} className={buttonVariants({ variant: "outline", size: "sm" })}>
            <PlusIcon /> Add pet
          </Link>
        </div>
        {pets && pets.length > 0 ? (
          <ul className="divide-y rounded-xl border bg-white">
            {pets.map((pet) => (
              <li key={pet.id} className={`flex items-center gap-3 px-4 py-3 ${pet.deceased_at ? "opacity-60" : ""}`}>
                <PetFace species={pet.species} className="size-9" />
                <div className="min-w-0 flex-1">
                  <span className="font-medium">{pet.name}</span>{" "}
                  <span className="text-sm text-muted-foreground">
                    {[
                      pet.species === "cat" ? "Cat" : "Dog",
                      pet.breed,
                      pet.sex !== "unknown" ? pet.sex : null,
                      pet.neutered ? "neutered" : null,
                      pet.birth_date && !pet.deceased_at ? petAge(pet.birth_date, today) : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                  {pet.chronic_conditions && (
                    <p className="truncate text-xs text-muted-foreground">Chronic: {pet.chronic_conditions}</p>
                  )}
                </div>
                {pet.allergies && <Badge variant="destructive">Allergies: {pet.allergies}</Badge>}
                {pet.deceased_at && <Badge variant="outline">Died {formatDate(pet.deceased_at)}</Badge>}
                {/* During a visit, items go on the visit's bill; a bill opened before it can still be finished. */}
                {isReception && (petsWithOpenBill.has(pet.id) || (!pet.deceased_at && !openVisitOf.has(pet.id))) && (
                  <OpenBillButton petId={pet.id} hasOpenBill={petsWithOpenBill.has(pet.id)} />
                )}
                {!pet.deceased_at &&
                  (openVisitOf.has(pet.id) ? (
                    <span className="flex items-center gap-1">
                      {isVet || openVisitOf.get(pet.id)!.status === "hospitalized" ? (
                        <Link
                          href={isVet ? `/vet/visits/${openVisitOf.get(pet.id)!.id}` : `/reception/visits/${openVisitOf.get(pet.id)!.id}/checkout`}
                          className={`rounded-full px-2 py-0.5 text-xs font-medium hover:underline ${VISIT_STATUS_CLASS[openVisitOf.get(pet.id)!.status]}`}
                        >
                          {VISIT_STATUS_LABEL[openVisitOf.get(pet.id)!.status]}
                        </Link>
                      ) : (
                        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${VISIT_STATUS_CLASS[openVisitOf.get(pet.id)!.status]}`}>
                          {VISIT_STATUS_LABEL[openVisitOf.get(pet.id)!.status]}
                        </span>
                      )}
                      <CancelVisitDialog visitId={openVisitOf.get(pet.id)!.id} petName={pet.name} />
                    </span>
                  ) : (
                    <OpenVisitDialog petId={pet.id} petName={pet.name} allergies={pet.allergies} />
                  ))}
                {isReception && !pet.deceased_at && (
                  <Link href={calendarHref({ bookPet: pet.id })} className={buttonVariants({ variant: "ghost", size: "sm" })}>
                    <CalendarPlusIcon /> Book
                  </Link>
                )}
                {isVet && <OldVaccineDialog petId={pet.id} vaccines={vaccines.filter((v) => fitsSpecies(v, pet.species))} today={today} />}
                <Link
                  href={`/customers/${id}/pets/${pet.id}/edit`}
                  className={buttonVariants({ variant: "ghost", size: "sm" })}
                  aria-label={`Edit ${pet.name}`}
                >
                  <PencilIcon /> Edit
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-xl border border-dashed bg-white p-4 text-sm text-muted-foreground">
            No pets yet.{" "}
            <Link href={`/customers/${id}/pets/new`} className="font-medium text-primary underline underline-offset-2">
              Add the first pet
            </Link>
            .
          </p>
        )}
      </section>

      {appointments && appointments.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-lg font-semibold">Upcoming appointments</h2>
          <ul className="divide-y rounded-xl border bg-white">
            {appointments.map((a) => {
              const when = beirutParts(a.scheduled_at);
              const inner = (
                <>
                  <span className="w-56 font-medium">
                    {formatLongDay(when.date)}, {when.time}
                  </span>
                  <span className="font-medium">{a.pet?.name}</span>
                  <span className="min-w-0 flex-1 truncate text-muted-foreground">{a.reason}</span>
                  <span>{a.doctor?.name ? `Dr ${a.doctor.name}` : "Any doctor"}</span>
                  <span className={`rounded-full border px-2 py-0.5 text-xs font-medium ${APPOINTMENT_STATUS_CLASS[a.status]}`}>
                    {APPOINTMENT_STATUS_LABEL[a.status]}
                  </span>
                </>
              );
              return (
                <li key={a.id}>
                  {isReception ? (
                    <Link
                      href={calendarHref({ date: when.date, open: a.id })}
                      className="flex items-center gap-3 px-4 py-2 text-sm hover:bg-zinc-50"
                      title="Open in the calendar: reschedule, cancel, check in"
                    >
                      {inner}
                    </Link>
                  ) : (
                    <div className="flex items-center gap-3 px-4 py-2 text-sm">{inner}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Visit history</h2>
        {visits && visits.length > 0 ? (
          <div className="rounded-xl border bg-white">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Pet</TableHead>
                  <TableHead>Reason</TableHead>
                  <TableHead>Diagnosis</TableHead>
                  <TableHead>Vet</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead className="text-right">Balance</TableHead>
                </TableRow>
              </TableHeader>
              <VisitHistoryRows
                visibleCount={RECENT_VISITS}
                columns={8}
                hiddenUnpaid={unpaidAfterRecent(visits)}
                rows={visits.map((v) => {
                  const { money, owes, canCheckout, summary } = visitView(v);
                  return (
                    <VisitSummaryRow
                      key={v.id}
                      title={`${v.pet?.name ?? "Visit"}${v.counter_sale ? " · Counter sale" : ""} — ${formatDate(v.arrived_at)}`}
                      description={`${formatTime(v.arrived_at)}${v.doctor?.name ? ` · Dr ${v.doctor.name}` : ""}`}
                      summary={summary}
                    >
                      <TableCell className="whitespace-nowrap">
                        {formatDate(v.arrived_at)}
                        <span className="ml-1 text-xs text-muted-foreground">{formatTime(v.arrived_at)}</span>
                      </TableCell>
                      <TableCell className="font-medium">
                        {v.pet?.name}
                      </TableCell>
                      <TableCell className="max-w-48 truncate" title={visitReason(v.reason)}>
                        {visitReason(v.reason)}
                      </TableCell>
                      <TableCell className="max-w-48 truncate" title={v.consultation?.diagnosis ?? undefined}>
                        {v.consultation?.diagnosis || <span className="text-muted-foreground">—</span>}
                      </TableCell>
                      <TableCell>{v.doctor?.name ? `Dr ${v.doctor.name}` : <span className="text-muted-foreground">—</span>}</TableCell>
                      <TableCell>
                        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${VISIT_STATUS_CLASS[v.status]}`}>
                          {VISIT_STATUS_LABEL[v.status]}
                        </span>
                        {v.status === "cancelled" && v.cancel_reason && (
                          <span className="mt-0.5 block max-w-40 truncate text-xs text-muted-foreground" title={v.cancel_reason}>
                            {v.cancel_reason}
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {canCheckout ? (
                          <Link href={`/reception/visits/${v.id}/checkout`} className="text-primary hover:underline" title="Open the checkout">
                            {formatMoney(money?.total)}
                          </Link>
                        ) : (
                          formatMoney(money?.total)
                        )}
                      </TableCell>
                      <TableCell className={`text-right tabular-nums ${owes ? "font-medium text-destructive" : ""}`}>
                        {formatMoney(money?.balance)}
                      </TableCell>
                    </VisitSummaryRow>
                  );
                })}
              />
            </Table>
          </div>
        ) : (
          <p className="rounded-xl border border-dashed bg-white p-4 text-sm text-muted-foreground">No visits yet.</p>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Hospitalization history</h2>
        {stays.length > 0 ? (
          <div className="rounded-xl border bg-white">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Admitted</TableHead>
                  <TableHead>Discharged</TableHead>
                  <TableHead>Stay</TableHead>
                  <TableHead>Pet</TableHead>
                  <TableHead>Reason</TableHead>
                  <TableHead>Vet</TableHead>
                  <TableHead>Latest note</TableHead>
                  <TableHead className="text-right">Balance</TableHead>
                </TableRow>
              </TableHeader>
              <VisitHistoryRows
                visibleCount={RECENT_VISITS}
                columns={8}
                noun="stay"
                hiddenUnpaid={unpaidAfterRecent(stays.map((s) => s.visit))}
                rows={stays.map(({ visit: v, admittedAt }) => {
                  const { money, owes, summary } = visitView(v);
                  const staying = v.status === "hospitalized";
                  const dischargedAt = staying ? null : v.ready_at;
                  const days = staying ? stayDay(admittedAt, now) : dischargedAt ? stayDay(admittedAt, new Date(dischargedAt)) : null;
                  const lastNote = [...v.hospital_notes].sort((a, b) => b.day.localeCompare(a.day))[0]?.note;
                  return (
                    <VisitSummaryRow
                      key={v.id}
                      title={`${v.pet?.name ?? "Pet"} · Hospitalization — ${formatDate(admittedAt)}`}
                      description={`${dischargedAt ? `Discharged ${formatDate(dischargedAt)}` : VISIT_STATUS_LABEL[v.status]}${v.doctor?.name ? ` · Dr ${v.doctor.name}` : ""}`}
                      summary={summary}
                    >
                      <TableCell className="whitespace-nowrap">
                        {formatDate(admittedAt)}
                        <span className="ml-1 text-xs text-muted-foreground">{formatTime(admittedAt)}</span>
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        {dischargedAt ? (
                          <>
                            {formatDate(dischargedAt)}
                            <span className="ml-1 text-xs text-muted-foreground">{formatTime(dischargedAt)}</span>
                          </>
                        ) : (
                          <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${VISIT_STATUS_CLASS[v.status]}`}>
                            {staying ? "Still here" : VISIT_STATUS_LABEL[v.status]}
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        {days === null ? <span className="text-muted-foreground">—</span> : staying ? `Day ${days}` : `${days} ${days === 1 ? "day" : "days"}`}
                      </TableCell>
                      <TableCell className="font-medium">{v.pet?.name}</TableCell>
                      <TableCell className="max-w-40 truncate" title={visitReason(v.reason)}>
                        {visitReason(v.reason)}
                      </TableCell>
                      <TableCell>{v.doctor?.name ? `Dr ${v.doctor.name}` : <span className="text-muted-foreground">—</span>}</TableCell>
                      <TableCell className="max-w-48 truncate" title={lastNote}>
                        {lastNote || <span className="text-muted-foreground">—</span>}
                      </TableCell>
                      <TableCell className={`text-right tabular-nums ${owes ? "font-medium text-destructive" : ""}`}>
                        {formatMoney(money?.balance)}
                      </TableCell>
                    </VisitSummaryRow>
                  );
                })}
              />
            </Table>
          </div>
        ) : (
          <p className="rounded-xl border border-dashed bg-white p-4 text-sm text-muted-foreground">No hospital stays.</p>
        )}
      </section>

    </div>
  );
}
