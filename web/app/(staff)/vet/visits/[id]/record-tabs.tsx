"use client";

import { PlusIcon, Trash2Icon, TriangleAlertIcon } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { ItemSearch } from "@/components/item-search";
import { SuggestInput } from "@/components/suggest-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatDate, formatMoney } from "@/lib/format";
import { SELECT_CLASS } from "@/lib/utils";
import { formatKg, unitsForWeight } from "@/lib/weight-pricing";
import {
  addDays,
  addMonthsDays,
  reminderPeriod,
  ROUTES,
  type CatalogOption,
  type ReminderOption,
} from "@/lib/vet";

import {
  addPrescription,
  addVaccination,
  removePrescription,
  removeVaccination,
  type ActionResult,
} from "../../actions";

/** Runs a server action; errors show as a toast. The action's own answer brings the updated page (revalidatePath), so no reload. */
function useRecordAction() {
  const [pending, startTransition] = useTransition();
  function run(
    action: () => Promise<ActionResult>,
    success?: string,
    onDone?: () => void,
  ) {
    startTransition(async () => {
      const result = await action();
      if ("error" in result) {
        toast.error(result.error);
        return;
      }
      if (success) toast.success(success);
      onDone?.();
    });
  }
  return { pending, run };
}

function RemoveButton({
  label,
  onClick,
  disabled,
}: {
  label: string;
  onClick: () => void;
  disabled: boolean;
}) {
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
    >
      <Trash2Icon />
    </Button>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">
      {children}
    </p>
  );
}

// ---------------------------------------------------------------------------
// Vaccines
// ---------------------------------------------------------------------------

export type VisitVaccination = {
  id: string;
  vaccine_name: string;
  date_given: string;
  next_due_date: string | null;
  /** The vaccine the reminder is for, when not the same one (PCH -> PCHR). */
  next_vaccine_name?: string | null;
  batch_no: string | null;
};

export function VaccinesTab({
  visitId,
  readOnly,
  vaccinations,
  vaccines,
  treatments,
  today,
  weightKg,
}: {
  visitId: string;
  readOnly: boolean;
  vaccinations: VisitVaccination[];
  vaccines: CatalogOption[];
  /** Every item of the price list's "Deworming, ticks & fleas" tab that suits the patient. */
  treatments: CatalogOption[];
  today: string;
  /** Latest weight, for pills dosed by weight (deworming dog pill: 1 per 10 kg). */
  weightKg: number | null;
}) {
  const { pending, run } = useRecordAction();

  return (
    <div className="space-y-4">
      {vaccinations.length === 0 ? (
        <Empty>No vaccine given in this visit.</Empty>
      ) : (
        <ul className="divide-y rounded-lg border">
          {vaccinations.map((v) => (
            <li key={v.id} className="flex items-center gap-3 px-3 py-2">
              <div className="min-w-0 flex-1">
                <div className="font-medium">{v.vaccine_name}</div>
                <div className="text-xs text-muted-foreground">
                  Given {formatDate(v.date_given)}
                  {v.batch_no && ` · batch ${v.batch_no}`} · next due{" "}
                  {v.next_due_date ? formatDate(v.next_due_date) : "—"}
                  {v.next_due_date &&
                    v.next_vaccine_name &&
                    ` (${v.next_vaccine_name})`}
                </div>
              </div>
              {!readOnly && (
                <RemoveButton
                  label={`Remove ${v.vaccine_name}`}
                  disabled={pending}
                  onClick={() => {
                    if (
                      confirm(
                        `Remove ${v.vaccine_name}? Its line on the bill stays: remove it in Billing if needed.`,
                      )
                    ) {
                      run(
                        () => removeVaccination(visitId, v.id),
                        "Vaccine removed.",
                      );
                    }
                  }}
                />
              )}
            </li>
          ))}
        </ul>
      )}

      {!readOnly && (
        <GiveForm
          visitId={visitId}
          today={today}
          items={vaccines}
          weightKg={weightKg}
          idPrefix="vacc"
          title="Give a vaccine"
          itemLabel="Vaccine"
          recordLabel="Record vaccine"
        />
      )}
      {!readOnly && treatments.length > 0 && (
        <GiveForm
          visitId={visitId}
          today={today}
          items={treatments}
          searchable
          weightKg={weightKg}
          idPrefix="para"
          title="Deworming, ticks and fleas"
          itemLabel="Treatment"
          recordLabel="Record treatment"
        />
      )}
    </div>
  );
}

