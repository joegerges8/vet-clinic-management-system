"use client";

import { PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cents } from "@/lib/billing";
import type { DailyExpenseInput } from "@/lib/expenses";
import { formatMoney } from "@/lib/format";

import { deleteDailyExpense, saveDailyExpense } from "./actions";

type Row = {
  id: string;
  description: string | null;
  amount: number;
  from_cash_box: boolean;
  /** Set when the admin made it a monthly expense: then only the admin changes it. */
  recurring_expense_id: string | null;
};

/** One day's expenses entered at reception, with add, edit and delete on the day itself. */
export function DailyExpenses({ expenses, editable }: { expenses: Row[]; editable: boolean }) {
  const router = useRouter();
  const [editing, setEditing] = useState<Row | "new" | null>(null);
  const [pending, startTransition] = useTransition();
  const total = cents(expenses.reduce((sum, e) => sum + e.amount, 0));
  const fromBox = cents(expenses.filter((e) => e.from_cash_box).reduce((sum, e) => sum + e.amount, 0));

  function remove(e: Row) {
    if (!confirm(`Delete ${e.description || "this expense"}, ${formatMoney(e.amount)}?`)) return;
    startTransition(async () => {
      const result = await deleteDailyExpense(e.id);
      if ("error" in result) {
        toast.error(result.error);
        return;
      }
      toast.success("Expense deleted.");
      router.refresh();
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <p className="text-sm text-muted-foreground">
          Total <span className="ml-1 text-lg font-bold text-foreground tabular-nums">{formatMoney(total)}</span>
        </p>
        <p className="text-sm text-muted-foreground">
          From the cash box <span className="ml-1 text-lg font-bold text-foreground tabular-nums">{formatMoney(fromBox)}</span>
        </p>
        {editable && (
          <Button className="ml-auto" onClick={() => setEditing("new")}>
            <PlusIcon /> Add expense
          </Button>
        )}
      </div>

      <div className="overflow-x-auto rounded-xl border bg-white">
        <table className="w-full text-sm whitespace-nowrap">
          <thead>
            <tr className="border-b text-left text-xs text-muted-foreground">
              <th className="px-4 py-2 font-medium">Expense</th>
              <th className="px-4 py-2 font-medium">Paid from</th>
              <th className="px-4 py-2 text-right font-medium">Amount</th>
              {editable && <th className="w-44" />}
            </tr>
          </thead>
          <tbody className="divide-y">
            {expenses.map((e) => (
              <tr key={e.id}>
                <td className="max-w-80 truncate px-4 py-2 font-medium" title={e.description ?? undefined}>
                  {e.description || "—"}
                </td>
                <td className="px-4 py-2">{e.from_cash_box ? "Cash box" : "Not the cash box"}</td>
                <td className="px-4 py-2 text-right tabular-nums">{formatMoney(e.amount)}</td>
                {editable && (
                  <td className="px-4 py-1.5 text-right">
                    {!e.recurring_expense_id && (
                      <>
                        <Button variant="ghost" size="sm" onClick={() => setEditing(e)} disabled={pending}>
                          <PencilIcon /> Edit
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => remove(e)} disabled={pending} aria-label="Delete">
                          <Trash2Icon />
                        </Button>
                      </>
                    )}
                  </td>
                )}
              </tr>
            ))}
            {expenses.length === 0 && (
              <tr>
                <td colSpan={editable ? 4 : 3} className="px-4 py-6 text-center text-muted-foreground">
                  No expenses on this day.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {editing !== null && (
        <ExpenseDialog
          key={editing === "new" ? "new" : editing.id}
          expense={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function ExpenseDialog({ expense, onClose }: { expense: Row | null; onClose: () => void }) {
  const router = useRouter();
  const [saving, startSaving] = useTransition();
  const [error, setError] = useState<{ message: string; field?: string } | null>(null);
  const [values, setValues] = useState<DailyExpenseInput>({
    description: expense?.description ?? "",
    amount: expense ? expense.amount.toFixed(2) : "",
    fromCashBox: expense?.from_cash_box ?? true,
  });

  function set<K extends keyof DailyExpenseInput>(key: K, value: DailyExpenseInput[K]) {
    setValues((v) => ({ ...v, [key]: value }));
    setError(null);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    startSaving(async () => {
      const result = await saveDailyExpense(expense?.id ?? null, values);
      if ("error" in result) {
        setError({ message: result.error, field: result.field });
        return;
      }
      toast.success(expense ? "Expense saved." : "Expense added.");
      onClose();
      router.refresh();
    });
  }

  const invalid = (field: string) => error?.field === field || undefined;

  return (
    <Dialog open onOpenChange={(next) => !next && !saving && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>{expense ? "Edit expense" : "Add an expense"}</DialogTitle>
            <DialogDescription>It is dated today and also shows in the administrator&apos;s expenses.</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="daily-note">What is it for?</Label>
            <Input
              id="daily-note"
              autoFocus
              maxLength={200}
              placeholder="e.g. Food supplier, 10 bags"
              value={values.description}
              aria-invalid={invalid("description")}
              onChange={(e) => set("description", e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="daily-amount">Amount (USD)</Label>
            <Input
              id="daily-amount"
              inputMode="decimal"
              autoComplete="off"
              className="text-right"
              value={values.amount}
              aria-invalid={invalid("amount")}
              onChange={(e) => set("amount", e.target.value)}
            />
          </div>
          <label className="flex items-start gap-2 rounded-lg border bg-zinc-50 px-3 py-2 text-sm">
            <input
              type="checkbox"
              className="mt-0.5"
              checked={values.fromCashBox}
              onChange={(e) => set("fromCashBox", e.target.checked)}
            />
            <span>
              <span className="font-medium">Paid with cash from the box</span>
              <span className="block text-xs text-muted-foreground">
                Taken off the cash that should be in the box. Untick if it was paid another way.
              </span>
            </span>
          </label>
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
              {saving ? "Saving…" : expense ? "Save" : "Add"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
