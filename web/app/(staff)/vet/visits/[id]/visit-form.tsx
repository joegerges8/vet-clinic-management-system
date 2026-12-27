"use client";

import { BedDoubleIcon, CheckIcon, CircleAlertIcon, LoaderIcon, TriangleAlertIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { BillEditor, type VisitInvoiceItem } from "@/components/bill-editor";
import { HospitalNotes, type HospitalNote } from "@/components/hospital-notes";
import type { PricingPatient } from "@/lib/weight-pricing";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import type { Doctor } from "@/lib/board";
import { formatDate, formatMoney } from "@/lib/format";
import { useCatalog } from "@/lib/use-catalog";
import { addDays, type CatalogOption, type ConsultationInput } from "@/lib/vet";
import { EDITABLE_STATUSES, UNDER_CARE_STATUSES, type VisitStatus } from "@/lib/visit";

import { CancelVisitDialog } from "../../../customers/cancel-visit-dialog";
import { finishVisit, hospitalizeVisit } from "../../actions";
import { StartButtons } from "../../start-buttons";
import { SwitchDoctor } from "./switch-doctor";
import { PrescriptionsTab, VaccinesTab, type VisitPrescription, type VisitVaccination } from "./record-tabs";
import { useConsultationAutosave, type SaveState } from "./use-autosave";

export function VisitForm({
  visitId,
  status,
  reason,
  petName,
  allergies,
  today,
  consultation,
  vaccinations,
  prescriptions,
  items,
  medications,
  patient,
  vaccines,
  treatments,
  doctors,
  busy,
  doctor,
  hospitalized,
  hospitalNotes,
}: {
  visitId: string;
  status: VisitStatus;
  reason: string;
  petName: string;
  allergies: string | null;
  today: string;
  consultation: ConsultationInput;
  vaccinations: VisitVaccination[];
  prescriptions: VisitPrescription[];
  items: VisitInvoiceItem[];
  medications: CatalogOption[];
  /** Species and latest recorded weight, for services priced by weight. */
  patient: PricingPatient;
  /** Vaccine-tab choices, already narrowed to the patient's species. */
  vaccines: CatalogOption[];
  /** The price list's "Deworming, ticks & fleas" tab, also narrowed to the species. */
  treatments: CatalogOption[];
  doctors: Doctor[];
  /** Doctor id → the pet they are with now. */
  busy: Record<string, string>;
  /** The doctor treating this patient (none while waiting). */
  doctor: Doctor | null;
  /** The patient is, or was, hospitalized during this visit. */
  hospitalized: boolean;
  hospitalNotes: HospitalNote[];
}) {
  // Editable during the consultation and after Finish, until reception closes the visit.
  const editable = EDITABLE_STATUSES.includes(status);
  const { values, set, state, fieldErrors, flush } = useConsultationAutosave(visitId, consultation, editable);
  // Loaded here, not in the Billing tab, so it is ready by the time the vet opens that tab.
  const { catalog, catalogState } = useCatalog(editable);
  // Weight-priced services follow the weight as it is typed in the exam; until then, the last one recorded.
  const typedKg = Number(values.weight_kg.trim().replace(",", "."));
  const pricingPatient: PricingPatient =
    values.weight_kg.trim() && typedKg > 0 && typedKg <= 150 ? { ...patient, weightKg: typedKg, weighedOn: today } : patient;
  const total = items.reduce((sum, i) => sum + (i.line_total ?? 0), 0);

  const text = (field: keyof ConsultationInput) => ({
    id: field,
    value: values[field],
    readOnly: !editable,
    "aria-invalid": !!fieldErrors[field],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => set(field, e.target.value),
  });

  return (
    <div className="space-y-3">
      <StatusBar
        visitId={visitId}
        status={status}
        petName={petName}
        saveState={state}
        flush={flush}
        warnings={[
          !values.diagnosis.trim() && "No diagnosis written.",
          items.length === 0 && "Nothing on the bill: reception will have nothing to charge.",
        ].filter((w): w is string => !!w)}
        total={total}
        doctors={doctors}
        busy={busy}
        doctor={doctor}
      />

      <Tabs key={hospitalized ? "stay" : "visit"} defaultValue={hospitalized ? "stay" : "exam"} className="gap-3">
        <TabsList className="h-auto w-full flex-wrap justify-start sm:w-fit">
          {hospitalized && <TabsTrigger value="stay">Daily treatment{hospitalNotes.length > 0 && ` (${hospitalNotes.length})`}</TabsTrigger>}
          <TabsTrigger value="exam">Exam</TabsTrigger>
          <TabsTrigger value="vaccines">Vaccines{vaccinations.length > 0 && ` (${vaccinations.length})`}</TabsTrigger>
          <TabsTrigger value="prescriptions">Prescriptions{prescriptions.length > 0 && ` (${prescriptions.length})`}</TabsTrigger>
          <TabsTrigger value="billing">Billing{items.length > 0 && ` (${formatMoney(total)})`}</TabsTrigger>
        </TabsList>

        <div className="rounded-xl border bg-white p-4">
          {hospitalized && (
            <TabsContent value="stay">
              <HospitalNotes visitId={visitId} notes={hospitalNotes} today={today} readOnly={!editable} />
            </TabsContent>
          )}

          <TabsContent value="exam" className="space-y-4">
            <div>
              <span className="text-xs text-muted-foreground">Reason for the visit (from reception)</span>
              <p className="text-sm">{reason}</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Weight (kg)" error={fieldErrors.weight_kg} htmlFor="weight_kg">
                <Input inputMode="decimal" placeholder="e.g. 12.4" autoComplete="off" {...text("weight_kg")} />
              </Field>
              <Field label="Temperature (°C)" error={fieldErrors.temperature_c} htmlFor="temperature_c">
                <Input inputMode="decimal" placeholder="e.g. 38.5" autoComplete="off" {...text("temperature_c")} />
              </Field>
            </div>
            <Field label="Diagnosis" error={fieldErrors.diagnosis} htmlFor="diagnosis">
              <Textarea rows={3} {...text("diagnosis")} />
            </Field>
            <Field label="Treatment done" error={fieldErrors.treatment_done} htmlFor="treatment_done">
              <Textarea rows={3} placeholder="Injections, cleaning, procedures done today…" {...text("treatment_done")} />
            </Field>
            <Field label="Come back in (days, optional)" error={fieldErrors.follow_up_days} htmlFor="follow_up_days">
              <div className="flex flex-wrap items-center gap-2">
                <Input inputMode="numeric" className="w-24" autoComplete="off" {...text("follow_up_days")} />
                {editable &&
                  [3, 7, 10, 14, 30].map((d) => (
                    <button
                      key={d}
                      type="button"
                      aria-pressed={values.follow_up_days === String(d)}
                      onClick={() => set("follow_up_days", values.follow_up_days === String(d) ? "" : String(d))}
                      className={
                        "h-8 rounded-lg border px-3 text-sm " +
                        (values.follow_up_days === String(d)
                          ? "border-primary bg-primary text-primary-foreground"
                          : "hover:bg-zinc-50")
                      }
                    >
                      {d} days
                    </button>
                  ))}
              </div>
              {/^\d+$/.test(values.follow_up_days) && Number(values.follow_up_days) <= 365 && (
                <p className="text-sm text-muted-foreground">
                  Around {formatDate(addDays(today, Number(values.follow_up_days)))}. Reception will suggest this date when
                  booking.
                </p>
              )}
            </Field>
            <Field label="Message for reception (optional)" error={fieldErrors.reception_message} htmlFor="reception_message">
              <Textarea rows={3} placeholder="e.g. book the recheck with me; no charge for the follow-up" {...text("reception_message")} />
            </Field>
            <Field label="Advice for the owner (optional, printed on the visit summary)" error={fieldErrors.owner_advice} htmlFor="owner_advice">
              <Textarea
                rows={4}
                placeholder="e.g. soft food for 3 days; keep the wound dry; come back if he stops eating"
                {...text("owner_advice")}
              />
            </Field>
            <Field label="Notes" error={fieldErrors.notes} htmlFor="notes">
              <Textarea rows={3} {...text("notes")} />
            </Field>
          </TabsContent>

          <TabsContent value="vaccines">
            <VaccinesTab
              visitId={visitId}
              readOnly={!editable}
              vaccinations={vaccinations}
              vaccines={vaccines}
              treatments={treatments}
              today={today}
              weightKg={pricingPatient.weightKg}
            />
          </TabsContent>

          <TabsContent value="prescriptions">
            <PrescriptionsTab
              visitId={visitId}
              readOnly={!editable}
              prescriptions={prescriptions}
              medications={medications}
              allergies={allergies}
            />
          </TabsContent>

          <TabsContent value="billing">
            <BillEditor
              visitId={visitId}
              readOnly={!editable}
              items={items}
              catalog={catalog}
              catalogState={catalogState}
              patient={pricingPatient}
              showDates={hospitalized}
              emptyText="Nothing billed yet. Vaccines and prescriptions from the price list are added here when you record them."
              note="Reception can also add or remove items before the customer pays."
            />
          </TabsContent>
        </div>
      </Tabs>
    </div>
  );
}

function Field({
  label,
  htmlFor,
  error,
  children,
}: {
  label: string;
  htmlFor: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

/** Status of the visit, autosave indicator and the actions: Start, Hospitalize, Finish (Discharge after a stay), and Cancel. */
function StatusBar({
  visitId,
  status,
  petName,
  saveState,
  flush,
  warnings,
  total,
  doctors,
  busy,
  doctor,
}: {
  visitId: string;
  status: VisitStatus;
  petName: string;
  saveState: SaveState;
  flush: () => Promise<boolean>;
  warnings: string[];
  total: number;
  doctors: Doctor[];
  busy: Record<string, string>;
  doctor: Doctor | null;
}) {
  const router = useRouter();
  const [pending, startPending] = useTransition();
  const [confirming, setConfirming] = useState<"finish" | "hospitalize" | null>(null);
  const staying = status === "hospitalized";

  function submit(action: "finish" | "hospitalize") {
    startPending(async () => {
      if (!(await flush())) {
        toast.error("The exam could not be saved. Fix the highlighted field or check the connection, then try again.");
        setConfirming(null);
        return;
      }
      const result = await (action === "finish" ? finishVisit(visitId) : hospitalizeVisit(visitId));
      if ("error" in result) {
        toast.error(result.error);
        return;
      }
      toast.success(action === "finish" ? `${petName} is ready to pay at reception.` : `${petName} is hospitalized. The visit stays open.`);
      setConfirming(null);
      router.push(action === "finish" ? "/vet" : "/hospitalization");
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-white px-4 py-2">
      <SwitchDoctor
        visitId={visitId}
        petName={petName}
        current={doctor}
        doctors={doctors}
        busy={staying ? {} : busy} // a hospitalized patient does not keep a doctor busy
        canSwitch={UNDER_CARE_STATUSES.includes(status)}
      />
      {EDITABLE_STATUSES.includes(status) && <SaveIndicator state={saveState} />}
      {status === "waiting" && <span className="text-sm text-muted-foreground">Waiting. Start the consultation to write the record.</span>}
      {staying && <span className="text-sm text-muted-foreground">Hospitalized: add treatments and items every day.</span>}
      {status === "ready_for_payment" && (
        <span className="text-sm text-muted-foreground">Finished: waiting for payment. You can still correct the record and the bill.</span>
      )}
      {(status === "closed" || status === "cancelled") && (
        <span className="text-sm text-muted-foreground">This visit is {status}. Its record can no longer be changed.</span>
      )}

      <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
        {(status === "waiting" || UNDER_CARE_STATUSES.includes(status)) && (
          <CancelVisitDialog visitId={visitId} petName={petName} beforeCancel={flush} goTo="/vet" />
        )}
        {status === "waiting" && <StartButtons visitId={visitId} doctors={doctors} busy={busy} then="refresh" />}
        {status === "in_consultation" && (
          <Button variant="outline" disabled={pending} onClick={() => setConfirming("hospitalize")}>
            <BedDoubleIcon /> Hospitalize
          </Button>
        )}
        {UNDER_CARE_STATUSES.includes(status) && (
          <Button disabled={pending} onClick={() => setConfirming("finish")}>
            <CheckIcon /> {staying ? "Discharge" : "Finish"}
          </Button>
        )}
      </div>

      <Dialog open={confirming === "finish"} onOpenChange={(open) => !pending && !open && setConfirming(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{staying ? `Discharge ${petName}?` : `Finish ${petName}'s visit?`}</DialogTitle>
            <DialogDescription>
              {petName} moves to &quot;Ready to pay&quot; at reception, with {formatMoney(total)} on the bill.
            </DialogDescription>
          </DialogHeader>
          {warnings.length > 0 && (
            <ul className="space-y-1 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
              {warnings.map((w) => (
                <li key={w} className="flex items-start gap-2">
                  <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" /> {w}
                </li>
              ))}
            </ul>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirming(null)} disabled={pending}>
              Keep working
            </Button>
            <Button onClick={() => submit("finish")} disabled={pending}>
              {pending ? "Saving…" : `${staying ? "Discharge" : "Finish"}${warnings.length > 0 ? " anyway" : ""}`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={confirming === "hospitalize"} onOpenChange={(open) => !pending && !open && setConfirming(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Hospitalize {petName}?</DialogTitle>
            <DialogDescription>
              {petName} stays at the clinic and the visit stays open. You and reception can add treatments and items every
              day from the Hospitalization page. {doctor ? `Dr ${doctor.name}` : "The doctor"} is free to take other patients.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirming(null)} disabled={pending}>
              Go back
            </Button>
            <Button onClick={() => submit("hospitalize")} disabled={pending}>
              <BedDoubleIcon /> {pending ? "Saving…" : "Hospitalize"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function SaveIndicator({ state }: { state: SaveState }) {
  switch (state.kind) {
    case "saving":
      return (
        <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
          <LoaderIcon className="size-4 animate-spin" /> Saving…
        </span>
      );
    case "dirty":
      return <span className="text-sm text-muted-foreground">Editing…</span>;
    case "saved":
      return (
        <span className="inline-flex items-center gap-1.5 text-sm text-emerald-700">
          <CheckIcon className="size-4" /> {state.at ? `Saved ${state.at}` : "All changes saved"}
        </span>
      );
    case "invalid":
    case "error":
      return (
        <span role="alert" className="inline-flex items-center gap-1.5 text-sm font-medium text-destructive">
          <CircleAlertIcon className="size-4" /> {state.kind === "invalid" ? `Not saved: ${state.message}` : state.message}
        </span>
      );
  }
}
