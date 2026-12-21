"use client";

import { PlusIcon, Trash2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { addInvoiceItem, removeInvoiceItem, type BillResult } from "@/app/bill-actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatMoney } from "@/lib/format";
import { SELECT_CLASS } from "@/lib/utils";
import { ITEM_TYPE_LABEL, type CatalogOption } from "@/lib/vet";

/**
 * A visit's bill: its lines, the total, and a form to add price-list items or remove lines.
 * Used by the vet (Billing tab) and by reception (Bill page) until the visit is closed.
 */

/** Runs a bill action, then reloads the page's data; errors show as a toast. */
function useBillAction() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  function run(action: () => Promise<BillResult>, success?: string, onDone?: () => void) {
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

export type VisitInvoiceItem = {
  id: string;
  description: string;
  qty: number;
  unit_price: number;
  discount: number;
  line_total: number | null;
};

export function BillEditor({
  visitId,
  readOnly,
  items,
  catalog,
  emptyText = "Nothing on the bill yet.",
  note,
}: {
  visitId: string;
  readOnly: boolean;
  items: VisitInvoiceItem[];
  catalog: CatalogOption[];
  emptyText?: string;
  /** Small line under the add form. */
  note?: string;
}) {
  const { pending, run } = useBillAction();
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
        <Empty>{emptyText}</Empty>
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
          {note && <p className="text-xs text-muted-foreground">{note}</p>}
        </fieldset>
      )}
    </div>
  );
}
