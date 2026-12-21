"use client";

import { PlusIcon, Trash2Icon, TriangleAlertIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatDate, formatMoney } from "@/lib/format";
import { addDays, ITEM_TYPE_LABEL, ROUTES, type CatalogOption } from "@/lib/vet";

import {
  addInvoiceItem,
  addPrescription,
  addVaccination,
  removeInvoiceItem,
  removePrescription,
  removeVaccination,
  type ActionResult,
} from "../../actions";
import { SELECT_CLASS } from "../../old-vaccine-dialog";

/** Runs a server action, then reloads the page's data (both columns); errors show as a toast. */
function useRecordAction() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  function run(action: () => Promise<ActionResult>, success?: string, onDone?: () => void) {
    startTransition(async () => {
      const result = await action();
      if ("error" in result) {
        toast.error(result.error);
        return;
      }
      if (success) toast.success(success);
      onDone?.();
      router.refresh();
    });
  }
  return { pending, run };
}

function RemoveButton({ label, onClick, disabled }: { label: string; onClick: () => void; disabled: boolean }) {
  return (
    <Button variant="ghost" size="icon-sm" aria-label={label} title={label} onClick={onClick} disabled={disabled}>
      <Trash2Icon />
    </Button>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">{children}</p>;
}

// ---------------------------------------------------------------------------
// Vaccines
// ---------------------------------------------------------------------------

export type VisitVaccination = {
  id: string;
  vaccine_name: string;
  date_given: string;
  next_due_date: string | null;
  batch_no: string | null;
};

export function VaccinesTab({
  visitId,
  readOnly,
  vaccinations,
  vaccines,
  today,
}: {
  visitId: string;
  readOnly: boolean;
  vaccinations: VisitVaccination[];
  vaccines: CatalogOption[];
  today: string;
}) {
  const { pending, run } = useRecordAction();
  const [vaccineId, setVaccineId] = useState("");
  const [dateGiven, setDateGiven] = useState(today);
  const [nextDue, setNextDue] = useState("");
  const [batchNo, setBatchNo] = useState("");
  const [addToBill, setAddToBill] = useState(true);

  const chosen = vaccines.find((v) => v.id === vaccineId);

  /** Next due = date given + the vaccine's validity; the vet can change it afterwards. */
  function suggest(id: string, given: string) {
    const days = vaccines.find((v) => v.id === id)?.validDays;
    setNextDue(given && days ? addDays(given, days) : "");
  }

  function add() {
    if (!vaccineId) {
      toast.error("Choose a vaccine.");
      return;
    }
    run(
      () => addVaccination(visitId, { catalogItemId: vaccineId, dateGiven, nextDueDate: nextDue, batchNo, addToBill }),
      addToBill ? `${chosen?.name} recorded and added to the bill.` : `${chosen?.name} recorded.`,
      () => {
        setVaccineId("");
        setNextDue("");
        setBatchNo("");
        setDateGiven(today);
      },
    );
  }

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
                  {v.batch_no && ` · batch ${v.batch_no}`} · next due {v.next_due_date ? formatDate(v.next_due_date) : "—"}
                </div>
              </div>
              {!readOnly && (
                <RemoveButton
                  label={`Remove ${v.vaccine_name}`}
                  disabled={pending}
                  onClick={() => {
                    if (confirm(`Remove ${v.vaccine_name}? Its line on the bill stays: remove it in Billing if needed.`)) {
                      run(() => removeVaccination(visitId, v.id), "Vaccine removed.");
                    }
                  }}
                />
              )}
            </li>
          ))}
        </ul>
      )}

      {!readOnly && (
        <fieldset className="space-y-3 rounded-lg border bg-zinc-50/60 p-3" disabled={pending}>
          <legend className="px-1 text-sm font-medium">Give a vaccine</legend>
          <div className="space-y-1.5">
            <Label htmlFor="vacc-item">Vaccine</Label>
            <select
              id="vacc-item"
              className={SELECT_CLASS + " bg-white"}
              value={vaccineId}
              onChange={(e) => {
                setVaccineId(e.target.value);
                suggest(e.target.value, dateGiven);
              }}
            >
              <option value="">Choose from the price list…</option>
              {vaccines.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} — {formatMoney(v.price)}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="vacc-given">Date given</Label>
              <Input
                id="vacc-given"
                type="date"
                max={today}
                className="bg-white"
                value={dateGiven}
                onChange={(e) => {
                  setDateGiven(e.target.value);
                  suggest(vaccineId, e.target.value);
                }}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="vacc-due">Next due</Label>
              <Input id="vacc-due" type="date" min={dateGiven} className="bg-white" value={nextDue} onChange={(e) => setNextDue(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="vacc-batch">Batch number</Label>
              <Input id="vacc-batch" className="bg-white" maxLength={60} value={batchNo} onChange={(e) => setBatchNo(e.target.value)} />
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="size-4 accent-teal-700" checked={addToBill} onChange={(e) => setAddToBill(e.target.checked)} />
              Add to the bill{chosen ? ` (${formatMoney(chosen.price)})` : ""}
            </label>
            <Button onClick={add}>
              <PlusIcon /> {pending ? "Saving…" : "Record vaccine"}
            </Button>
          </div>
        </fieldset>
      )}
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

const FREQUENCIES = ["Once a day", "Twice a day", "Three times a day", "Every 8 hours", "Every 12 hours", "Once only", "As needed"];
const DURATIONS = ["3 days", "5 days", "7 days", "10 days", "14 days", "1 month", "Until finished"];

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
  const empty = { medication: "", dose: "", frequency: "", duration: "", route: "Oral", instructions: "" };
  const [form, setForm] = useState(empty);
  const [billQty, setBillQty] = useState("1");

  // A medication typed exactly as on the price list can be billed too.
  const fromList = medications.find((m) => m.name.toLowerCase() === form.medication.trim().toLowerCase());
  const set = (field: keyof typeof empty) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [field]: e.target.value }));

  function add() {
    if (!form.medication.trim()) {
      toast.error("Enter the medication.");
      return;
    }
    const qty = fromList ? Number(billQty.replace(",", ".")) || 0 : 0;
    run(
      () => addPrescription(visitId, { ...form, catalogItemId: fromList?.id ?? "", billQty: qty }),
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
          <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" /> Allergies: {allergies}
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
                  {[p.dose, p.frequency, p.duration, p.route].filter(Boolean).join(" · ") || "No dose given"}
                </div>
                {p.instructions && <div className="text-sm">{p.instructions}</div>}
              </div>
              {!readOnly && (
                <RemoveButton
                  label={`Remove ${p.medication}`}
                  disabled={pending}
                  onClick={() => run(() => removePrescription(visitId, p.id), "Prescription removed.")}
                />
              )}
            </li>
          ))}
        </ul>
      )}

      {!readOnly && (
        <fieldset className="space-y-3 rounded-lg border bg-zinc-50/60 p-3" disabled={pending}>
          <legend className="px-1 text-sm font-medium">Prescribe</legend>
          <div className="space-y-1.5">
            <Label htmlFor="rx-med">Medication</Label>
            <Input
              id="rx-med"
              list="rx-med-list"
              className="bg-white"
              placeholder="Type, or pick from the price list"
              maxLength={120}
              value={form.medication}
              onChange={set("medication")}
            />
            <datalist id="rx-med-list">
              {medications.map((m) => (
                <option key={m.id} value={m.name} />
              ))}
            </datalist>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="rx-dose">Dose</Label>
              <Input id="rx-dose" className="bg-white" placeholder="e.g. 1 tablet, 2 ml" maxLength={60} value={form.dose} onChange={set("dose")} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rx-route">Route</Label>
              <select id="rx-route" className={SELECT_CLASS + " bg-white"} value={form.route} onChange={set("route")}>
                {ROUTES.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rx-freq">How often</Label>
              <Input id="rx-freq" list="rx-freq-list" className="bg-white" maxLength={60} value={form.frequency} onChange={set("frequency")} />
              <datalist id="rx-freq-list">
                {FREQUENCIES.map((f) => (
                  <option key={f} value={f} />
                ))}
              </datalist>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rx-dur">For how long</Label>
              <Input id="rx-dur" list="rx-dur-list" className="bg-white" maxLength={60} value={form.duration} onChange={set("duration")} />
              <datalist id="rx-dur-list">
                {DURATIONS.map((d) => (
                  <option key={d} value={d} />
                ))}
              </datalist>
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
                {fromList.unit ?? "unit"}(s) × {formatMoney(fromList.price)} <span className="text-muted-foreground">(0 = not billed)</span>
              </label>
            ) : (
              <span className="text-xs text-muted-foreground">Not on the price list: add it in Billing if it is sold.</span>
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

// ---------------------------------------------------------------------------
// Billing
// ---------------------------------------------------------------------------

export type VisitInvoiceItem = {
  id: string;
  description: string;
  qty: number;
  unit_price: number;
  discount: number;
  line_total: number | null;
};

export function BillingTab({
  visitId,
  readOnly,
  items,
  catalog,
}: {
  visitId: string;
  readOnly: boolean;
  items: VisitInvoiceItem[];
  catalog: CatalogOption[];
}) {
  const { pending, run } = useRecordAction();
  const [itemId, setItemId] = useState("");
  const [qty, setQty] = useState("1");

  const total = items.reduce((sum, i) => sum + (i.line_total ?? 0), 0);
  const services = catalog.filter((c) => c.type === "service");
  const types = ["service", "vaccine", "medication", "product"] as const;

  function add(id: string, quantity: number) {
    const item = catalog.find((c) => c.id === id);
    if (!item) {
      toast.error("Choose an item from the price list.");
      return;
    }
    if (!(quantity > 0)) {
      toast.error("Quantity must be more than 0.");
      return;
    }
    run(() => addInvoiceItem(visitId, { catalogItemId: id, qty: quantity }), `${item.name} added.`, () => {
      setItemId("");
      setQty("1");
    });
  }

  return (
    <div className="space-y-4">
      {items.length === 0 ? (
        <Empty>Nothing billed yet. Vaccines and prescriptions from the price list are added here when you record them.</Empty>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-xs text-muted-foreground">
              <th className="py-1.5 font-normal">Item</th>
              <th className="py-1.5 text-right font-normal">Qty</th>
              <th className="py-1.5 text-right font-normal">Price</th>
              <th className="py-1.5 text-right font-normal">Total</th>
              {!readOnly && <th className="w-8" />}
            </tr>
          </thead>
          <tbody className="divide-y">
            {items.map((i) => (
              <tr key={i.id}>
                <td className="py-1.5 pr-2">
                  {i.description}
                  {i.discount > 0 && <span className="ml-1 text-xs text-muted-foreground">(−{formatMoney(i.discount)})</span>}
                </td>
                <td className="py-1.5 text-right tabular-nums">{i.qty}</td>
                <td className="py-1.5 text-right tabular-nums">{formatMoney(i.unit_price)}</td>
                <td className="py-1.5 text-right tabular-nums">{formatMoney(i.line_total)}</td>
                {!readOnly && (
                  <td className="text-right">
                    <RemoveButton label={`Remove ${i.description}`} disabled={pending} onClick={() => run(() => removeInvoiceItem(visitId, i.id))} />
                  </td>
                )}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t font-semibold">
              <td className="py-2" colSpan={3}>
                Total
              </td>
              <td className="py-2 text-right tabular-nums">{formatMoney(total)}</td>
              {!readOnly && <td />}
            </tr>
          </tfoot>
        </table>
      )}

      {!readOnly && (
        <fieldset className="space-y-3 rounded-lg border bg-zinc-50/60 p-3" disabled={pending}>
          <legend className="px-1 text-sm font-medium">Add to the bill</legend>
          {services.length > 0 && (
            <div className="flex flex-wrap gap-2" role="group" aria-label="Quick add services">
              {services.slice(0, 6).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => add(s.id, 1)}
                  className="h-8 rounded-lg border bg-white px-3 text-sm hover:bg-zinc-50"
                >
                  + {s.name} <span className="text-muted-foreground">{formatMoney(s.price)}</span>
                </button>
              ))}
            </div>
          )}
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-56 flex-1 space-y-1.5">
              <Label htmlFor="bill-item">Item</Label>
              <select id="bill-item" className={SELECT_CLASS + " bg-white"} value={itemId} onChange={(e) => setItemId(e.target.value)}>
                <option value="">Choose from the price list…</option>
                {types.map((t) => (
                  <optgroup key={t} label={ITEM_TYPE_LABEL[t]}>
                    {catalog
                      .filter((c) => c.type === t)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} — {formatMoney(c.price)}
                          {c.unit ? ` / ${c.unit}` : ""}
                        </option>
                      ))}
                  </optgroup>
                ))}
              </select>
            </div>
            <div className="w-20 space-y-1.5">
              <Label htmlFor="bill-qty">Qty</Label>
              <Input id="bill-qty" type="number" min={0} step="any" className="bg-white" value={qty} onChange={(e) => setQty(e.target.value)} />
            </div>
            <Button onClick={() => add(itemId, Number(qty.replace(",", ".")))}>
              <PlusIcon /> Add
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">Reception can still adjust quantities and discounts at checkout.</p>
        </fieldset>
      )}
    </div>
  );
}
