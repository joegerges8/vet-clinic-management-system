import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import type { Metadata } from "next";
import { io } from "next/cache";
import Link from "next/link";

import { StackedBars } from "@/app/(staff)/admin/charts";
import { cents } from "@/lib/billing";
import { startOfDayInBeirut } from "@/lib/board";
import { addMonths, isMonth } from "@/lib/expenses";
import { formatMoney } from "@/lib/format";
import { todayInBeirut } from "@/lib/pet";
import { dayOf, loadReport, type Report } from "@/lib/reports";
import { createClient } from "@/lib/supabase/server";
import { addDays } from "@/lib/vet";

import { ByDoctor, ByMethod, Empty, ExpensesPanel, iconLink, ItemsSold, Panel, ProfitStatement, Stat } from "../report-ui";

export const metadata: Metadata = { title: "Monthly report" };

const monthLabel = new Intl.DateTimeFormat("en-GB", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const weekday = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  timeZone: "UTC",
});

/** Percent change against last month, as a note ("+12% vs November"), or nothing to compare. */
function versus(now: number, before: number, lastMonthName: string): string {
  if (before === 0) return `${lastMonthName}: ${formatMoney(before)}`;
  const pct = Math.round(((now - before) / Math.abs(before)) * 100);
  return `${pct >= 0 ? "+" : ""}${pct}% vs ${lastMonthName}`;
}

/**
 * Monthly report (Beirut time): the month's figures against last month, profit, a day-by-day
 * table, items sold, vets, payment methods and expenses.
 */
