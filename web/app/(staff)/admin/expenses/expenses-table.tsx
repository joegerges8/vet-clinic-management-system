"use client";

import { PencilIcon, PlusIcon, RepeatIcon, Trash2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cents } from "@/lib/billing";
import {
  EXPENSE_CATEGORIES,
  EXPENSE_CATEGORY_LABEL,
  MONTHLY_BY_DEFAULT,
  STAFF_ROLE_LABEL,
  STAFF_ROLES,
  type StaffRole,
  type ExpenseCategory,
  type ExpenseInput,
} from "@/lib/expenses";
import { formatDate, formatMoney } from "@/lib/format";
import { SELECT_CLASS } from "@/lib/utils";

import { addStaffMember, deleteExpense, paySalaries, saveExpense, stopMonthly } from "./actions";

export type StaffMember = {
  id: string;
  name: string;
  role: string;
  /** The amount paid last time, filled in the next time salaries are paid. */
  monthly_salary: number | null;
  active: boolean;
};

const roleLabel = (role: string) => STAFF_ROLE_LABEL[role as StaffRole] ?? role;

export type ExpenseRow = {
  id: string;
  spent_on: string;
  category: string;
  description: string | null;
  amount: number;
  staff_member_id: string | null;
  recurring_expense_id: string | null;
  /** Entered by reception on its daily expenses page. */
  at_reception: boolean;
};

/** An expense that comes back on the 1st of every month. */
export type MonthlyExpense = {
  id: string;
  category: string;
  description: string | null;
  amount: number;
  staff_member_id: string | null;
};

const label = (category: string) => EXPENSE_CATEGORY_LABEL[category as ExpenseCategory] ?? category;

