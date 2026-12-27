"use client";

import { PencilIcon, PlusIcon, SearchIcon } from "lucide-react";
import { memo, useCallback, useMemo, useState, useTransition } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { catalogItemSchema, catalogRow, type CatalogItemInput, type ItemType } from "@/lib/billing";
import { formatMoney } from "@/lib/format";
import { SELECT_CLASS } from "@/lib/utils";
import { ITEM_TYPE_LABEL } from "@/lib/vet";
import { bandRange } from "@/lib/weight-pricing";

import { saveCatalogItem, setCatalogItemActive, type CatalogResult } from "./actions";

export type CatalogRow = {
  id: string;
  name: string;
  type: ItemType;
  price: number;
  unit: string | null;
  vaccine_valid_days: number | null;
  active: boolean;
  barcode: string | null;
  /** "dog" or "cat"; null: for both. */
  species: string | null;
  /** Latest cost (what the clinic pays), or null when none was entered. */
  cost: number | null;
  /** Priced by weight: the service this item is a band of, and the band (over min_kg, up to max_kg). */
  price_group: string | null;
  min_kg: number | null;
  max_kg: number | null;
  /** Dosed by weight: one unit per this many kg. */
  kg_per_unit: number | null;
  /** Deworming, tick or flea treatment: shown as its own type. `type` still says how it is billed and reminded. */
  parasite_control: boolean;
};

/** The filter tabs: every item, one type, or the deworming, tick and flea items. */
type Tab = ItemType | "all" | "parasite";

const TYPES: ItemType[] = ["service", "vaccine", "medication", "product"];
/** Singular names for the type column and the form. */
const TYPE_NAME: Record<ItemType, string> = { service: "Service", vaccine: "Vaccine", medication: "Medication", product: "Product" };
const PARASITE_NAME = "Deworming, ticks & fleas";

/** Rows drawn at first and per "Show more": drawing all 2000 items made every click slow. */
const ROWS = 100;