/** One "give" form: pick an item from the price list, set the reminder, record it (and bill it). */
function GiveForm({
  visitId,
  today,
  items: vaccines,
  searchable = false,
  weightKg,
  idPrefix,
  title,
  itemLabel,
  recordLabel,
}: {
  visitId: string;
  today: string;
  items: CatalogOption[];
  /** A long list: type to search it, instead of a plain drop-down. */
  searchable?: boolean;
  weightKg: number | null;
  idPrefix: string;
  title: string;
  itemLabel: string;
  recordLabel: string;
}) {
  const { pending, run } = useRecordAction();
  const [vaccineId, setVaccineId] = useState("");
  const [dateGiven, setDateGiven] = useState(today);
  const [nextDue, setNextDue] = useState("");
  const [scheduleId, setScheduleId] = useState("");
  const [batchNo, setBatchNo] = useState("");
  const [addToBill, setAddToBill] = useState(true);
  // Quantity typed by the vet; null: the one worked out from the weight.
  const [qtyEdit, setQtyEdit] = useState<string | null>(null);

  const chosen = vaccines.find((v) => v.id === vaccineId);
  const perKg = chosen?.kgPerUnit ?? null;
  const autoQty = perKg && weightKg ? unitsForWeight(perKg, weightKg) : 1;
  const qtyText = qtyEdit ?? String(autoQty);
  const billQty = Number(qtyText.replace(",", "."));
  const unitName = chosen?.unit || "unit";
  const options = chosen?.reminderOptions ?? [];
  const option = options.find((o) => o.id === scheduleId);

  /**
   * Next due = date given + the chosen "remind after" period (or the vaccine's validity when it has
   * no schedule); the vet can change the date afterwards. One choice only: picked for the vet.
   */
  function suggest(id: string, given: string, pick: string) {
    const item = vaccines.find((v) => v.id === id);
    const opts = item?.reminderOptions ?? [];
    const o =
      opts.find((x) => x.id === pick) ??
      (opts.length === 1 ? opts[0] : undefined);
    setScheduleId(o?.id ?? "");
    if (!given) setNextDue("");
    else if (o) setNextDue(addMonthsDays(given, o.months, o.days));
    else
      setNextDue(
        !opts.length && item?.validDays ? addDays(given, item.validDays) : "",
      );
  }

  function choose(id: string) {
    setVaccineId(id);
    setQtyEdit(null);
    suggest(id, dateGiven, "");
  }

  function add() {
    if (!vaccineId) {
      toast.error(`Choose a ${itemLabel.toLowerCase()}.`);
      return;
    }
    if (options.length && !option) {
      toast.error("Choose when to remind the client.");
      return;
    }
    if (addToBill && !(billQty > 0)) {
      toast.error("The number to bill must be more than 0.");
      return;
    }
    run(
      () =>
        addVaccination(visitId, {
          catalogItemId: vaccineId,
          dateGiven,
          nextDueDate: nextDue,
          scheduleId,
          batchNo,
          addToBill,
          billQty: addToBill ? billQty : undefined,
        }),
      addToBill
        ? `${chosen?.name} recorded and added to the bill.`
        : `${chosen?.name} recorded.`,
      () => {
        setVaccineId("");
        setNextDue("");
        setScheduleId("");
        setBatchNo("");
        setDateGiven(today);
        setQtyEdit(null);
      },
    );
  }

  return (
    <fieldset
      className="space-y-3 rounded-lg border bg-zinc-50/60 p-3"
      disabled={pending}
    >
      <legend className="px-1 text-sm font-medium">{title}</legend>
      <div className="space-y-1.5">
        <Label htmlFor={`${idPrefix}-item`}>{itemLabel}</Label>
        {searchable ? (
          <ItemSearch id={`${idPrefix}-item`} className="bg-white" items={vaccines} value={vaccineId} onChange={choose} />
        ) : (
          <select
            id={`${idPrefix}-item`}
            className={SELECT_CLASS + " bg-white"}
            value={vaccineId}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="">Choose from the price list…</option>
            {vaccines.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name} — {formatMoney(v.price)}
              </option>
            ))}
          </select>
        )}
      </div>
      {options.length > 0 && (
        <ReminderChoice
          options={options}
          value={scheduleId}
          onChange={(id) => suggest(vaccineId, dateGiven, id)}
        />
      )}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor={`${idPrefix}-given`}>Date given</Label>
          <Input
            id={`${idPrefix}-given`}
            type="date"
            max={today}
            className="bg-white"
            value={dateGiven}
            onChange={(e) => {
              setDateGiven(e.target.value);
              suggest(vaccineId, e.target.value, scheduleId);
            }}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`${idPrefix}-due`}>Next due</Label>
          <Input
            id={`${idPrefix}-due`}
            type="date"
            min={dateGiven}
            className="bg-white"
            value={nextDue}
            onChange={(e) => setNextDue(e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`${idPrefix}-batch`}>Batch number</Label>
          <Input
            id={`${idPrefix}-batch`}
            className="bg-white"
            maxLength={60}
            value={batchNo}
            onChange={(e) => setBatchNo(e.target.value)}
          />
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-4 accent-primary"
            checked={addToBill}
            onChange={(e) => setAddToBill(e.target.checked)}
          />
          {chosen && perKg ? "Add to the bill" : `Add to the bill${chosen ? ` (${formatMoney(chosen.price)})` : ""}`}
        </label>
        {chosen && perKg && addToBill && (
          <div className="flex flex-1 flex-wrap items-center gap-2 text-sm">
            <Input
              aria-label={`Number of ${unitName}s to bill`}
              inputMode="decimal"
              className="h-8 w-16 bg-white text-right"
              value={qtyText}
              onChange={(e) => setQtyEdit(e.target.value)}
            />
            <span>
              {unitName}(s) × {formatMoney(chosen.price)} ={" "}
              <span className="font-medium">{billQty > 0 ? formatMoney(billQty * chosen.price) : "—"}</span>
            </span>
            <span className={weightKg ? "text-xs text-muted-foreground" : "text-xs text-amber-700"}>
              {weightKg
                ? `${formatKg(weightKg)}: 1 ${unitName} per ${Number(perKg)} kg`
                : `No weight recorded: enter it in the Exam tab (1 ${unitName} per ${Number(perKg)} kg).`}
            </span>
          </div>
        )}
        <Button onClick={add}>
          <PlusIcon /> {pending ? "Saving…" : recordLabel}
        </Button>
      </div>
    </fieldset>
  );
}