export default async function MonthlyReportPage({ searchParams }: PageProps<"/admin/reports/monthly">) {
  const query = await searchParams;
  await io(); // today's date is read below: keep it out of the prerender
  const today = todayInBeirut();
  const thisMonth = today.slice(0, 7);
  const month = isMonth(query.month) && query.month <= thisMonth ? query.month : thisMonth;
  const prev = addMonths(month, -1);
  const next = addMonths(month, 1);

  const period = (m: string) => ({
    from: startOfDayInBeirut(`${m}-01`),
    to: startOfDayInBeirut(`${addMonths(m, 1)}-01`),
    fromDay: `${m}-01`,
    toDay: `${addMonths(m, 1)}-01`,
  });

  const supabase = await createClient();
  let report: Report;
  let last: Report;
  try {
    [report, last] = await Promise.all([loadReport(supabase, period(month)), loadReport(supabase, period(prev))]);
  } catch (e) {
    console.error("loadReport failed", e);
    return (
      <div className="max-w-6xl space-y-4">
        <h1 className="text-2xl font-medium tracking-[-0.02em]">Monthly report</h1>
        <p className="text-sm text-destructive">The report could not be loaded. Refresh the page to try again.</p>
      </div>
    );
  }

  const t = report.totals;
  const lastName = monthLabel.format(new Date(`${prev}-01T00:00:00Z`)).split(" ")[0];

  // Day by day: the month's days up to today.
  const lastDay = month === thisMonth ? today : addDays(`${next}-01`, -1);
  const days: string[] = [];
  for (let d = `${month}-01`; d <= lastDay; d = addDays(d, 1)) days.push(d);
  const perDay = new Map(days.map((d) => [d, { visits: 0, billed: 0, cost: 0, received: 0, expenses: 0 }]));
  for (const v of report.visits) {
    if (v.status === "cancelled") continue;
    const row = perDay.get(dayOf(v.arrived_at));
    if (!row) continue;
    if (!v.counter_sale) row.visits++;
    row.billed += v.total;
    row.cost += v.cost;
  }
  for (const p of report.payments) {
    const row = perDay.get(dayOf(p.paid_at));
    if (row) row.received += p.amount;
  }
  for (const e of report.expenses) {
    const row = perDay.get(e.spent_on);
    if (row) row.expenses += e.amount;
  }
  const dayRows = days.map((d) => {
    const r = perDay.get(d)!;
    return {
      day: d,
      ...r,
      billed: cents(r.billed),
      cost: cents(r.cost),
      received: cents(r.received),
      expenses: cents(r.expenses),
    };
  });
  const busiest = dayRows.reduce(
    (best, r) => (r.billed > (best?.billed ?? 0) ? r : best),
    null as (typeof dayRows)[number] | null,
  );
  const avgVisit = t.visits ? cents(t.billed / t.visits) : 0;

  return (
    <div className="max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <div className="space-y-2">
          <h1 className="text-2xl font-medium tracking-[-0.02em]">Monthly report</h1>
        </div>
        <div className="ml-auto flex items-center gap-1">
          <Link href={`/admin/reports/monthly?month=${prev}`} className={iconLink} aria-label="Previous month">
            <ChevronLeftIcon className="size-4" />
          </Link>
          <span className="w-36 text-center text-sm font-medium">{monthLabel.format(new Date(`${month}-01T00:00:00Z`))}</span>
          {month < thisMonth ? (
            <Link href={`/admin/reports/monthly?month=${next}`} className={iconLink} aria-label="Next month">
              <ChevronRightIcon className="size-4" />
            </Link>
          ) : (
            <span className={iconLink + " pointer-events-none opacity-40"}>
              <ChevronRightIcon className="size-4" />
            </span>
          )}
          {month !== thisMonth && (
            <Link href="/admin/reports/monthly" className="ml-1 text-sm text-primary hover:underline">
              This month
            </Link>
          )}
        </div>
      </div>
      {month === thisMonth && <p className="-mt-3 text-sm text-muted-foreground">This month, so far.</p>}

      <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Visits"
          value={String(t.visits)}
          note={`${t.patients} patients · ${last.totals.visits ? versus(t.visits, last.totals.visits, lastName) : `${lastName}: 0`}`}
        />
        <Stat label="Billed" value={formatMoney(t.billed)} note={versus(t.billed, last.totals.billed, lastName)} />
        <Stat label="Received" value={formatMoney(t.received)} note={versus(t.received, last.totals.received, lastName)} />
        <Stat label="Still owed on this month's visits" value={formatMoney(t.owed)} tone={t.owed > 0 ? "warn" : "plain"} />
        <Stat label="Cost of items sold" value={formatMoney(t.itemCosts)} />
        <Stat label="Gross profit" value={formatMoney(t.grossProfit)} note="Billed − cost of items" />
        <Stat label="Expenses" value={formatMoney(t.expenses)} note={versus(t.expenses, last.totals.expenses, lastName)} />
        <Stat
          label="Net profit"
          value={formatMoney(t.netProfit)}
          note={`${lastName}: ${formatMoney(last.totals.netProfit)}`}
          tone={t.netProfit >= 0 ? "good" : "bad"}
        />
      </dl>
      <p className="-mt-3 text-sm text-muted-foreground">
        Average bill {formatMoney(avgVisit)} · {report.newCustomers} new customer{report.newCustomers === 1 ? "" : "s"} ·{" "}
        {report.newPets} new pet{report.newPets === 1 ? "" : "s"}
        {busiest && busiest.billed > 0 && (
          <>
            {" "}
            · Best day {weekday.format(new Date(`${busiest.day}T00:00:00Z`))} ({formatMoney(busiest.billed)})
          </>
        )}
      </p>

      <Panel title="Billed per day" note="Each column is the day's bills: what the items cost, and the profit on them.">
        <div className="p-4">
          <StackedBars
            series={[
              { name: "Cost of items", color: "#94a3b8" },
              { name: "Gross profit", color: "#0c7a8b" },
            ]}
            data={dayRows.map((r) => ({
              label: r.day.slice(8).replace(/^0/, ""),
              tooltip: `${weekday.format(new Date(`${r.day}T00:00:00Z`))}: billed ${formatMoney(r.billed)}, ${r.visits} visit${r.visits === 1 ? "" : "s"}`,
              values: [Math.max(r.cost, 0), Math.max(r.billed - r.cost, 0)],
            }))}
          />
        </div>
      </Panel>

      <div className="grid gap-6 lg:grid-cols-2">
        <ProfitStatement report={report} expensesNote="of the month" />
        <div className="space-y-6">
          <ByMethod report={report} />
          <ByDoctor rows={report.byDoctor} />
        </div>
      </div>

      <ItemsSold items={report.items} />

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Day by day">
          {dayRows.length === 0 ? (
            <Empty>No days yet.</Empty>
          ) : (
            <table className="w-full text-sm whitespace-nowrap">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="px-4 py-2 font-medium">Day</th>
                  <th className="px-4 py-2 text-right font-medium">Visits</th>
                  <th className="px-4 py-2 text-right font-medium">Billed</th>
                  <th className="px-4 py-2 text-right font-medium">Profit on items</th>
                  <th className="px-4 py-2 text-right font-medium">Received</th>
                  <th className="px-4 py-2 text-right font-medium">Expenses</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {dayRows.map((r) => (
                  <tr
                    key={r.day}
                    className={r.visits === 0 && r.received === 0 && r.expenses === 0 ? "text-muted-foreground" : ""}
                  >
                    <td className="px-4 py-1.5">
                      <Link href={`/admin/reports?day=${r.day}`} className="hover:underline">
                        {weekday.format(new Date(`${r.day}T00:00:00Z`))}
                      </Link>
                    </td>
                    <td className="px-4 py-1.5 text-right tabular-nums">{r.visits || "—"}</td>
                    <td className="px-4 py-1.5 text-right tabular-nums">{r.billed ? formatMoney(r.billed) : "—"}</td>
                    <td className="px-4 py-1.5 text-right tabular-nums">{r.billed ? formatMoney(r.billed - r.cost) : "—"}</td>
                    <td className="px-4 py-1.5 text-right tabular-nums">{r.received ? formatMoney(r.received) : "—"}</td>
                    <td className="px-4 py-1.5 text-right tabular-nums">{r.expenses ? formatMoney(r.expenses) : "—"}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t font-semibold">
                  <td className="px-4 py-2">Total</td>
                  <td className="px-4 py-2 text-right tabular-nums">{t.visits}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{formatMoney(t.billed)}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{formatMoney(t.grossProfit)}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{formatMoney(t.received)}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{formatMoney(t.expenses)}</td>
                </tr>
              </tfoot>
            </table>
          )}
        </Panel>
        <ExpensesPanel expenses={report.expenses} showDate />
      </div>
    </div>
  );
}
