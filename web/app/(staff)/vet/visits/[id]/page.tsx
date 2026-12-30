import { io } from "next/cache";
import { ChevronLeftIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { PetFace } from "@/components/pet-face";
import { RemindersDue } from "@/components/reminders-due";
import { formatDate, formatPhone, formatTime } from "@/lib/format";
import { isUuid } from "@/lib/owner";
import { todayInBeirut } from "@/lib/pet";
import { ACTIVE_APPOINTMENT } from "@/lib/appointments";
import { loadDoctors, startOfDayInBeirut } from "@/lib/board";
import { loadHospitalNotes } from "@/lib/hospital";
import { RECALL_PREFIX, upcomingReminders } from "@/lib/reminders";
import { createClient } from "@/lib/supabase/server";
import { consultationToInput, fitsSpecies, type CatalogOption, type ReminderOption } from "@/lib/vet";
import { VISIT_STATUS_CLASS, VISIT_STATUS_LABEL } from "@/lib/visit";

import { PetCard, Timeline, VaccineStatus, type HistoryVisit } from "./patient-panel";
import { VisitForm } from "./visit-form";
import { WeightChart, type WeightPoint } from "./weight-chart";

/** What the vaccine, treatment and prescription forms need to know about a price-list item. */
const ITEM_COLUMNS =
  "id, name, type, price, unit, vaccine_valid_days, barcode, species, price_group, min_kg, max_kg, kg_per_unit, parasite_control";

export const metadata: Metadata = { title: "Visit" };

/** The vet's visit page: the patient's record on the left, today's visit on the right. */
export default async function VisitPage({ params }: PageProps<"/vet/visits/[id]">) {
  const { id } = await params;
  if (!isUuid(id)) notFound();

  const supabase = await createClient();
  await io(); // the date is read below: keep it out of the prerender
  // Everything is asked for at once, by the visit's id, so the page waits for one trip to the database.
  const visitQuery = supabase
    .from("visits")
    .select(
      "id, status, reason, arrived_at, hospitalized_at, pet_id, owner_id, doctor:doctors(id, name), pet:pets(id, name, species, breed, sex, neutered, birth_date, color, microchip_no, allergies, chronic_conditions, notes, deceased_at), owner:owners(first_name, last_name, phone)",
    )
    .eq("id", id)
    .maybeSingle();

  const [
    { data: visit },
    { data: consultation },
    { data: prescriptions },
    { data: items },
    { data: catalogRows },
    { data: history },
    { data: petVaccinations },
    doctors,
    { data: treating },
    { data: schedules },
    { data: hospitalNotes },
    { data: recalls },
    { data: deletedReminders },
  ] = await Promise.all([
      visitQuery,
      supabase
        .from("consultations")
        .select("weight_kg, temperature_c, diagnosis, treatment_done, notes, follow_up_days, reception_message, owner_advice")
        .eq("visit_id", id)
        .maybeSingle(),
      supabase
        .from("prescriptions")
        .select("id, medication, dose, frequency, duration, route, instructions")
        .eq("visit_id", id)
        .order("created_at"),
      supabase
        .from("invoice_items")
        .select("id, description, qty, unit_price, discount, line_total, created_at")
        .eq("visit_id", id)
        .order("created_at"),
      // Only the items the Vaccines and Prescriptions tabs offer (under 100). The browser loads the whole
      // price list (2000 items) for the Billing tab afterwards, so opening the visit does not wait for it.
      supabase
        .from("catalog_items")
        .select(ITEM_COLUMNS)
        .eq("active", true)
        .or("type.in.(vaccine,medication),parasite_control.is.true")
        .order("name")
        .order("id"),
      supabase
        .from("visits")
        .select(
          "id, status, counter_sale, reason, arrived_at, doctor:doctors(name), invoice_items(description, qty), consultation:consultations(weight_kg, temperature_c, diagnosis, treatment_done, notes, follow_up_days), vaccinations(vaccine_name, next_due_date), prescriptions(medication, dose, frequency, duration, route, instructions), hospital_notes(day, note), of:pets!inner(visits!inner(id))",
        )
        .eq("of.visits.id", id) // the other visits of this visit's pet
        .neq("id", id)
        .neq("status", "cancelled")
        .order("arrived_at", { ascending: false })
        .limit(50),
      supabase
        .from("vaccinations")
        .select("id, pet_id, vaccine_name, catalog_item_id, date_given, next_due_date, next_catalog_item_id, next_vaccine_name, visit_id, batch_no, item:catalog_items!vaccinations_catalog_item_id_fkey(type, parasite_control), next:catalog_items!vaccinations_next_catalog_item_id_fkey(type, parasite_control), of:pets!inner(visits!inner(id))")
        .eq("of.visits.id", id) // all vaccines of this visit's pet
        .order("date_given", { ascending: false })
        .order("created_at", { ascending: false }),
      loadDoctors(supabase),
      // Which doctors are with a patient now (for the Start buttons: one patient at a time).
      supabase.from("visits").select("doctor_id, pet:pets(name)").eq("status", "in_consultation"),
      // "Remind after" choices per item (PCH: 1 month, PCHR; deworming: 15 days, 1 or 3 months...).
      supabase
        .from("vaccine_schedules")
        .select(
          `id, catalog_item_id, months, days, next_catalog_item_id, next:catalog_items!vaccine_schedules_next_catalog_item_id_fkey(name), item:catalog_items!vaccine_schedules_catalog_item_id_fkey(active, ${ITEM_COLUMNS})`,
        )
        .order("sort"),
      loadHospitalNotes(supabase, id),
      // Coming vaccine recalls imported from the old system, and the reminders staff deleted, for this pet.
      supabase
        .from("appointments")
        .select("scheduled_at, reason, of:pets!inner(visits!inner(id))")
        .eq("of.visits.id", id)
        .in("status", ACTIVE_APPOINTMENT)
        .is("doctor_id", null)
        .like("reason", `${RECALL_PREFIX}%`)
        .gte("scheduled_at", startOfDayInBeirut(todayInBeirut())),
      supabase.from("dismissed_reminders").select("due_date, treatment, of:pets!inner(visits!inner(id))").eq("of.visits.id", id),
    ]);
  if (!visit || !visit.pet || !visit.owner) notFound();

  const busy: Record<string, string> = {};
  for (const t of treating ?? []) if (t.doctor_id) busy[t.doctor_id] = t.pet?.name ?? "a patient";

  const today = todayInBeirut();
  const optionsByItem = new Map<string, ReminderOption[]>();
  for (const s of schedules ?? []) {
    const list = optionsByItem.get(s.catalog_item_id) ?? [];
    list.push({ id: s.id, months: s.months, days: s.days, nextItemId: s.next_catalog_item_id, nextName: s.next?.name ?? null });
    optionsByItem.set(s.catalog_item_id, list);
  }
  // Any item with reminder choices is offered too, whatever its type.
  const rows = new Map((catalogRows ?? []).map((c) => [c.id, c]));
  for (const { item } of schedules ?? []) if (item?.active && !rows.has(item.id)) rows.set(item.id, item);
  const medical: CatalogOption[] = [...rows.values()].map((c) => ({
    id: c.id,
    name: c.name,
    type: c.type,
    price: c.price,
    unit: c.unit,
    validDays: c.vaccine_valid_days,
    reminderOptions: optionsByItem.get(c.id),
    parasiteControl: c.parasite_control,
    barcode: c.barcode,
    species: c.species,
    priceGroup: c.price_group,
    minKg: c.min_kg,
    maxKg: c.max_kg,
    kgPerUnit: c.kg_per_unit,
  }));

  const pastVisits: HistoryVisit[] = (history ?? []).map((v) => ({
    id: v.id,
    status: v.status,
    reason: v.reason,
    arrived_at: v.arrived_at,
    vetName: v.doctor?.name ?? null,
    consultation: v.consultation,
    vaccinations: v.vaccinations,
    prescriptions: v.prescriptions,
    hospital_notes: v.hospital_notes,
    bought: v.counter_sale ? v.invoice_items : null,
  }));

  // Weight over time: past visits (oldest first) plus today's, if already weighed.
  const weights: WeightPoint[] = pastVisits
    .filter((v) => v.consultation?.weight_kg)
    .map((v) => ({ date: dateInBeirut(v.arrived_at), kg: v.consultation!.weight_kg! }))
    .reverse();
  if (consultation?.weight_kg) weights.push({ date: dateInBeirut(visit.arrived_at), kg: consultation.weight_kg });

  const pet = visit.pet;
  // Services priced by weight use the latest weight: today's, else the last one recorded.
  const lastWeight = weights.at(-1);
  const patient = { species: pet.species, weightKg: lastWeight?.kg ?? null, weighedOn: lastWeight?.date ?? null };
  // Vaccine pickers offer only what fits the patient: dog vaccines for dogs, cat vaccines for cats.
  const forPet = medical.filter((c) => fitsSpecies(c, pet.species));
  const ownerName = `${visit.owner.first_name} ${visit.owner.last_name}`;

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <Link href={visit.status === "hospitalized" ? "/hospitalization" : "/vet"} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ChevronLeftIcon className="size-4" /> {visit.status === "hospitalized" ? "Hospitalization" : "Today's patients"}
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <PetFace species={pet.species} />
          <h1 className="text-2xl font-bold tracking-tight">{pet.name}</h1>
          <span className="text-muted-foreground">
            <Link href={`/customers/${visit.owner_id}`} className="hover:underline">
              {ownerName}
            </Link>
          </span>
          <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${VISIT_STATUS_CLASS[visit.status]}`}>
            {VISIT_STATUS_LABEL[visit.status]}
          </span>
          <span className="text-sm text-muted-foreground">
            Arrived {formatDate(visit.arrived_at)} {formatTime(visit.arrived_at)}
            {visit.hospitalized_at && ` · hospitalized since ${formatDate(visit.hospitalized_at)}`}
          </span>
        </div>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="space-y-4">
          <PetCard pet={pet} owner={{ name: ownerName, phone: formatPhone(visit.owner.phone) }} today={today} />
          <VaccineStatus
            petId={pet.id}
            vaccinations={petVaccinations ?? []}
            vaccines={forPet.filter((c) => c.type === "vaccine")}
            today={today}
            canAdd
          />
          {!pet.deceased_at && (
            <RemindersDue
              petId={pet.id}
              reminders={upcomingReminders(
                petVaccinations ?? [],
                (recalls ?? []).map((r) => ({ date: dateInBeirut(r.scheduled_at), reason: r.reason })),
                deletedReminders ?? [],
                today,
              )}
              today={today}
            />
          )}
          <WeightChart points={weights} />
          <Timeline visits={pastVisits} />
        </div>

        <div>
          <VisitForm
            visitId={visit.id}
            status={visit.status}
            reason={visit.reason}
            petName={pet.name}
            allergies={pet.allergies}
            today={today}
            consultation={consultationToInput(consultation)}
            vaccinations={(petVaccinations ?? []).filter((v) => v.visit_id === id)}
            prescriptions={prescriptions ?? []}
            items={items ?? []}
            medications={forPet.filter((c) => c.type === "medication")}
            patient={patient}
            vaccines={forPet.filter((c) => !c.parasiteControl && (c.type === "vaccine" || c.reminderOptions?.length))}
            treatments={forPet.filter((c) => c.parasiteControl)}
            doctors={doctors}
            busy={busy}
            doctor={visit.doctor}
            hospitalized={!!visit.hospitalized_at}
            hospitalNotes={hospitalNotes ?? []}
          />
        </div>
      </div>
    </div>
  );
}

/** The calendar day (Beirut) of a timestamp, as "YYYY-MM-DD". */
function dateInBeirut(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Beirut" }).format(new Date(iso));
}