/** One month's expenses: totals by kind, the list, and add / edit / delete. */
export function ExpensesTable({
  expenses,
  staff,
  monthly,
  defaultDate,
  maxDate,
}: {
  expenses: ExpenseRow[];
  staff: StaffMember[];
  monthly: MonthlyExpense[];
  defaultDate: string;
  maxDate: string;
}) {
  const router = useRouter();
  const nameOf = new Map(staff.map((s) => [s.id, s.name]));
  const runningIds = new Set(monthly.map((m) => m.id));
  const isMonthly = (e: ExpenseRow) => e.recurring_expense_id !== null && runningIds.has(e.recurring_expense_id);
  /** People with a salary in this month: not ticked again when paying salaries. */
  const paidIds = new Set(
    expenses.filter((e) => e.category === "salaries" && e.staff_member_id).map((e) => e.staff_member_id as string),
  );
  const monthlyTotal = cents(monthly.reduce((sum, m) => sum + m.amount, 0));
  /** "Staff salaries · Vera" for a salary, else the kind. */
  const kind = (e: { category: string; staff_member_id: string | null }) =>
    e.staff_member_id && nameOf.has(e.staff_member_id)
      ? `${label(e.category)} · ${nameOf.get(e.staff_member_id)}`
      : label(e.category);
  const [editing, setEditing] = useState<ExpenseRow | "new" | null>(null);
  const [pending, startTransition] = useTransition();

  const total = cents(expenses.reduce((sum, e) => sum + e.amount, 0));
  const byCategory = EXPENSE_CATEGORIES.map((c) => ({
    category: c,
    amount: cents(expenses.filter((e) => e.category === c).reduce((sum, e) => sum + e.amount, 0)),
  })).filter((c) => c.amount > 0);

  function remove(e: ExpenseRow) {
    const note = isMonthly(e)
      ? "\n\nOnly this month's is deleted: it comes back on the 1st of next month. To end it, use Stop under \"Repeats every month\"."
      : "";
    if (!confirm(`Delete ${kind(e)} of ${formatMoney(e.amount)} (${formatDate(e.spent_on)})?${note}`)) return;
    startTransition(async () => {
      const result = await deleteExpense(e.id);
      if ("error" in result) {
        toast.error(result.error);
        return;
      }
      toast.success("Expense deleted.");
      router.refresh();
    });
  }

  function stop(m: MonthlyExpense) {
    if (
      !confirm(
        `Stop ${kind(m)} (${formatMoney(m.amount)} a month)?\n\nThe months already added stay; it is not added again from next month.`,
      )
    )
      return;
    startTransition(async () => {
      const result = await stopMonthly(m.id);
      if ("error" in result) {
        toast.error(result.error);
        return;
      }
      toast.success("Stopped. It will not be added next month.");
      router.refresh();
    });
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-[1fr_2fr]">
        <div className="rounded-xl border bg-white p-4">
          <p className="text-xs text-muted-foreground">Total this month</p>
          <p className="mt-1 text-2xl font-bold tabular-nums">{formatMoney(total)}</p>
          <p className="text-xs text-muted-foreground">
            {expenses.length} expense{expenses.length === 1 ? "" : "s"}
          </p>
        </div>
        <div className="rounded-xl border bg-white p-4">
          <p className="mb-2 text-xs text-muted-foreground">By kind</p>
          {byCategory.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nothing yet.</p>
          ) : (
            <ul className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
              {byCategory.map((c) => (
                <li key={c.category} className="flex justify-between gap-3">
                  <span>{EXPENSE_CATEGORY_LABEL[c.category]}</span>
                  <span className="tabular-nums">{formatMoney(c.amount)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="rounded-xl border bg-white p-4">
        <div className="mb-2 flex items-baseline justify-between gap-3">
          <p className="text-xs text-muted-foreground">
            Repeats every month · added on the 1st with the same amount until you edit or stop it
          </p>
          {monthly.length > 0 && <p className="text-sm font-semibold tabular-nums">{formatMoney(monthlyTotal)} a month</p>}
        </div>
        {monthly.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nothing yet. Tick &quot;Repeat every month&quot; when adding rent, salaries or a bill.
          </p>
        ) : (
          <ul className="grid gap-x-6 gap-y-0.5 text-sm sm:grid-cols-2">
            {monthly.map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-3">
                <span className="truncate">{kind(m)}</span>
                <span className="flex items-center gap-1">
                  <span className="tabular-nums">{formatMoney(m.amount)}</span>
                  <Button variant="ghost" size="sm" className="h-7 text-muted-foreground" onClick={() => stop(m)} disabled={pending}>
                    Stop
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="flex justify-end">
        <Button onClick={() => setEditing("new")}>
          <PlusIcon /> Add expense
        </Button>
      </div>

      <div className="overflow-x-auto rounded-xl border bg-white">
        <table className="w-full text-sm whitespace-nowrap">
          <thead>
            <tr className="border-b text-left text-xs text-muted-foreground">
              <th className="px-4 py-2 font-medium">Date</th>
              <th className="px-4 py-2 font-medium">Kind</th>
              <th className="px-4 py-2 font-medium">Note</th>
              <th className="px-4 py-2 text-right font-medium">Amount</th>
              <th className="w-44" />
            </tr>
          </thead>
          <tbody className="divide-y">
            {expenses.map((e) => (
              <tr key={e.id}>
                <td className="px-4 py-2">{formatDate(e.spent_on)}</td>
                <td className="px-4 py-2 font-medium">
                  {kind(e)}
                  {isMonthly(e) && (
                    <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-normal text-primary">
                      <RepeatIcon className="size-3" /> Monthly
                    </span>
                  )}
                  {e.at_reception && (
                    <span className="ml-2 rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-normal text-zinc-700">Reception</span>
                  )}
                </td>
                <td className="max-w-72 truncate px-4 py-2 text-muted-foreground">{e.description || "—"}</td>
                <td className="px-4 py-2 text-right tabular-nums">{formatMoney(e.amount)}</td>
                <td className="px-4 py-1.5 text-right">
                  <Button variant="ghost" size="sm" onClick={() => setEditing(e)} disabled={pending}>
                    <PencilIcon /> Edit
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => remove(e)} disabled={pending} aria-label="Delete">
                    <Trash2Icon />
                  </Button>
                </td>
              </tr>
            ))}
            {expenses.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-muted-foreground">
                  No expenses this month.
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
          repeating={editing !== "new" && isMonthly(editing)}
          paidIds={paidIds}
          staff={staff}
          defaultDate={defaultDate}
          maxDate={maxDate}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function ExpenseDialog({
  expense,
  repeating,
  paidIds,
  staff,
  defaultDate,
  maxDate,
  onClose,
}: {
  expense: ExpenseRow | null;
  /** The expense being edited comes back every month. */
  repeating: boolean;
  /** People already paid a salary in the month shown. */
  paidIds: Set<string>;
  staff: StaffMember[];
  defaultDate: string;
  maxDate: string;
  onClose: () => void;
}) {
  const router = useRouter();
  const [saving, startSaving] = useTransition();
  const [values, setValues] = useState<ExpenseInput>({
    spentOn: expense?.spent_on ?? defaultDate,
    category: (expense?.category as ExpenseCategory) ?? "electricity",
    description: expense?.description ?? "",
    staffMemberId: expense?.staff_member_id ?? "",
    amount: expense ? expense.amount.toFixed(2) : "",
    repeat: expense ? repeating : MONTHLY_BY_DEFAULT.includes("electricity"),
  });
  // Paying salaries (a new expense of kind "Staff salaries"): one line per person on the payroll.
  const payroll = staff.filter((s) => s.active);
  const [salaries, setSalaries] = useState<Record<string, { paid: boolean; amount: string }>>(() =>
    Object.fromEntries(
      payroll.map((s) => [
        s.id,
        {
          paid: !paidIds.has(s.id),
          amount: s.monthly_salary?.toFixed(2) ?? "",
        },
      ]),
    ),
  );
  const payingSalaries = !expense && values.category === "salaries";
  // Someone just added from this dialog has no line yet: ticked, amount empty.
  const lineOf = (all: typeof salaries, id: string) => all[id] ?? { paid: true, amount: "" };
  const salaryTotal = payroll.reduce((sum, s) => {
    const line = lineOf(salaries, s.id);
    const n = Number(line?.amount.replace(",", "."));
    return line?.paid && Number.isFinite(n) ? sum + n : sum;
  }, 0);

  function setSalary(id: string, change: Partial<{ paid: boolean; amount: string }>) {
    setSalaries((all) => ({ ...all, [id]: { ...lineOf(all, id), ...change } }));
    setError(null);
  }
  const [error, setError] = useState<{
    message: string;
    field?: string;
  } | null>(null);

  function set<K extends keyof ExpenseInput>(key: K, value: ExpenseInput[K]) {
    setValues((v) => ({ ...v, [key]: value }));
    setError(null);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    startSaving(async () => {
      if (payingSalaries) {
        const paid = await paySalaries({
          spentOn: values.spentOn,
          description: values.description,
          repeat: values.repeat,
          lines: payroll
            .filter((s) => lineOf(salaries, s.id).paid)
            .map((s) => ({
              staffMemberId: s.id,
              amount: lineOf(salaries, s.id).amount,
            })),
        });
        if ("error" in paid) {
          setError({ message: paid.error });
          return;
        }
        toast.success(`${paid.count} salar${paid.count === 1 ? "y" : "ies"} added.`);
        onClose();
        router.refresh();
        return;
      }
      const result = await saveExpense(expense?.id ?? null, values);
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
      <DialogContent className={payingSalaries ? "sm:max-w-lg" : "sm:max-w-md"}>
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>{expense ? "Edit expense" : payingSalaries ? "Pay salaries" : "Add an expense"}</DialogTitle>
            <DialogDescription>It counts against the net profit of the month of its date.</DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="expense-category">Kind</Label>
              <select
                id="expense-category"
                className={SELECT_CLASS}
                value={values.category}
                onChange={(e) => {
                  const category = e.target.value as ExpenseCategory;
                  set("category", category);
                  // A new expense: rent, salaries and bills usually repeat, supplies and repairs do not.
                  if (!expense) set("repeat", MONTHLY_BY_DEFAULT.includes(category));
                }}
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {EXPENSE_CATEGORY_LABEL[c]}
                  </option>
                ))}
              </select>
            </div>
            {!payingSalaries && (
              <div className="space-y-1.5">
                <Label htmlFor="expense-amount">Amount (USD)</Label>
                <Input
                  id="expense-amount"
                  autoFocus
                  inputMode="decimal"
                  className="text-right"
                  value={values.amount}
                  aria-invalid={invalid("amount")}
                  onChange={(e) => set("amount", e.target.value)}
                />
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="expense-date">Date</Label>
              <Input
                id="expense-date"
                type="date"
                max={maxDate}
                value={values.spentOn}
                aria-invalid={invalid("spentOn")}
                onChange={(e) => set("spentOn", e.target.value)}
              />
            </div>
            {!payingSalaries && values.category === "salaries" && (
              <div className="space-y-1.5">
                <Label htmlFor="expense-staff">Paid to</Label>
                <select
                  id="expense-staff"
                  className={SELECT_CLASS}
                  value={values.staffMemberId}
                  onChange={(e) => set("staffMemberId", e.target.value)}
                >
                  <option value="">No one in particular</option>
                  {staff
                    .filter((s) => s.active || s.id === values.staffMemberId)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({roleLabel(s.role)})
                      </option>
                    ))}
                </select>
              </div>
            )}
          </div>

          {payingSalaries && (
            <div className="space-y-2">
              {payroll.length === 0 ? (
                <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">
                  No one is on the payroll yet. Add a person below.
                </p>
              ) : (
                <>
                  <p className="text-xs text-muted-foreground">
                    Tick who you are paying and change any amount. Each person is saved as their own expense.
                  </p>
                  <ul className="divide-y rounded-lg border">
                    {payroll.map((s) => {
                      const line = lineOf(salaries, s.id);
                      return (
                        <li key={s.id} className="flex items-center gap-3 px-3 py-2">
                          <input
                            type="checkbox"
                            id={`pay-${s.id}`}
                            checked={line.paid}
                            onChange={(e) => setSalary(s.id, { paid: e.target.checked })}
                          />
                          <label htmlFor={`pay-${s.id}`} className="min-w-0 flex-1 text-sm">
                            <span className="font-medium">{s.name}</span>{" "}
                            <span className="text-muted-foreground">· {roleLabel(s.role)}</span>
                            {paidIds.has(s.id) && (
                              <span className="ml-1 text-xs text-amber-700">· already paid this month</span>
                            )}
                          </label>
                          <Input
                            aria-label={`Salary of ${s.name}`}
                            inputMode="decimal"
                            placeholder="Amount"
                            className="h-8 w-32 text-right"
                            value={line.amount}
                            disabled={!line.paid}
                            onChange={(e) => setSalary(s.id, { amount: e.target.value })}
                          />
                        </li>
                      );
                    })}
                  </ul>
                  <p className="flex justify-between px-3 text-sm font-semibold">
                    <span>Total</span>
                    <span className="tabular-nums">{formatMoney(salaryTotal)}</span>
                  </p>
                </>
              )}
              <AddPerson />
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="expense-note">Note (optional)</Label>
            <Input
              id="expense-note"
              placeholder="e.g. EDL bill for November, salary of Rana"
              value={values.description}
              aria-invalid={invalid("description")}
              onChange={(e) => set("description", e.target.value)}
            />
          </div>

          <label className="flex items-start gap-2 rounded-lg border bg-zinc-50 px-3 py-2 text-sm">
            <input
              type="checkbox"
              className="mt-0.5"
              checked={values.repeat}
              onChange={(e) => set("repeat", e.target.checked)}
            />
            <span>
              <span className="font-medium">Repeat every month</span>
              <span className="block text-xs text-muted-foreground">
                {expense && repeating
                  ? "Your changes carry on into the coming months. Untick to stop it after this month."
                  : payingSalaries
                    ? "Each salary is added again on the 1st of every month, same amount, until you edit or stop it."
                    : "Added again on the 1st of every month, same amount, until you edit or stop it."}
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
              {saving ? "Saving…" : expense ? "Save" : payingSalaries ? "Add salaries" : "Add"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** A new person to pay (a new hire), added from the Pay salaries dialog. */
function AddPerson() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [role, setRole] = useState<StaffRole>("assistant");
  const [error, setError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();

  if (!open) {
    return (
      <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(true)}>
        <PlusIcon /> Add a person
      </Button>
    );
  }

  function add() {
    startSaving(async () => {
      const result = await addStaffMember({ name, role });
      if ("error" in result) {
        setError(result.error);
        return;
      }
      toast.success(`${name.trim()} added.`);
      setName("");
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <div className="space-y-1.5 rounded-lg border border-dashed p-3">
      <div className="flex gap-2">
        <Input
          aria-label="Name"
          placeholder="Name"
          autoFocus
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setError(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
        />
        <select
          aria-label="Job"
          className={SELECT_CLASS + " w-36"}
          value={role}
          onChange={(e) => setRole(e.target.value as StaffRole)}
        >
          {STAFF_ROLES.map((r) => (
            <option key={r} value={r}>
              {STAFF_ROLE_LABEL[r]}
            </option>
          ))}
        </select>
        <Button type="button" onClick={add} disabled={saving}>
          {saving ? "Adding…" : "Add"}
        </Button>
        <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={saving}>
          Cancel
        </Button>
      </div>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
