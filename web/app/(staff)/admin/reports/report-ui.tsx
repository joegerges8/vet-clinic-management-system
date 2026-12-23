import { TriangleAlert } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { PAYMENT_METHOD_LABEL } from "@/lib/billing";
import { EXPENSE_CATEGORY_LABEL, type ExpenseCategory } from "@/lib/expenses";
import { formatDate, formatMoney } from "@/lib/format";
import type { Report } from "@/lib/reports";
import { ITEM_TYPE_LABEL } from "@/lib/vet";

export const iconLink = "inline-flex size-8 items-center justify-center rounded-lg border bg-white hover:bg-zinc-50";

const TYPE_NAME = {
  service: "Service",
  vaccine: "Vaccine",
  medication: "Medication",
  product: "Product",
  other: "Other",
};

export function Stat({
  label,
  value,
  note,
  tone = "plain",
}: {
  label: string;
  value: string;
  note?: string;
  tone?: "plain" | "good" | "bad" | "warn";
}) {
  const box = {
    plain: "bg-card",
    good: "border-emerald-200 bg-emerald-50",
    bad: "border-red-200 bg-red-50",
    warn: "border-red-200 bg-red-50",
  }[tone];
  const text = {
    plain: "",
    good: "text-emerald-700",
    bad: "text-red-700",
    warn: "",
  }[tone];
  return (
    <div className={`rounded-xl border p-4 ${box}`}>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={`mt-1 text-[1.375rem] leading-[1.1] font-bold tracking-[-0.02em] tabular-nums ${text}`}>{value}</dd>
      {note && <dd className="mt-0.5 text-xs text-muted-foreground">{note}</dd>}
    </div>
  );
}

