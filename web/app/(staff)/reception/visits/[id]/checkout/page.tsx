import { io } from "next/cache";
import { CalendarPlusIcon, ChevronLeftIcon, MessageSquareIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { latestWeight } from "@/lib/bill";
import { buttonVariants } from "@/components/ui/button";
import { ACTIVE_APPOINTMENT, APPOINTMENT_STATUS_LABEL, beirutParts, calendarHref, formatLongDay } from "@/lib/appointments";
import { formatDate, formatTime } from "@/lib/format";
import { isUuid } from "@/lib/owner";
import { todayInBeirut } from "@/lib/pet";
import { loadHospitalNotes } from "@/lib/hospital";
import { HospitalNotes } from "@/components/hospital-notes";
import { RemindersDue } from "@/components/reminders-due";
import { loadUpcomingReminders } from "@/lib/reminders";
import { createClient } from "@/lib/supabase/server";
import type { LineReminderInfo } from "@/components/line-reminder";
import { addDays, fitsSpecies, type ReminderOption } from "@/lib/vet";
import { cents } from "@/lib/billing";
import { EDITABLE_STATUSES, VISIT_STATUS_CLASS, VISIT_STATUS_LABEL, visitReason } from "@/lib/visit";

import { CancelVisitDialog } from "../../../../customers/cancel-visit-dialog";
import { CheckoutBill } from "./checkout-bill";
import { PaymentPanel } from "./payment-panel";

export const metadata: Metadata = { title: "Checkout" };

/**
 * Checkout: what the vet did, the vet's message, and the bill, which reception can still change
 * (add from the price list, quantity, discount, remove lines) until the visit is closed;
 * then payments, printing and closing the visit.
 * A counter sale (bill without a visit) uses the same page without the medical parts.
 */
export default async function CheckoutPage({ params }: PageProps<"/reception/visits/[id]/checkout">) {
  const { id } = await params;
  if (!isUuid(id)) notFound();

  const supabase = await createClient();
  await io(); // the date is read below: keep it out of the prerender
  const [
    { data: visit },
    { data: items },
    { data: vaccinations },
    { data: prescriptions },
    { data: payments },
    { data: hospitalNotes },
  ] =
    await Promise.all([
      supabase
        .from("visits")
        .select(
          "id, status, counter_sale, reason, arrived_at, ready_at, hospitalized_at, receipt_no, owner_id, pet_id, doctor_id, doctor:doctors(name), pet:pets(name, species, deceased_at), owner:owners(first_name, last_name), consultation:consultations(diagnosis, follow_up_days, reception_message)",
        )
        .eq("id", id)
        .maybeSingle(),
      supabase
        .from("invoice_items")
        .select("id, description, qty, unit_price, discount, line_total, created_at, catalog_item_id, item:catalog_items(parasite_control, species)")
        .eq("visit_id", id)
        .order("created_at"),
      supabase.from("vaccinations").select("vaccine_name, next_due_date, invoice_item_id").eq("visit_id", id).order("created_at"),
      supabase.from("prescriptions").select("medication, dose, frequency, duration").eq("visit_id", id).order("created_at"),
      supabase.from("payments").select("id, amount, method, reference, paid_at").eq("visit_id", id).order("paid_at"),
      loadHospitalNotes(supabase, id),
    ]);
  if (!visit || !visit.pet || !visit.owner) notFound();

  const today = todayInBeirut();
  // Counter sale: deworming, tick and flea items bought for this pet can have a reminder, like in the vet's form.
  const remindable = visit.counter_sale
    ? (items ?? []).filter((i) => i.item?.parasite_control && fitsSpecies(i.item, visit.pet!.species))
    : [];
  const [weight, { data: upcoming }, { data: schedules }, petReminders] = await Promise.all([
    // For services priced by weight (shower, cut, neutering...): the latest weight the vet recorded.
    latestWeight(supabase, visit.pet_id),
    // Next appointment: already booked, or suggested from the vet's follow-up and the vaccines' next due dates.
    supabase
      .from("appointments")
      .select("id, scheduled_at, reason, status, doctor:doctors(name)")
      .eq("pet_id", visit.pet_id)
      .in("status", ACTIVE_APPOINTMENT)
      .gte("scheduled_at", new Date().toISOString())
      .order("scheduled_at")
      .limit(3),
    remindable.length > 0
      ? supabase
          .from("vaccine_schedules")
          .select("id, catalog_item_id, months, days")
          .in("catalog_item_id", remindable.map((i) => i.catalog_item_id!))
          .order("sort")
      : { data: null },
    visit.pet.deceased_at ? null : loadUpcomingReminders(supabase, visit.pet_id, today),
  ]);
  const reminderLines: Record<string, LineReminderInfo> = {};
  for (const line of remindable) {
    const options: ReminderOption[] = (schedules ?? [])
      .filter((s) => s.catalog_item_id === line.catalog_item_id)
      .map((s) => ({ id: s.id, months: s.months, days: s.days, nextItemId: null, nextName: null }));
    reminderLines[line.id] = {
      options,
      nextDue: (vaccinations ?? []).find((v) => v.invoice_item_id === line.id)?.next_due_date ?? null,
    };
  }
  const suggestions: { label: string; href: string }[] = [];
  const followUpDays = visit.consultation?.follow_up_days;
  if (followUpDays) {
    const day = addDays(today, followUpDays);
    suggestions.push({
      label: `Follow-up ${formatDate(day)}${visit.doctor?.name ? ` with Dr ${visit.doctor.name}` : ""}`,
      href: calendarHref({ date: day, bookPet: visit.pet_id, reason: "Follow-up", doctor: visit.doctor_id ?? undefined }),
    });
  }
  const nextVaccine = (vaccinations ?? [])
    .filter((v) => v.next_due_date && v.next_due_date > today)
    .sort((a, b) => (a.next_due_date! < b.next_due_date! ? -1 : 1))[0];
  if (nextVaccine?.next_due_date) {
    suggestions.push({
      label: `${nextVaccine.vaccine_name} due ${formatDate(nextVaccine.next_due_date)}`,
      href: calendarHref({ date: nextVaccine.next_due_date, bookPet: visit.pet_id, reason: `Vaccine: ${nextVaccine.vaccine_name}` }),
    });
  }
  const c = visit.consultation;
  const sale = visit.counter_sale;
  const ownerName = `${visit.owner.first_name} ${visit.owner.last_name}`;
  const editable = EDITABLE_STATUSES.includes(visit.status);
  // Same sums as the visit_balance view, from the rows already loaded.
  const total = cents((items ?? []).reduce((sum, i) => sum + (i.line_total ?? 0), 0));
  const paid = cents((payments ?? []).reduce((sum, p) => sum + p.amount, 0));

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <Link href={visit.status === "hospitalized" ? "/hospitalization" : "/reception"} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ChevronLeftIcon className="size-4" /> {visit.status === "hospitalized" ? "Hospitalization" : "Waiting board"}
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold">{sale ? "Counter sale" : visit.status === "hospitalized" ? "Hospitalization" : "Checkout"}: {visit.pet.name}</h1>
          <Link href={`/customers/${visit.owner_id}`} className="text-muted-foreground hover:underline">
            {ownerName}
          </Link>
          <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${VISIT_STATUS_CLASS[visit.status]}`}>
            {VISIT_STATUS_LABEL[visit.status]}
          </span>
          <span className="text-sm text-muted-foreground">
            {formatDate(visit.arrived_at)} {formatTime(visit.arrived_at)}
            {visit.doctor?.name && ` · Dr ${visit.doctor.name}`}
            {visit.hospitalized_at && ` · hospitalized since ${formatDate(visit.hospitalized_at)}`}
          </span>
        </div>
      </div>

      {c?.reception_message && (
        <p className="flex max-w-4xl items-start gap-2 rounded-xl border border-sky-200 bg-sky-50 p-3 text-sm text-sky-950">
          <MessageSquareIcon className="mt-0.5 size-4 shrink-0" />
          <span>
            <span className="font-medium">Message from {visit.doctor?.name ? `Dr ${visit.doctor.name}` : "the vet"}:</span>{" "}
            {c.reception_message}
          </span>
        </p>
      )}

      {/* The bill on the left; the pet's coming reminders beside it (below it on a narrow screen). */}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,56rem)_minmax(16rem,20rem)]">
        <div className="min-w-0 space-y-5">
          {!sale && (
            <section className="grid gap-x-8 gap-y-3 rounded-xl border bg-white p-4 text-sm sm:grid-cols-2">
              <Item label="Reason">{visitReason(visit.reason)}</Item>
              <Item label="Diagnosis">{c?.diagnosis || "—"}</Item>
              <Item label="Vaccines given">
                {vaccinations && vaccinations.length > 0
                  ? vaccinations
                      .map((v) => v.vaccine_name + (v.next_due_date ? ` (next ${formatDate(v.next_due_date)})` : ""))
                      .join(", ")
                  : "—"}
              </Item>
              <Item label="Prescriptions">
                {prescriptions && prescriptions.length > 0
                  ? prescriptions.map((p) => [p.medication, p.dose, p.frequency, p.duration].filter(Boolean).join(" ")).join("; ")
                  : "—"}
              </Item>
              {c?.follow_up_days && (
                <Item label="Come back">
                  In {c.follow_up_days} days, around {formatDate(addDays(today, c.follow_up_days))}
                </Item>
              )}
            </section>
          )}

          {visit.hospitalized_at && (
            <section className="space-y-2">
              <h2 className="text-lg font-semibold">Daily treatment</h2>
              <div className="rounded-xl border bg-white p-4">
                <HospitalNotes visitId={visit.id} notes={hospitalNotes ?? []} today={today} readOnly={!editable} />
              </div>
            </section>
          )}

          <section className="space-y-2">
            <h2 className="text-lg font-semibold">Bill</h2>
            <div className="rounded-xl border bg-white p-4">
              {!editable && (
                <p className="mb-3 text-sm text-muted-foreground">
                  {visit.status === "waiting" ? "The vet has not started this visit yet." : `This ${sale ? "bill" : "visit"} is ${VISIT_STATUS_LABEL[visit.status].toLowerCase()}; ${sale ? "it" : "its bill"} can no longer be changed.`}
                </p>
              )}
              <CheckoutBill
                visitId={visit.id}
                readOnly={!editable}
                items={items ?? []}
                // A counter sale offers goods for both animals (the owner of a dog may buy cat food), but grooming only for this pet's.
                patient={sale ? undefined : { species: visit.pet.species, ...weight }}
                allowCustom
                showDates={!!visit.hospitalized_at}
                quickServices={!sale}
                petSpecies={visit.pet.species}
                counterSale={sale}
                reminders={sale ? { today, lines: reminderLines } : undefined}
                emptyText={sale ? "Nothing on the bill yet. Search for an item below or scan its barcode." : "The vet did not bill anything. Add items from the price list."}
                note={
                  sale
                    ? "The pencil changes a line's quantity or discount."
                    : "Items added here, e.g. food bought at the counter, go on the same bill. The pencil changes a line's quantity or discount."
                }
              />
              {sale && editable && (payments ?? []).length === 0 && (
                <div className="mt-3 flex justify-end">
                  <CancelVisitDialog visitId={visit.id} petName={visit.pet.name} what="bill" />
                </div>
              )}
            </div>
          </section>

          {/* An empty counter sale has nothing to pay or close yet. */}
          {visit.status !== "cancelled" && !(sale && editable && (items ?? []).length === 0 && (payments ?? []).length === 0) && (
            <section className="space-y-2">
              <h2 className="text-lg font-semibold">Payment</h2>
              <div className="rounded-xl border bg-white p-4">
                <PaymentPanel
                  visitId={visit.id}
                  status={visit.status}
                  total={total}
                  paid={paid}
                  balance={cents(total - paid)}
                  payments={payments ?? []}
                  receiptNo={visit.receipt_no}
                  counterSale={sale}
                />
              </div>
            </section>
          )}

          {visit.status !== "cancelled" && !sale && (
            <section className="space-y-2">
              <h2 className="text-lg font-semibold">Next appointment</h2>
              <div className="space-y-3 rounded-xl border bg-white p-4 text-sm">
                {upcoming && upcoming.length > 0 && (
                  <ul className="space-y-1">
                    {upcoming.map((a) => (
                      <li key={a.id}>
                        <Link
                          href={calendarHref({ date: beirutParts(a.scheduled_at).date, open: a.id })}
                          className="font-medium text-primary hover:underline"
                        >
                          {formatLongDay(beirutParts(a.scheduled_at).date)}, {beirutParts(a.scheduled_at).time}
                        </Link>{" "}
                        · {a.reason} · {a.doctor?.name ? `Dr ${a.doctor.name}` : "any doctor"}{" "}
                        <span className="text-muted-foreground">({APPOINTMENT_STATUS_LABEL[a.status].toLowerCase()})</span>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="flex flex-wrap gap-2">
                  {suggestions.map((s) => (
                    <Link key={s.href} href={s.href} className={buttonVariants()}>
                      <CalendarPlusIcon /> Book: {s.label}
                    </Link>
                  ))}
                  <Link href={calendarHref({ bookPet: visit.pet_id })} className={buttonVariants({ variant: "outline" })}>
                    <CalendarPlusIcon /> {suggestions.length ? "Another date" : "Book an appointment"}
                  </Link>
                </div>
              </div>
            </section>
          )}
        </div>

        {petReminders && (
          // Level with the bill's card, which has its heading above it.
          <aside className={sale ? "lg:pt-9" : ""}>
            <RemindersDue petId={visit.pet_id} reminders={petReminders} today={today} title="Upcoming reminders" />
          </aside>
        )}
      </div>
    </div>
  );
}

function Item({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div>{children}</div>
    </div>
  );
}