/** "Remind the client after": one button per choice in the clinic's schedule. */
function ReminderChoice({
  options,
  value,
  onChange,
}: {
  options: ReminderOption[];
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <div
      className="space-y-1.5"
      role="radiogroup"
      aria-label="Remind the client after"
    >
      <div className="text-sm font-medium">
        Remind the client after
        {options.length > 1 && (
          <span className="font-normal text-muted-foreground">
            {" "}
            (choose one)
          </span>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => {
          const selected = o.id === value;
          return (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange(o.id)}
              className={
                "rounded-lg border px-3 py-1.5 text-sm transition-colors " +
                (selected
                  ? "border-primary bg-primary text-primary-foreground"
                  : "bg-white hover:bg-zinc-100")
              }
            >
              {/* The name only when another vaccine comes next (PCH, then PCHR). */}
              {reminderPeriod(o)}
              {o.nextName && ` · ${o.nextName}`}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Prescriptions
// ---------------------------------------------------------------------------

export type VisitPrescription = {
  id: string;
  medication: string;
  dose: string | null;
  frequency: string | null;
  duration: string | null;
  route: string | null;
  instructions: string | null;
};

const FREQUENCIES = [
  "Once a day",
  "Twice a day",
  "Three times a day",
  "Every 8 hours",
  "Every 12 hours",
  "Once only",
  "As needed",
];
const DURATIONS = [
  "3 days",
  "5 days",
  "7 days",
  "10 days",
  "14 days",
  "1 month",
  "Until finished",
];

export function PrescriptionsTab({
  visitId,
  readOnly,
  prescriptions,
  medications,
  allergies,
}: {
  visitId: string;
  readOnly: boolean;
  prescriptions: VisitPrescription[];
  medications: CatalogOption[];
  allergies: string | null;
}) {
  const { pending, run } = useRecordAction();
  const empty = {
    medication: "",
    dose: "",
    frequency: "",
    duration: "",
    route: "Oral",
    instructions: "",
  };
  const [form, setForm] = useState(empty);
  const [billQty, setBillQty] = useState("1");

  // A medication typed exactly as on the price list can be billed too.
  const fromList = medications.find(
    (m) => m.name.toLowerCase() === form.medication.trim().toLowerCase(),
  );
  const set =
    (field: keyof typeof empty) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      setForm((f) => ({ ...f, [field]: e.target.value }));

  function add() {
    if (!form.medication.trim()) {
      toast.error("Enter the medication.");
      return;
    }
    const qty = fromList ? Number(billQty.replace(",", ".")) || 0 : 0;
    run(
      () =>
        addPrescription(visitId, {
          ...form,
          catalogItemId: fromList?.id ?? "",
          billQty: qty,
        }),
      qty > 0 ? "Prescription added and billed." : "Prescription added.",
      () => {
        setForm(empty);
        setBillQty("1");
      },
    );
  }

  return (
    <div className="space-y-4">
      {allergies && (
        <p className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-2 text-sm font-medium text-red-800">
          <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" /> Allergies:{" "}
          {allergies}
        </p>
      )}

      {prescriptions.length === 0 ? (
        <Empty>No prescription in this visit.</Empty>
      ) : (
        <ul className="divide-y rounded-lg border">
          {prescriptions.map((p) => (
            <li key={p.id} className="flex items-center gap-3 px-3 py-2">
              <div className="min-w-0 flex-1">
                <div className="font-medium">{p.medication}</div>
                <div className="text-sm text-muted-foreground">
                  {[p.dose, p.frequency, p.duration, p.route]
                    .filter(Boolean)
                    .join(" · ") || "No dose given"}
                </div>
                {p.instructions && (
                  <div className="text-sm">{p.instructions}</div>
                )}
              </div>
              {!readOnly && (
                <RemoveButton
                  label={`Remove ${p.medication}`}
                  disabled={pending}
                  onClick={() =>
                    run(
                      () => removePrescription(visitId, p.id),
                      "Prescription removed.",
                    )
                  }
                />
              )}
            </li>
          ))}
        </ul>
      )}

      {!readOnly && (
        <fieldset
          className="space-y-3 rounded-lg border bg-zinc-50/60 p-3"
          disabled={pending}
        >
          <legend className="px-1 text-sm font-medium">Prescribe</legend>
          <div className="space-y-1.5">
            <Label htmlFor="rx-med">Medication</Label>
            {/* A plain box: doctors often prescribe medications the clinic does not sell, so no list of names. */}
            <Input
              id="rx-med"
              className="bg-white"
              placeholder="Type the medication"
              autoComplete="off"
              maxLength={120}
              value={form.medication}
              onChange={set("medication")}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="rx-dose">Dose</Label>
              <Input
                id="rx-dose"
                className="bg-white"
                placeholder="e.g. 1 tablet, 2 ml"
                maxLength={60}
                value={form.dose}
                onChange={set("dose")}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rx-route">Route</Label>
              <select
                id="rx-route"
                className={SELECT_CLASS + " bg-white"}
                value={form.route}
                onChange={set("route")}
              >
                {ROUTES.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rx-freq">How often</Label>
              <SuggestInput
                id="rx-freq"
                className="bg-white"
                maxLength={60}
                value={form.frequency}
                onChange={(v) => setForm((f) => ({ ...f, frequency: v }))}
                options={FREQUENCIES}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rx-dur">For how long</Label>
              <SuggestInput
                id="rx-dur"
                className="bg-white"
                maxLength={60}
                value={form.duration}
                onChange={(v) => setForm((f) => ({ ...f, duration: v }))}
                options={DURATIONS}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="rx-instr">Instructions for the owner</Label>
            <Input
              id="rx-instr"
              className="bg-white"
              placeholder="e.g. give with food"
              maxLength={500}
              value={form.instructions}
              onChange={set("instructions")}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            {fromList ? (
              <label className="flex items-center gap-2 text-sm">
                Bill
                <Input
                  type="number"
                  min={0}
                  step="any"
                  className="h-8 w-20 bg-white"
                  value={billQty}
                  onChange={(e) => setBillQty(e.target.value)}
                  aria-label="Quantity to bill"
                />
                {fromList.unit ?? "unit"}(s) × {formatMoney(fromList.price)}{" "}
                <span className="text-muted-foreground">(0 = not billed)</span>
              </label>
            ) : (
              <span className="text-xs text-muted-foreground">
                Not on the price list: add it in Billing if it is sold.
              </span>
            )}
            <Button onClick={add}>
              <PlusIcon /> {pending ? "Saving…" : "Add prescription"}
            </Button>
          </div>
        </fieldset>
      )}
    </div>
  );
}