/** Price list with a type filter, search, and add / edit / deactivate (admins and reception). */
export function CatalogTable({ items, onChange }: { items: CatalogRow[]; onChange: (row: CatalogRow) => void }) {
  const [tab, setTab] = useState<Tab>("all");
  const [query, setQuery] = useState("");
  const [showInactive, setShowInactive] = useState(false);
  const [limit, setLimit] = useState(ROWS);
  const [editing, setEditing] = useState<CatalogRow | "new" | null>(null);
  const [savingIds, setSavingIds] = useState<ReadonlySet<string>>(new Set());

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter(
      (i) =>
        (tab === "all" || tab === (i.parasite_control ? "parasite" : i.type)) &&
        (showInactive || i.active) &&
        (!q || i.name.toLowerCase().includes(q) || i.price_group?.toLowerCase().includes(q) || i.barcode?.toLowerCase() === q),
    );
  }, [items, tab, query, showInactive]);
  /** A new tab or search starts again from the first rows. */
  function choose(next: Tab) {
    setTab(next);
    setLimit(ROWS);
  }
  const inactiveCount = items.filter((i) => !i.active).length;

  /** Shows the change at once and saves it in the background; puts it back if saving fails. */
  const toggleActive = useCallback(
    async (item: CatalogRow) => {
      setSavingIds((ids) => new Set(ids).add(item.id));
      onChange({ ...item, active: !item.active });
      let error = "";
      try {
        const result = await setCatalogItemActive(item.id, !item.active);
        if ("error" in result) error = result.error;
      } catch {
        error = "The item could not be changed. Check the connection and try again.";
      }
      if (error) {
        onChange(item);
        toast.error(`${item.name}: ${error}`);
      } else {
        toast.success(item.active ? `${item.name} deactivated.` : `${item.name} is back on the price list.`);
      }
      setSavingIds((ids) => {
        const next = new Set(ids);
        next.delete(item.id);
        return next;
      });
    },
    [onChange],
  );

  const chip = (active: boolean) =>
    "h-8 rounded-lg border px-3 text-sm " + (active ? "border-primary bg-primary text-primary-foreground" : "bg-white hover:bg-zinc-50");

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Type">
          <button type="button" role="radio" aria-checked={tab === "all"} className={chip(tab === "all")} onClick={() => choose("all")}>
            All
          </button>
          {TYPES.map((t) => (
            <button key={t} type="button" role="radio" aria-checked={tab === t} className={chip(tab === t)} onClick={() => choose(t)}>
              {ITEM_TYPE_LABEL[t]}
            </button>
          ))}
          <button
            type="button"
            role="radio"
            aria-checked={tab === "parasite"}
            className={chip(tab === "parasite")}
            onClick={() => choose("parasite")}
          >
            {PARASITE_NAME}
          </button>
        </div>
        <div className="relative min-w-48 flex-1">
          <SearchIcon className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="bg-white pl-8" placeholder="Search by name or barcode" value={query} onChange={(e) => { setQuery(e.target.value); setLimit(ROWS); }} />
        </div>
        {inactiveCount > 0 && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} />
            Show deactivated ({inactiveCount})
          </label>
        )}
        <Button onClick={() => setEditing("new")}>
          <PlusIcon /> Add item
        </Button>
      </div>

      <div className="overflow-x-auto rounded-xl border bg-white">
        <table className="w-full text-sm whitespace-nowrap">
          <thead>
            <tr className="border-b text-left text-xs text-muted-foreground">
              <th className="px-4 py-2 font-medium">Name</th>
              <th className="px-4 py-2 font-medium">Type</th>
              <th className="px-4 py-2 text-right font-medium">Price</th>
              <th className="px-4 py-2 text-right font-medium">Cost</th>
              <th className="px-4 py-2 text-right font-medium">Margin</th>
              <th className="px-4 py-2 font-medium">Unit</th>
              <th className="px-4 py-2 font-medium">Valid for</th>
              <th className="w-48" />
            </tr>
          </thead>
          <tbody className="divide-y">
            {shown.slice(0, limit).map((i) => (
              <ItemRow key={i.id} item={i} saving={savingIds.has(i.id)} onEdit={setEditing} onToggle={toggleActive} />
            ))}
            {shown.length === 0 && (
              <tr>
                <td colSpan={8} className="px-4 py-6 text-center text-muted-foreground">
                  No items match.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {shown.length > limit && (
        <div className="flex items-center justify-center gap-3 text-sm text-muted-foreground">
          Showing {limit} of {shown.length}
          <Button variant="outline" size="sm" onClick={() => setLimit(limit + ROWS)}>
            Show more
          </Button>
        </div>
      )}

      {editing !== null && (
        <ItemDialog
          key={editing === "new" ? "new" : editing.id}
          item={editing === "new" ? null : editing}
          defaultType={tab === "all" ? "service" : tab === "parasite" ? "product" : tab}
          defaultParasiteControl={tab === "parasite"}
          onSaved={onChange}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

/** One line of the table. Memoized: opening the form or changing one item does not redraw the others. */
const ItemRow = memo(function ItemRow({
  item: i,
  saving,
  onEdit,
  onToggle,
}: {
  item: CatalogRow;
  /** Its activation is being saved. */
  saving: boolean;
  onEdit: (item: CatalogRow) => void;
  onToggle: (item: CatalogRow) => void;
}) {
  return (
    <tr className={i.active ? "" : "bg-zinc-50 text-muted-foreground"}>
      <td className="min-w-48 px-4 py-2 font-medium whitespace-normal">
        {i.name} {!i.active && <Badge variant="outline">Deactivated</Badge>}
        {i.barcode && <span className="block text-xs font-normal text-muted-foreground tabular-nums">{i.barcode}</span>}
      </td>
      <td className="px-4 py-2">
        {i.parasite_control ? PARASITE_NAME : TYPE_NAME[i.type]}
        {/* "Dogs and cats" only on treatments: most other products (leashes, food...) were never sorted by animal. */}
        {(i.species || i.parasite_control) && (
          <span className="text-muted-foreground">
            {" · "}
            {i.species === "dog" ? "Dogs only" : i.species === "cat" ? "Cats only" : "Dogs and cats"}
          </span>
        )}
        {i.price_group && (
          <span className="block text-xs text-muted-foreground">
            By weight: {i.price_group}, {bandRange({ minKg: i.min_kg, maxKg: i.max_kg })}
          </span>
        )}
        {i.kg_per_unit && (
          <span className="block text-xs text-muted-foreground">
            1 {i.unit || "unit"} per {Number(i.kg_per_unit)} kg
          </span>
        )}
      </td>
      <td className="px-4 py-2 text-right tabular-nums">{formatMoney(i.price)}</td>
      <td className="px-4 py-2 text-right tabular-nums">{i.cost === null ? "—" : formatMoney(i.cost)}</td>
      <td className={"px-4 py-2 text-right tabular-nums " + (i.cost !== null && i.cost > i.price ? "text-destructive" : "")}>
        {i.cost === null ? "—" : formatMoney(i.price - i.cost)}
      </td>
      <td className="px-4 py-2">{i.unit || "—"}</td>
      <td className="px-4 py-2">{i.vaccine_valid_days ? `${i.vaccine_valid_days} days` : "—"}</td>
      <td className="px-4 py-1.5 text-right whitespace-nowrap">
        <Button variant="ghost" size="sm" onClick={() => onEdit(i)}>
          <PencilIcon /> Edit
        </Button>
        <Button variant="ghost" size="sm" onClick={() => onToggle(i)} disabled={saving}>
          {i.active ? "Deactivate" : "Activate"}
        </Button>
      </td>
    </tr>
  );
});

/** Price minus cost, as the admin types them; empty until both are amounts. */
function marginText(price: string, cost: string): string {
  const p = Number(price.trim().replace(",", "."));
  const c = Number(cost.trim().replace(",", "."));
  if (!price.trim() || !cost.trim() || !Number.isFinite(p) || !Number.isFinite(c)) return "—";
  const m = p - c;
  return `${formatMoney(m)}${p > 0 ? ` (${Math.round((m / p) * 100)}%)` : ""}`;
}

function ItemDialog({
  item,
  defaultType,
  defaultParasiteControl,
  onSaved,
  onClose,
}: {
  item: CatalogRow | null;
  defaultType: ItemType;
  defaultParasiteControl: boolean;
  onSaved: (row: CatalogRow) => void;
  onClose: () => void;
}) {
  const [saving, startSaving] = useTransition();
  const [values, setValues] = useState<CatalogItemInput>({
    name: item?.name ?? "",
    barcode: item?.barcode ?? "",
    type: item?.type ?? defaultType,
    price: item ? item.price.toFixed(2) : "",
    cost: item?.cost != null ? item.cost.toFixed(2) : "",
    unit: item?.unit ?? "",
    species: item?.species === "dog" || item?.species === "cat" ? item.species : "",
    parasiteControl: item?.parasite_control ?? defaultParasiteControl,
    validDays: item?.vaccine_valid_days?.toString() ?? "",
    priceGroup: item?.price_group ?? "",
    minKg: item?.min_kg?.toString() ?? "",
    maxKg: item?.max_kg?.toString() ?? "",
    kgPerUnit: item?.kg_per_unit?.toString() ?? "",
  });
  const [byWeight, setByWeight] = useState(!!item?.price_group);
  const [error, setError] = useState<{ message: string; field?: string } | null>(null);

  function set<K extends keyof CatalogItemInput>(key: K, value: CatalogItemInput[K]) {
    setValues((v) => ({ ...v, [key]: value }));
    setError(null);
  }

  /** A deworming, tick or flea item keeps its own type underneath (Antikyste stays a vaccine for its reminders). */
  function chooseType(choice: ItemType | "parasite") {
    const own = item && item.type !== "service" ? item.type : "product";
    setValues((v) => ({ ...v, type: choice === "parasite" ? own : choice, parasiteControl: choice === "parasite" }));
    setError(null);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const input: CatalogItemInput = {
      ...values,
      validDays: values.type === "vaccine" ? values.validDays : "",
      ...(byWeight ? {} : { priceGroup: "", minKg: "", maxKg: "" }),
    };
    // The same check as on the server, so a mistake shows at once.
    const parsed = catalogItemSchema.safeParse(input);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      setError({ message: issue?.message ?? "Check the form.", field: issue?.path[0]?.toString() });
      return;
    }
    startSaving(async () => {
      let result: CatalogResult;
      try {
        result = await saveCatalogItem(item?.id ?? null, input);
      } catch {
        result = { error: "The item could not be saved. Check the connection and try again." };
      }
      if ("error" in result) {
        setError({ message: result.error, field: result.field });
        return;
      }
      onSaved({
        ...catalogRow(parsed.data),
        id: result.id,
        active: item?.active ?? true,
        cost: parsed.data.cost === "" ? (item?.cost ?? null) : Number(parsed.data.cost),
      });
      toast.success(item ? `${values.name} saved.` : `${values.name} added to the price list.`);
      onClose();
    });
  }

  const invalid = (field: string) => error?.field === field || undefined;

  return (
    <Dialog open onOpenChange={(next) => !next && !saving && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>{item ? `Edit ${item.name}` : "Add to the price list"}</DialogTitle>
            {item && <DialogDescription>A new price applies to items billed from now on.</DialogDescription>}
          </DialogHeader>

          <div className="space-y-1.5">
            <Label htmlFor="item-name">Name</Label>
            <Input id="item-name" autoFocus value={values.name} aria-invalid={invalid("name")} onChange={(e) => set("name", e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="item-barcode">Barcode (optional)</Label>
            <Input
              id="item-barcode"
              placeholder="Click here and scan, or type it"
              autoComplete="off"
              value={values.barcode}
              aria-invalid={invalid("barcode")}
              onChange={(e) => set("barcode", e.target.value)}
              // A scanner ends with Enter: that must not save the form yet.
              onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="item-type">Type</Label>
              <select
                id="item-type"
                className={SELECT_CLASS}
                value={values.parasiteControl ? "parasite" : values.type}
                onChange={(e) => chooseType(e.target.value as ItemType | "parasite")}
              >
                {TYPES.map((t) => (
                  <option key={t} value={t}>
                    {TYPE_NAME[t]}
                  </option>
                ))}
                <option value="parasite">{PARASITE_NAME}</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="item-price">Price (USD)</Label>
              <Input
                id="item-price"
                inputMode="decimal"
                className="text-right"
                value={values.price}
                aria-invalid={invalid("price")}
                onChange={(e) => set("price", e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="item-cost">Cost (USD)</Label>
              <Input
                id="item-cost"
                inputMode="decimal"
                className="text-right"
                placeholder={values.type === "service" ? "optional" : ""}
                value={values.cost}
                aria-invalid={invalid("cost")}
                onChange={(e) => set("cost", e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="item-margin">Profit per {values.unit.trim() || "unit"}</Label>
              <p id="item-margin" className="flex h-9 items-center justify-end px-3 text-sm tabular-nums text-muted-foreground">
                {marginText(values.price, values.cost)}
              </p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="item-species">For</Label>
              <select
                id="item-species"
                className={SELECT_CLASS}
                value={values.species}
                onChange={(e) => set("species", e.target.value as CatalogItemInput["species"])}
              >
                <option value="">Dogs and cats</option>
                <option value="dog">Dogs only</option>
                <option value="cat">Cats only</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="item-perkg">1 {values.unit.trim() || "unit"} per (kg)</Label>
              <Input
                id="item-perkg"
                inputMode="decimal"
                placeholder="any weight"
                value={values.kgPerUnit}
                aria-invalid={invalid("kgPerUnit")}
                onChange={(e) => set("kgPerUnit", e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="item-unit">Unit (optional)</Label>
              <Input id="item-unit" placeholder="dose, tablet, box…" value={values.unit} aria-invalid={invalid("unit")} onChange={(e) => set("unit", e.target.value)} />
            </div>
            {values.type === "vaccine" && (
              <div className="space-y-1.5">
                <Label htmlFor="item-days">Valid for (days)</Label>
                <Input
                  id="item-days"
                  inputMode="numeric"
                  placeholder="365"
                  value={values.validDays}
                  aria-invalid={invalid("validDays")}
                  onChange={(e) => set("validDays", e.target.value)}
                />
              </div>
            )}
          </div>
          <div className="space-y-3 rounded-lg border p-3">
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={byWeight} onChange={(e) => setByWeight(e.target.checked)} />
              Priced by weight (one band of a service, e.g. Neutering for dogs 10-20 kg)
            </label>
            {byWeight && (
              <>
                <div className="grid grid-cols-3 gap-3">
                  <div className="col-span-3 space-y-1.5">
                    <Label htmlFor="item-group">Service</Label>
                    <Input
                      id="item-group"
                      placeholder="Neutering"
                      value={values.priceGroup}
                      aria-invalid={invalid("priceGroup")}
                      onChange={(e) => set("priceGroup", e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="item-min">Over (kg)</Label>
                    <Input
                      id="item-min"
                      inputMode="decimal"
                      placeholder="none"
                      value={values.minKg}
                      aria-invalid={invalid("minKg")}
                      onChange={(e) => set("minKg", e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="item-max">Up to (kg)</Label>
                    <Input
                      id="item-max"
                      inputMode="decimal"
                      placeholder="none"
                      value={values.maxKg}
                      aria-invalid={invalid("maxKg")}
                      onChange={(e) => set("maxKg", e.target.value)}
                    />
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  Give every band of a service the same service name. The bill picks the band that fits the patient&apos;s
                  latest weight: over the first number and up to the second (leave one empty for &quot;up to 10 kg&quot; or
                  &quot;over 30 kg&quot;, both empty for one price at any weight, e.g. for cats). Set &quot;For&quot; to dogs or cats.
                </p>
              </>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            The cost is what the clinic pays for one {values.unit.trim() || "unit"}. A new cost counts for items billed from
            now on.
            {values.type === "vaccine" && " The next due date of a dose is the date given plus the valid days."}
          </p>

          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error.message}
            </p>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving…" : item ? "Save" : "Add"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
