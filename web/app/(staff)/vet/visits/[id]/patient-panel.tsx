import { ChevronDownIcon, SyringeIcon, TriangleAlertIcon } from "lucide-react";

import { formatDate } from "@/lib/format";
import { petAge } from "@/lib/pet";
import { VISIT_STATUS_CLASS, VISIT_STATUS_LABEL, type VisitStatus, visitReason } from "@/lib/visit";
import { addDays, type CatalogOption } from "@/lib/vet";

import { OldVaccineDialog } from "../../old-vaccine-dialog";

export type PanelPet = {
  id: string;
  name: string;
  species: string;
  breed: string | null;
  sex: string;
  neutered: boolean | null;
  birth_date: string | null;
  color: string | null;
  microchip_no: string | null;
  allergies: string | null;
  chronic_conditions: string | null;
  notes: string | null;
  deceased_at: string | null;
};

export function PetCard({ pet, owner, today }: { pet: PanelPet; owner: { name: string; phone: string }; today: string }) {
  const facts: [string, string | null][] = [
    ["Animal", pet.species === "cat" ? "Cat" : "Dog"],
    ["Breed", pet.breed],
    ["Sex", pet.sex === "unknown" ? null : pet.sex === "male" ? "Male" : "Female"],
    ["Neutered", pet.neutered === null ? null : pet.neutered ? "Yes" : "No"],
    ["Age", pet.birth_date ? `${petAge(pet.birth_date, today)} (born ${formatDate(pet.birth_date)})` : null],
    ["Colour", pet.color],
    ["Microchip", pet.microchip_no],
    ["Owner", `${owner.name} · ${owner.phone}`],
  ];

  return (
    <section className="space-y-3 rounded-xl border bg-white p-4">
      {(pet.allergies || pet.chronic_conditions) && (
        <div className="space-y-1 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900">
          {pet.allergies && (
            <p className="flex items-start gap-2 font-semibold">
              <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" /> Allergies: {pet.allergies}
            </p>
          )}
          {pet.chronic_conditions && (
            <p className="pl-6">
              <span className="font-semibold">Chronic:</span> {pet.chronic_conditions}
            </p>
          )}
        </div>
      )}
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
        {facts.map(([label, value]) => (
          <div key={label} className={label === "Owner" || label === "Age" ? "col-span-2" : ""}>
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="text-sm">{value || "—"}</dd>
          </div>
        ))}
      </dl>
      {pet.notes && (
        <p className="border-t pt-2 text-sm whitespace-pre-line">
          <span className="block text-xs text-muted-foreground">Notes</span>
          {pet.notes}
        </p>
      )}
    </section>
  );
}

export type PetVaccination = {
  id: string;
  vaccine_name: string;
  catalog_item_id: string | null;
  date_given: string;
  next_due_date: string | null;
  /** The vaccine due next, when not the same one (PCH -> PCHR). */
  next_catalog_item_id?: string | null;
  next_vaccine_name?: string | null;
  visit_id: string | null;
};