export function Panel({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="overflow-x-auto rounded-xl border bg-white">
      <div className="border-b px-4 py-3">
        <h3 className="font-medium tracking-[-0.01em]">{title}</h3>
        {note && <p className="text-xs text-muted-foreground">{note}</p>}
      </div>
      {children}
    </section>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="px-4 py-6 text-center text-sm text-muted-foreground">{children}</p>;
}

const th = "px-4 py-2 font-medium";
const td = "px-4 py-2";
const num = "px-4 py-2 text-right tabular-nums";

/** Billed − cost of items = gross profit; − expenses = net profit, as a statement. */
export function ProfitStatement({ report, expensesNote }: { report: Report; expensesNote: string }) {
  const t = report.totals;
  const rows: {
    label: string;
    value: number;
    strong?: boolean;
    sub?: boolean;
    minus?: boolean;
  }[] = [
    { label: "Billed (after discounts)", value: t.billed },
    ...report.byType.map((b) => ({
      label: ITEM_TYPE_LABEL[b.type as keyof typeof ITEM_TYPE_LABEL] ?? "Other items",
      value: b.billed,
      sub: true,
    })),
    { label: "Cost of items sold", value: t.itemCosts, minus: true },
    { label: "Gross profit", value: t.grossProfit, strong: true },
    { label: `Expenses (${expensesNote})`, value: t.expenses, minus: true },
    { label: "Net profit", value: t.netProfit, strong: true },
  ];
  return (
    <Panel title="Profit" note="Sales count on the day of the visit; cancelled visits are left out.">
      <table className="w-full text-sm">
        <tbody className="divide-y">
          {rows.map((r) => (
            <tr key={r.label} className={r.strong ? "bg-muted/30 font-semibold" : ""}>
              <td className={`${td} ${r.sub ? "pl-8 text-muted-foreground" : ""}`}>{r.label}</td>
              <td
                className={`${num} ${r.sub ? "text-muted-foreground" : ""} ${
                  r.label === "Net profit" ? (r.value >= 0 ? "text-emerald-700" : "text-red-700") : ""
                }`}
              >
                {r.minus ? "− " : ""}
                {formatMoney(r.value)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {t.billed > 0 && (
        <p className="border-t px-4 py-2 text-xs text-muted-foreground">
          Margin on items: {Math.round((t.grossProfit / t.billed) * 100)}% · Discounts given: {formatMoney(t.discounts)}
        </p>
      )}
      {t.linesWithoutCost > 0 && <MissingCosts count={t.linesWithoutCost} />}
    </Panel>
  );
}

export function MissingCosts({ count }: { count: number }) {
  return (
    <p className="flex items-center gap-1.5 border-t px-4 py-2 text-xs text-amber-700">
      <TriangleAlert size={13} className="shrink-0" />
      {count} vaccine, medication or product line
      {count === 1 ? " has" : "s have"} no cost yet, so the profit shows higher than it is.{" "}
      <Link href="/admin/catalog" className="underline">
        Enter costs
      </Link>
    </p>
  );
}

/** What was sold: quantity, billed, cost and profit per item. */
export function ItemsSold({ items }: { items: Report["items"] }) {
  return (
    <Panel title="Items sold" note="Services, vaccines, medications and products on the bills, most billed first.">
      {items.length === 0 ? (
        <Empty>Nothing billed.</Empty>
      ) : (
        <table className="w-full text-sm whitespace-nowrap">
          <thead>
            <tr className="border-b text-left text-xs text-muted-foreground">
              <th className={th}>Item</th>
              <th className={th}>Type</th>
              <th className={`${th} text-right`}>Qty</th>
              <th className={`${th} text-right`}>Discounts</th>
              <th className={`${th} text-right`}>Billed</th>
              <th className={`${th} text-right`}>Cost</th>
              <th className={`${th} text-right`}>Profit</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {items.map((i) => (
              <tr key={i.key}>
                <td className={`${td} font-medium`}>{i.name}</td>
                <td className={td}>{TYPE_NAME[i.type]}</td>
                <td className={num}>{i.qty.toLocaleString("en-US")}</td>
                <td className={`${num} text-muted-foreground`}>{i.discount ? formatMoney(i.discount) : "—"}</td>
                <td className={num}>{formatMoney(i.billed)}</td>
                <td className={num}>
                  {i.cost === null ? (
                    <span className={i.type === "service" || i.type === "other" ? "text-muted-foreground" : "text-amber-700"}>
                      —
                    </span>
                  ) : (
                    formatMoney(i.cost)
                  )}
                </td>
                <td className={`${num} font-medium ${i.billed - (i.cost ?? 0) < 0 ? "text-red-700" : ""}`}>
                  {formatMoney(i.billed - (i.cost ?? 0))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Panel>
  );
}

export function ByDoctor({ rows }: { rows: Report["byDoctor"] }) {
  return (
    <Panel title="By vet">
      {rows.length === 0 ? (
        <Empty>No visits.</Empty>
      ) : (
        <table className="w-full text-sm whitespace-nowrap">
          <thead>
            <tr className="border-b text-left text-xs text-muted-foreground">
              <th className={th}>Vet</th>
              <th className={`${th} text-right`}>Visits</th>
              <th className={`${th} text-right`}>Billed</th>
              <th className={`${th} text-right`}>Profit on items</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((d) => (
              <tr key={d.name}>
                <td className={td}>{d.name}</td>
                <td className={num}>{d.visits}</td>
                <td className={num}>{formatMoney(d.billed)}</td>
                <td className={num}>{formatMoney(d.billed - d.cost)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Panel>
  );
}

export function ByMethod({ report }: { report: Report }) {
  return (
    <Panel title="Received by payment method" note="Payments taken in the period, for visits of any day.">
      {report.byMethod.length === 0 ? (
        <Empty>No payments.</Empty>
      ) : (
        <table className="w-full text-sm whitespace-nowrap">
          <tbody className="divide-y">
            {report.byMethod.map((r) => (
              <tr key={r.method}>
                <td className={td}>{PAYMENT_METHOD_LABEL[r.method]}</td>
                <td className={`${td} text-muted-foreground`}>{r.count}×</td>
                <td className={`${num} font-medium`}>{formatMoney(r.amount)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t font-semibold">
              <td className={td} colSpan={2}>
                Total
              </td>
              <td className={num}>{formatMoney(report.totals.received)}</td>
            </tr>
          </tfoot>
        </table>
      )}
    </Panel>
  );
}

const expenseLabel = (e: Report["expenses"][number]) =>
  (EXPENSE_CATEGORY_LABEL[e.category as ExpenseCategory] ?? e.category) + (e.staff ? ` · ${e.staff.name}` : "");

/** Expenses of the period: totals by kind, then each one. */
export function ExpensesPanel({ expenses, showDate }: { expenses: Report["expenses"]; showDate: boolean }) {
  const byKind = new Map<string, number>();
  for (const e of expenses) {
    const k = EXPENSE_CATEGORY_LABEL[e.category as ExpenseCategory] ?? e.category;
    byKind.set(k, (byKind.get(k) ?? 0) + e.amount);
  }
  const total = expenses.reduce((sum, e) => sum + e.amount, 0);
  return (
    <Panel title="Expenses">
      {expenses.length === 0 ? (
        <Empty>
          No expenses.{" "}
          <Link href="/admin/expenses" className="text-primary hover:underline">
            Add one
          </Link>
        </Empty>
      ) : (
        <>
          {byKind.size > 1 && (
            <ul className="grid gap-x-6 gap-y-1 border-b px-4 py-3 text-sm sm:grid-cols-2">
              {[...byKind.entries()]
                .sort((a, b) => b[1] - a[1])
                .map(([k, v]) => (
                  <li key={k} className="flex justify-between gap-3">
                    <span className="text-muted-foreground">{k}</span>
                    <span className="tabular-nums">{formatMoney(v)}</span>
                  </li>
                ))}
            </ul>
          )}
          <table className="w-full text-sm whitespace-nowrap">
            <tbody className="divide-y">
              {expenses.map((e) => (
                <tr key={e.id}>
                  {showDate && <td className={`${td} text-muted-foreground`}>{formatDate(e.spent_on)}</td>}
                  <td className={td}>{expenseLabel(e)}</td>
                  <td className={`${td} max-w-60 truncate text-muted-foreground`}>{e.description ?? ""}</td>
                  <td className={num}>{formatMoney(e.amount)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t font-semibold">
                <td className={td} colSpan={showDate ? 3 : 2}>
                  Total
                </td>
                <td className={num}>{formatMoney(total)}</td>
              </tr>
            </tfoot>
          </table>
        </>
      )}
    </Panel>
  );
}
