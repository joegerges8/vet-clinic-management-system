"use client";

import { CheckIcon, PencilIcon, PlusIcon, Trash2Icon, XIcon } from "lucide-react";
import { useEffect, useMemo, useOptimistic, useRef, useState, useTransition } from "react";
import { toast } from "sonner";

import { addCustomInvoiceItem, addInvoiceItem, removeInvoiceItem, updateInvoiceItem, type BillResult } from "@/app/bill-actions";
import { LineReminder, type LineReminderInfo } from "@/components/line-reminder";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { setBillSaving } from "@/lib/bill-saving";
import { cents } from "@/lib/billing";
import { formatDate, formatMoney } from "@/lib/format";
import { COUNTER_ITEMS_ONLY, counterRefusal, fitsSpecies, ITEM_TYPE_LABEL, type CatalogOption } from "@/lib/vet";
import { formatKg, unitsForWeight, weightPrices, type PricingPatient } from "@/lib/weight-pricing";

/**
 * A visit's bill: its lines, the total, and a form to add price-list items, change a line's
 * quantity or discount, or remove lines.
 * Used by the vet (Billing tab) and by reception (Bill page) until the visit is closed.
 */

/** Runs a bill action; errors show as a toast. The action's own answer brings the updated page (revalidatePath), so no reload. */
function useBillAction() {
  const [pending, startTransition] = useTransition();
  /** `show` puts the change on screen at once; it is undone by itself if the action fails. */
  function run(action: () => Promise<BillResult>, success?: string, onDone?: () => void, show?: () => void) {
    startTransition(async () => {
      show?.();
      let result: BillResult;
      try {
        result = await action();
      } catch {
        result = { error: "The bill could not be saved. Check the connection and try again." };
      }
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

function RemoveButton({ label, onClick, disabled }: { label: string; onClick: () => void; disabled: boolean }) {
  return (
    <Button variant="ghost" size="icon-sm" aria-label={label} title={label} onClick={onClick} disabled={disabled}>
      <Trash2Icon />
    </Button>
  );
}

/** One button per service priced by weight, with this patient's band and price already chosen. */
function WeightPriced({
  patient,
  prices,
  onAdd,
}: {
  patient: PricingPatient;
  prices: ReturnType<typeof weightPrices>;
  onAdd: (id: string) => void;
}) {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Beirut" }).format(new Date());
  const animal = patient.species === "cat" ? "Cat" : "Dog";
  const needsWeight = prices.some((p) => !p.item && p.reason === "no-weight");
  return (
    <div className="space-y-2" role="group" aria-label="Services priced by weight">
      <p className="text-xs text-muted-foreground">
        Priced by weight · {animal}
        {patient.weightKg != null ? (
          <>
            , <span className="font-medium text-foreground">{formatKg(patient.weightKg)}</span>
            {patient.weighedOn && patient.weighedOn !== today && (
              <span className="text-amber-700"> (weighed {formatDate(patient.weighedOn)}: weigh again if it may have changed)</span>
            )}
          </>
        ) : (
          needsWeight && <span className="text-amber-700">: no weight recorded yet. Enter it in the exam to price dog services.</span>
        )}
      </p>
      <div className="flex flex-wrap gap-2">
        {prices.map((p) =>
          p.item ? (
            <button
              key={p.group}
              type="button"
              title={p.item.name}
              onClick={(e) => e.detail < 2 && onAdd(p.item!.id)} // a double click adds once
              className="h-8 rounded-lg border bg-white px-3 text-sm hover:bg-zinc-50"
            >
              + {p.group} <span className="text-muted-foreground">{formatMoney(p.item.price)}</span>
            </button>
          ) : (
            <span
              key={p.group}
              title={p.reason === "no-weight" ? "Needs the weight" : "No price on the list for this weight: pick a band from the search below."}
              className="inline-flex h-8 items-center rounded-lg border border-dashed px-3 text-sm text-muted-foreground"
            >
              {p.group}: {p.reason === "no-weight" ? "needs weight" : `no price for ${formatKg(patient.weightKg!)}`}
            </span>
          ),
        )}
      </div>
    </div>
  );
}

/** Reception: a line with a typed name and price, for something that is not on the price list. */
function CustomItem({
  visitId,
  run,
  showLine,
}: {
  visitId: string;
  run: ReturnType<typeof useBillAction>["run"];
  showLine: (line: VisitInvoiceItem) => void;
}) {
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [qty, setQty] = useState("1");

  function add() {
    const quantity = Number(qty.replace(",", "."));
    const unitPrice = Number(price.trim().replace(",", "."));
    const lineId = crypto.randomUUID();
    run(
      () => addCustomInvoiceItem(visitId, { description: name, price, qty: quantity, lineId }),
      undefined,
      () => {
        setName("");
        setPrice("");
        setQty("1");
      },
      // Wrong amounts are not shown: the action answers with what to correct.
      () => quantity > 0 && unitPrice > 0 && showLine(newLine(lineId, name.trim(), quantity, unitPrice)),
    );
  }
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    add();
  };

  return (
    <div className="space-y-2 border-t pt-3" role="group" aria-label="Custom item">
      <p className="text-sm font-medium">
        Custom item <span className="font-normal text-muted-foreground">(not on the price list, only for this bill)</span>
      </p>
      <div className="flex flex-wrap items-end gap-2">
        <div className="w-20 space-y-1.5">
          <Label htmlFor="custom-qty">Qty</Label>
          <Input
            id="custom-qty"
            inputMode="decimal"
            className="bg-white"
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            onKeyDown={onKeyDown}
          />
        </div>
        <div className="min-w-56 flex-1 space-y-1.5">
          <Label htmlFor="custom-name">Name</Label>
          <Input
            id="custom-name"
            className="bg-white"
            placeholder="What is it?"
            autoComplete="off"
            maxLength={100}
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={onKeyDown}
          />
        </div>
        <div className="w-28 space-y-1.5">
          <Label htmlFor="custom-price">Price (USD)</Label>
          <Input
            id="custom-price"
            inputMode="decimal"
            className="bg-white text-right"
            placeholder="0.00"
            autoComplete="off"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            onKeyDown={onKeyDown}
          />
        </div>
        <Button type="button" onClick={add} disabled={!name.trim() || !price.trim()}>
          <PlusIcon /> Add
        </Button>
      </div>
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">{children}</p>;
}

export type VisitInvoiceItem = {
  id: string;
  description: string;
  qty: number;
  unit_price: number;
  discount: number;
  line_total: number | null;
  /** When it was added (shown with `showDates`). */
  created_at?: string;
  /** Shown already, but not saved yet. */
  saving?: boolean;
};

/** A line as it will be once saved. */
function newLine(id: string, description: string, qty: number, unitPrice: number): VisitInvoiceItem {
  return { id, description, qty, unit_price: unitPrice, discount: 0, line_total: cents(qty * unitPrice), saving: true };
}

type LineChange = { add: VisitInvoiceItem } | { remove: string };

/** Puts a change on screen before it is saved. A line that has been saved meanwhile is not shown twice. */
function applyChange(lines: VisitInvoiceItem[], change: LineChange): VisitInvoiceItem[] {
  if ("remove" in change) return lines.filter((l) => l.id !== change.remove);
  return lines.some((l) => l.id === change.add.id) ? lines : [...lines, change.add];
}

const NOT_LOADED = {
  loading: "The price list is still loading. Try again in a moment.",
  failed: "The price list could not be loaded. Reload the page.",
};

export function BillEditor({
  visitId,
  readOnly,
  items: savedItems,
  catalog,
  catalogState = "ready",
  emptyText = "Nothing on the bill yet.",
  note,
  patient,
  allowCustom = false,
  quickServices = true,
  counterSale = false,
  petSpecies,
  reminders,
  showDates = false,
}: {
  visitId: string;
  readOnly: boolean;
  items: VisitInvoiceItem[];
  catalog: CatalogOption[];
  /** Set when the price list loads after the page. */
  catalogState?: "loading" | "ready" | "failed";
  emptyText?: string;
  /** Small line under the add form. */
  note?: string;
  /** Species and latest weight: services priced by weight (shower, neutering...) then show the patient's price. */
  patient?: PricingPatient;
  /** Reception's checkout: also offer a line with a typed name and price. */
  allowCustom?: boolean;
  /** One-click buttons for common services; off for a counter sale, where items are searched or scanned. */
  quickServices?: boolean;
  /** A bill without a visit: only products, grooming (shower, cut, nails), and deworming, tick and flea items can be added. */
  counterSale?: boolean;
  /** Counter sale: the pet's animal, so a cat is offered the cat shower and cut, and a dog the dog ones. */
  petSpecies?: string;
  /** Counter sale: the lines that can have a reminder (deworming, ticks and fleas), by line id. */
  reminders?: { today: string; lines: Record<string, LineReminderInfo> };
  /** Hospital stay: show the day each line was added. */
  showDates?: boolean;
}) {
  const { pending, run } = useBillAction();
  // The saved lines plus the changes still being saved, so a scanned item appears at once.
  const [items, showChange] = useOptimistic(savedItems, applyChange);
  useEffect(() => {
    setBillSaving(pending);
    return () => setBillSaving(false);
  }, [pending]);
  // What was typed or scanned into the item search.
  const [search, setSearch] = useState("");
  const [qty, setQty] = useState("1");
  // The line being changed, with what was typed.
  const [editing, setEditing] = useState<{ id: string; qty: string; discount: string } | null>(null);

  const total = cents(items.reduce((sum, i) => sum + (i.line_total ?? 0), 0));
  const discounts = cents(items.reduce((sum, i) => sum + i.discount, 0));
  const showDiscount = discounts > 0 || editing !== null;

  function saveLine() {
    if (!editing) return;
    const q = Number(editing.qty.replace(",", "."));
    const d = editing.discount.trim() === "" ? 0 : Number(editing.discount.replace(",", "."));
    if (!(q > 0)) {
      toast.error("Quantity must be more than 0.");
      return;
    }
    if (!(d >= 0)) {
      toast.error("The discount must be an amount, e.g. 5 or 2.50.");
      return;
    }
    run(() => updateInvoiceItem(visitId, editing.id, { qty: q, discount: d }), "Line changed.", () => setEditing(null));
  }
  // Weight bands are offered through the "Priced by weight" buttons, not as quick-add services.
  // What can be picked for this patient: dog-only items are not offered for a cat, and the other way round.
  const offered = useMemo(
    () => catalog.filter((c) => (!patient || fitsSpecies(c, patient.species)) && (!counterSale || !counterRefusal(c, petSpecies))),
    [catalog, patient, counterSale, petSpecies],
  );
  const services = offered.filter((c) => c.type === "service" && !c.priceGroup);
  const byWeight = useMemo(() => (patient ? weightPrices(catalog, patient) : []), [catalog, patient]);
  // Up to 30 items whose name has the text, or whose barcode starts with it; an exact barcode comes first.
  const matches = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return [];
    const exact = offered.filter((c) => c.barcode?.toLowerCase() === q);
    const rest = offered.filter(
      (c) => c.barcode?.toLowerCase() !== q && (c.name.toLowerCase().includes(q) || c.barcode?.toLowerCase().startsWith(q)),
    );
    return [...exact, ...rest].slice(0, 30);
  }, [offered, search]);

  /** Enter in the search (a barcode scanner sends one): adds the scanned item, or the only match. */
  function addFromSearch() {
    const q = search.trim().toLowerCase();
    if (!q) return;
    if (catalogState !== "ready") {
      toast.error(NOT_LOADED[catalogState]);
      return;
    }
    const byCode = catalog.find((c) => c.barcode?.toLowerCase() === q);
    const byName = offered.find((c) => c.name.toLowerCase() === q);
    const pick = byCode ?? byName ?? (matches.length === 1 ? matches[0] : undefined);
    if (pick) add(pick.id, Number(qty.replace(",", ".")));
    else toast.error(matches.length ? "Several items match: choose one from the list." : "No item on the price list matches.");
  }

  // A barcode scanner types like a keyboard. When the cursor is not in a text box, catch the
  // fast run of keys it sends (ending in Enter) anywhere on the page and add the scanned item.
  const scanRef = useRef({ catalog, catalogState, qty, add: (id: string, q: number) => add(id, q) });
  useEffect(() => {
    scanRef.current = { catalog, catalogState, qty, add: (id: string, q: number) => add(id, q) };
  });
  useEffect(() => {
    if (readOnly) return;
    let buffer = "";
    let last = 0;
    function onKeyDown(e: KeyboardEvent) {
      const t = e.target as HTMLElement | null;
      // Text boxes handle their own typing (the item box adds on Enter itself).
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      const now = Date.now();
      // Scanners send keys a few ms apart; a pause means a person is typing, so start again.
      if (now - last > 80) buffer = "";
      last = now;
      if (e.key === "Enter") {
        const code = buffer.trim().toLowerCase();
        buffer = "";
        if (code.length < 3) return;
        e.preventDefault();
        const { catalog: list, catalogState: state, qty: q, add: addItem } = scanRef.current;
        if (state !== "ready") {
          toast.error(NOT_LOADED[state]);
          return;
        }
        const item = list.find((c) => c.barcode?.toLowerCase() === code);
        if (item) addItem(item.id, Number(q.replace(",", ".")) || 1);
        else toast.error(`No item on the price list has the barcode ${code}.`);
        return;
      }
      if (e.key.length === 1) buffer += e.key;
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [readOnly]);

  function add(id: string, typed: number) {
    const item = catalog.find((c) => c.id === id);
    if (!item) {
      toast.error("Choose an item from the price list.");
      return;
    }
    // A scanned barcode finds any item of the price list.
    const refusal = counterSale ? counterRefusal(item, petSpecies) : null;
    if (refusal) {
      toast.error(`${item.name}: ${refusal}`);
      return;
    }
    // Pills dosed by weight (1 per 10 kg): the quantity comes from the weight unless one was typed.
    const byWeight = item.kgPerUnit && patient?.weightKg && typed === 1 ? unitsForWeight(item.kgPerUnit, patient.weightKg) : null;
    const quantity = byWeight ?? typed;
    if (!(quantity > 0)) {
      toast.error("Quantity must be more than 0.");
      return;
    }
    // Emptied now, not when saved, so the next scan can follow straight away.
    setSearch("");
    setQty("1");
    const lineId = crypto.randomUUID();
    run(
      () => addInvoiceItem(visitId, { catalogItemId: id, qty: quantity, lineId }),
      byWeight ? `${quantity} × ${item.name} added (${formatKg(patient!.weightKg!)}).` : undefined,
      undefined,
      () => showChange({ add: newLine(lineId, item.name, quantity, item.price) }),
    );
  }

  return (
    <div className="space-y-4">
      {items.length === 0 ? (
        <Empty>{emptyText}</Empty>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-xs text-muted-foreground">
              <th className="py-1.5 font-normal">Item</th>
              <th className="py-1.5 text-right font-normal">Qty</th>
              <th className="py-1.5 text-right font-normal">Price</th>
              {showDiscount && <th className="py-1.5 text-right font-normal">Discount</th>}
              <th className="py-1.5 text-right font-normal">Total</th>
              {!readOnly && <th className="w-16" />}
            </tr>
          </thead>
          <tbody className="divide-y">
            {items.map((i) =>
              editing?.id === i.id ? (
                <tr key={i.id} className="bg-zinc-50">
                  <td className="py-1.5 pr-2">{i.description}</td>
                  <td className="py-1 text-right">
                    <Input
                      aria-label="Quantity"
                      inputMode="decimal"
                      className="ml-auto h-7 w-16 bg-white text-right"
                      value={editing.qty}
                      onChange={(e) => setEditing({ ...editing, qty: e.target.value })}
                      onKeyDown={(e) => e.key === "Enter" && saveLine()}
                      autoFocus
                    />
                  </td>
                  <td className="py-1.5 text-right tabular-nums">{formatMoney(i.unit_price)}</td>
                  <td className="py-1 text-right">
                    <Input
                      aria-label="Discount in USD"
                      inputMode="decimal"
                      placeholder="0"
                      className="ml-auto h-7 w-20 bg-white text-right"
                      value={editing.discount}
                      onChange={(e) => setEditing({ ...editing, discount: e.target.value })}
                      onKeyDown={(e) => e.key === "Enter" && saveLine()}
                    />
                  </td>
                  <td className="py-1.5 text-right text-muted-foreground tabular-nums">
                    {formatMoney(
                      cents(Number(editing.qty.replace(",", ".")) * i.unit_price - Number(editing.discount.replace(",", ".") || 0)) || 0,
                    )}
                  </td>
                  <td className="text-right whitespace-nowrap">
                    <Button variant="ghost" size="icon-sm" aria-label="Save the line" title="Save" onClick={saveLine} disabled={pending}>
                      <CheckIcon />
                    </Button>
                    <Button variant="ghost" size="icon-sm" aria-label="Cancel" title="Cancel" onClick={() => setEditing(null)} disabled={pending}>
                      <XIcon />
                    </Button>
                  </td>
                </tr>
              ) : (
                <tr key={i.id} className={i.saving ? "text-muted-foreground" : undefined}>
                  <td className="py-1.5 pr-2">
                    {i.description}
                    {showDates && i.created_at && <span className="block text-xs text-muted-foreground">{formatDate(i.created_at)}</span>}
                    {reminders?.lines[i.id] && (
                      <LineReminder
                        {...reminders.lines[i.id]}
                        visitId={visitId}
                        itemId={i.id}
                        name={i.description}
                        today={reminders.today}
                        readOnly={readOnly}
                      />
                    )}
                  </td>
                  <td className="py-1.5 text-right tabular-nums">{i.qty}</td>
                  <td className="py-1.5 text-right tabular-nums">{formatMoney(i.unit_price)}</td>
                  {showDiscount && (
                    <td className="py-1.5 text-right tabular-nums">{i.discount > 0 ? `−${formatMoney(i.discount)}` : ""}</td>
                  )}
                  <td className="py-1.5 text-right tabular-nums">{formatMoney(i.line_total)}</td>
                  {!readOnly && (
                    <td className="text-right whitespace-nowrap">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Change quantity or discount of ${i.description}`}
                        title="Quantity or discount"
                        disabled={i.saving}
                        onClick={() => setEditing({ id: i.id, qty: String(i.qty), discount: i.discount > 0 ? String(i.discount) : "" })}
                      >
                        <PencilIcon />
                      </Button>
                      <RemoveButton label={`Remove ${i.description}`} disabled={!!i.saving}
                        onClick={() => run(() => removeInvoiceItem(visitId, i.id), undefined, undefined, () => showChange({ remove: i.id }))}
                      />
                    </td>
                  )}
                </tr>
              ),
            )}
          </tbody>
          <tfoot>
            {discounts > 0 && (
              <tr className="border-t text-muted-foreground">
                <td className="pt-2" colSpan={showDiscount ? 4 : 3}>
                  Discounts
                </td>
                <td className="pt-2 text-right tabular-nums">−{formatMoney(discounts)}</td>
                {!readOnly && <td />}
              </tr>
            )}
            <tr className={discounts > 0 ? "font-semibold" : "border-t font-semibold"}>
              <td className="py-2" colSpan={showDiscount ? 4 : 3}>
                Total
              </td>
              <td className="py-2 text-right tabular-nums">{formatMoney(total)}</td>
              {!readOnly && <td />}
            </tr>
          </tfoot>
        </table>
      )}

      {!readOnly && (
        <fieldset className="space-y-3 rounded-lg border bg-zinc-50/60 p-3">
          <legend className="px-1 text-sm font-medium">Add to the bill</legend>
          {patient && byWeight.length > 0 && <WeightPriced patient={patient} prices={byWeight} onAdd={(id) => add(id, 1)} />}
          {quickServices && services.length > 0 && (
            <div className="flex flex-wrap gap-2" role="group" aria-label="Quick add services">
              {services.slice(0, 6).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={(e) => e.detail < 2 && add(s.id, 1)} // a double click adds once
                  className="h-8 rounded-lg border bg-white px-3 text-sm hover:bg-zinc-50"
                >
                  + {s.name} <span className="text-muted-foreground">{formatMoney(s.price)}</span>
                </button>
              ))}
            </div>
          )}
          <div className="flex flex-wrap items-end gap-2">
            <div className="w-20 space-y-1.5">
              <Label htmlFor="bill-qty">Qty</Label>
              <Input id="bill-qty" type="number" min={0} step="any" className="bg-white" value={qty} onChange={(e) => setQty(e.target.value)} />
            </div>
            <div className="min-w-56 flex-1 space-y-1.5">
              <Label htmlFor="bill-item">Item</Label>
              <Input
                id="bill-item"
                className="bg-white"
                placeholder="Type a name or scan a barcode…"
                autoComplete="off"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addFromSearch();
                  }
                }}
              />
            </div>
          </div>
          {matches.length > 0 && (
            <ul className="max-h-72 divide-y overflow-y-auto rounded-lg border bg-white" aria-label="Matching items">
              {matches.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => add(c.id, Number(qty.replace(",", ".")))}
                    className="flex w-full items-center gap-3 px-3 py-1.5 text-left text-sm hover:bg-zinc-50"
                  >
                    <PlusIcon className="size-3.5 shrink-0 text-muted-foreground" />
                    <span className="flex-1">
                      {c.name}
                      <span className="ml-2 text-xs text-muted-foreground">{c.parasiteControl ? "Deworming, ticks & fleas" : ITEM_TYPE_LABEL[c.type]}</span>
                    </span>
                    <span className="tabular-nums">
                      {formatMoney(c.price)}
                      {c.unit ? <span className="text-muted-foreground"> / {c.unit}</span> : null}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {catalogState !== "ready" ? (
            <p className="text-sm text-muted-foreground">{NOT_LOADED[catalogState]}</p>
          ) : (
            search.trim() !== "" && matches.length === 0 && (
              <p className="text-sm text-muted-foreground">No item on the price list matches.{counterSale && ` ${COUNTER_ITEMS_ONLY}`}</p>
            )
          )}
          {note && <p className="text-xs text-muted-foreground">{note}</p>}
          {allowCustom && <CustomItem visitId={visitId} run={run} showLine={(add) => showChange({ add })} />}
        </fieldset>
      )}
    </div>
  );
}