/** Latest dose of each vaccine the pet has had, with when the next one is due. */
export function VaccineStatus({
  petId,
  vaccinations,
  vaccines,
  today,
  canAdd,
}: {
  petId: string;
  vaccinations: PetVaccination[];
  vaccines: CatalogOption[];
  today: string;
  canAdd: boolean;
}) {
  // vaccinations arrive newest first, so the first of each kind is the latest dose.
  const latest = new Map<string, PetVaccination>();
  for (const v of vaccinations) {
    const key = v.catalog_item_id ?? v.vaccine_name.trim().toLowerCase();
    if (!latest.has(key)) latest.set(key, v);
  }
  const soon = addDays(today, 30);
  /** PCH asked for PCHR next: once PCHR is given, PCH is no longer due. */
  const followedUp = (v: PetVaccination) =>
    !!v.next_catalog_item_id && (latest.get(v.next_catalog_item_id)?.date_given ?? "") >= v.date_given;

  return (
    <section className="space-y-2 rounded-xl border bg-white p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-semibold">
          <SyringeIcon className="size-4 text-muted-foreground" /> Vaccines
        </h2>
        {canAdd && <OldVaccineDialog petId={petId} vaccines={vaccines} today={today} />}
      </div>
      {latest.size === 0 ? (
        <p className="text-sm text-muted-foreground">No vaccines recorded.</p>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-muted-foreground">
              <th className="py-1 font-normal">Vaccine</th>
              <th className="py-1 font-normal">Last given</th>
              <th className="py-1 font-normal">Next due</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {[...latest.values()].map((v) => {
              const done = followedUp(v);
              const overdue = !done && v.next_due_date !== null && v.next_due_date < today;
              const dueSoon = !done && !overdue && v.next_due_date !== null && v.next_due_date <= soon;
              return (
                <tr key={v.id}>
                  <td className="py-1.5 pr-2">
                    {v.vaccine_name}
                    {!v.visit_id && <span className="ml-1 text-xs text-muted-foreground">(paper)</span>}
                  </td>
                  <td className="py-1.5 pr-2 whitespace-nowrap">{formatDate(v.date_given)}</td>
                  <td
                    className={`py-1.5 whitespace-nowrap ${overdue ? "font-semibold text-red-700" : dueSoon ? "font-medium text-amber-700" : ""}`}
                  >
                    {done ? (
                      <span className="text-muted-foreground">{v.next_vaccine_name} given</span>
                    ) : (
                      <>
                        {v.next_due_date ? formatDate(v.next_due_date) : "—"}
                        {v.next_due_date && v.next_vaccine_name && (
                          <span className="ml-1 text-xs text-muted-foreground">{v.next_vaccine_name}</span>
                        )}
                      </>
                    )}
                    {overdue && <span className="ml-1 text-xs">overdue</span>}
                    {dueSoon && <span className="ml-1 text-xs">soon</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );
}

export type HistoryVisit = {
  id: string;
  status: VisitStatus;
  reason: string;
  arrived_at: string;
  vetName: string | null;
  consultation: {
    weight_kg: number | null;
    temperature_c: number | null;
    diagnosis: string | null;
    treatment_done: string | null;
    notes: string | null;
    follow_up_days: number | null;
  } | null;
  vaccinations: { vaccine_name: string; next_due_date: string | null }[];
  prescriptions: {
    medication: string;
    dose: string | null;
    frequency: string | null;
    duration: string | null;
    route: string | null;
    instructions: string | null;
  }[];
  /** Daily notes, when the patient was hospitalized. */
  hospital_notes: { day: string; note: string }[];
  /** What was bought, for a bill opened at the counter without a visit; null for a visit. */
  bought: { description: string; qty: number }[] | null;
};

/** Past visits, newest first; each one opens to show the full record. */
export function Timeline({ visits }: { visits: HistoryVisit[] }) {
  return (
    <section className="space-y-2">
      <h2 className="font-semibold">Past visits</h2>
      {visits.length === 0 ? (
        <p className="rounded-xl border border-dashed bg-white p-4 text-sm text-muted-foreground">First visit.</p>
      ) : (
        <ol className="space-y-2">
          {visits.map((v) => {
            const c = v.consultation;
            return (
              <li key={v.id}>
                <details className="group rounded-xl border bg-white">
                  <summary className="flex cursor-pointer list-none items-start gap-2 p-3 [&::-webkit-details-marker]:hidden">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-x-2">
                        <span className="text-sm font-medium">{formatDate(v.arrived_at)}</span>
                        <span className="text-xs text-muted-foreground">{v.vetName ? `Dr ${v.vetName}` : ""}</span>
                        {v.status !== "closed" && (
                          <span className={`rounded-full px-2 text-xs ${VISIT_STATUS_CLASS[v.status]}`}>
                            {VISIT_STATUS_LABEL[v.status]}
                          </span>
                        )}
                      </div>
                      <p className="truncate text-sm text-muted-foreground">{visitReason(v.reason)}</p>
                      {c?.diagnosis && <p className="truncate text-sm">{c.diagnosis}</p>}
                    </div>
                    <ChevronDownIcon className="mt-1 size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
                  </summary>
                  {v.bought ? (
                    <div className="border-t p-3 text-sm">
                      <Entry
                        label="Bought"
                        value={v.bought.map((i) => i.description + (i.qty !== 1 ? ` × ${i.qty}` : "")).join("\n") || "Nothing on the bill yet."}
                      />
                    </div>
                  ) : (
                    <VisitRecord visit={v} className="border-t p-3" />
                  )}
                </details>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

/** The medical record of one visit: vitals, diagnosis, treatment, vaccines, prescriptions, notes. */
export function VisitRecord({
  visit: v,
  className = "",
}: {
  visit: Pick<HistoryVisit, "consultation" | "vaccinations" | "prescriptions" | "hospital_notes">;
  className?: string;
}) {
  const c = v.consultation;
  return (
    <div className={`space-y-2 text-sm ${className}`}>
      {(c?.weight_kg || c?.temperature_c) && (
        <p className="text-muted-foreground">
          {[c.weight_kg && `${c.weight_kg} kg`, c.temperature_c && `${c.temperature_c} °C`].filter(Boolean).join(" · ")}
        </p>
      )}
      <Entry label="Diagnosis" value={c?.diagnosis} />
      <Entry label="Treatment" value={c?.treatment_done} />
      {v.hospital_notes.length > 0 && (
        <Entry
          label="Hospitalization"
          value={[...v.hospital_notes]
            .sort((a, b) => a.day.localeCompare(b.day))
            .map((n) => `${formatDate(n.day)}: ${n.note}`)
            .join("\n")}
        />
      )}
      {v.vaccinations.length > 0 && (
        <Entry
          label="Vaccines"
          value={v.vaccinations
            .map((x) => x.vaccine_name + (x.next_due_date ? ` (next ${formatDate(x.next_due_date)})` : ""))
            .join(", ")}
        />
      )}
      {v.prescriptions.length > 0 && (
        <div>
          <span className="text-xs text-muted-foreground">Prescriptions</span>
          <ul className="list-disc pl-5">
            {v.prescriptions.map((p, i) => (
              <li key={i}>
                <span className="font-medium">{p.medication}</span>{" "}
                {[p.dose, p.frequency, p.duration, p.route].filter(Boolean).join(", ")}
                {p.instructions && <span className="text-muted-foreground"> — {p.instructions}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
      <Entry label="Notes" value={c?.notes} />
      {c?.follow_up_days && <Entry label="Follow-up" value={`In ${c.follow_up_days} days`} />}
      {!c && v.hospital_notes.length === 0 && v.vaccinations.length === 0 && v.prescriptions.length === 0 && (
        <p className="text-muted-foreground">No medical record for this visit.</p>
      )}
    </div>
  );
}

function Entry({ label, value }: { label: string; value: string | null | undefined }) {
  if (!value) return null;
  return (
    <div>
      <span className="text-xs text-muted-foreground">{label}</span>
      <p className="whitespace-pre-line">{value}</p>
    </div>
  );
}
