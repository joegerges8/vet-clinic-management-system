import type { Metadata } from "next";
import { io } from "next/cache";
import Link from "next/link";

import { Empty, Panel, Stat } from "@/app/(staff)/admin/reports/report-ui";
import { cents, PAYMENT_METHOD_LABEL, PAYMENT_METHODS } from "@/lib/billing";
import { startOfDayInBeirut } from "@/lib/board";
import { formatDate, formatMoney, formatTime } from "@/lib/format";
import { todayInBeirut } from "@/lib/pet";
import { loadDayMoney, type DayMoney } from "@/lib/reports";
import { createClient } from "@/lib/supabase/server";
import { addDays } from "@/lib/vet";

import { chosenDay, DayPicker } from "../day-picker";
import { CashCount, RefreshButton } from "./cash-count";

export const metadata: Metadata = { title: "Daily cash" };

/**
 * Reception's end-of-day report (Beirut time): the day's sales, the money received by method, and a
 * count of the cash box, less the expenses reception paid from it. No customers, item costs or profit.
 */
export default async function DailyCashPage({ searchParams }: PageProps<"/reception/cash">) {
  const query = await searchParams;
  await io(); // the date is read below: keep it out of the prerender
  const today = todayInBeirut();
  const day = chosenDay(query.day, today);
  const from = startOfDayInBeirut(day);

  const supabase = await createClient();
  let money: DayMoney | null = null;
  try {
    money = await loadDayMoney(supabase, { from, to: startOfDayInBeirut(addDays(day, 1)), day });
  } catch (e) {
    console.error("loadDayMoney failed", e);
  }

  const payments = money?.payments ?? [];
  const byMethod = PAYMENT_METHODS.map((method) => {
    const rows = payments.filter((p) => p.method === method);
    return { method, count: rows.length, amount: cents(rows.reduce((sum, p) => sum + p.amount, 0)) };
  });
  const received = cents(byMethod.reduce((sum, m) => sum + m.amount, 0));
  const cash = byMethod.find((m) => m.method === "cash")?.amount ?? 0;
  const expenses = money?.expenses ?? [];
  const spent = cents(expenses.reduce((sum, e) => sum + e.amount, 0));
  const fromBox = cents(expenses.filter((e) => e.from_cash_box).reduce((sum, e) => sum + e.amount, 0));

  return (
    <div className="max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <div>
          <h1 className="text-2xl font-medium tracking-[-0.02em]">Daily cash</h1>
          <p className="text-sm text-muted-foreground">
            {formatDate(from)}
            {day === today && ` (today, up to ${formatTime(new Date())})`}
          </p>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-1">
          <DayPicker base="/reception/cash" day={day} today={today} />
          {day === today && <RefreshButton />}
        </div>
      </div>

      {!money ? (
        <p role="alert" className="text-sm text-destructive">
          The day&apos;s money could not be loaded. Refresh the page to try again.
        </p>
      ) : (
        <>
          <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Sales" value={formatMoney(money.sales)} note="Bills opened on this day, paid or not" />
            <Stat
              label="Money received"
              value={formatMoney(received)}
              note={`${payments.length} payment${payments.length === 1 ? "" : "s"}, older bills included`}
            />
            <Stat label="Cash received" value={formatMoney(cash)} note="Goes in the cash box" tone="good" />
            <Stat label="Expenses" value={formatMoney(spent)} note={`${formatMoney(fromBox)} from the cash box`} />
          </dl>

          <div className="grid items-start gap-6 lg:grid-cols-2">
            <Panel title="Count the cash box" note="Only a check on this screen: the amounts you type are not saved.">
              <CashCount key={day} cash={cash} expenses={fromBox} />
            </Panel>

            <Panel title="Money received by method">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="px-4 py-2 font-medium">Method</th>
                    <th className="px-4 py-2 text-right font-medium">Payments</th>
                    <th className="px-4 py-2 text-right font-medium">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {byMethod.map((m) => (
                    <tr key={m.method}>
                      <td className="px-4 py-2">{PAYMENT_METHOD_LABEL[m.method]}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{m.count}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{formatMoney(m.amount)}</td>
                    </tr>
                  ))}
                  <tr className="bg-muted/30 font-semibold">
                    <td className="px-4 py-2">Total</td>
                    <td className="px-4 py-2 text-right tabular-nums">{payments.length}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{formatMoney(received)}</td>
                  </tr>
                </tbody>
              </table>
            </Panel>
          </div>

          <Panel title="Expenses">
            {expenses.length === 0 ? (
              <Empty>
                No expenses on this day.{" "}
                {day === today && (
                  <Link href="/reception/expenses" className="text-primary hover:underline">
                    Add one
                  </Link>
                )}
              </Empty>
            ) : (
              <table className="w-full text-sm whitespace-nowrap">
                <tbody className="divide-y">
                  {expenses.map((e) => (
                    <tr key={e.id}>
                      <td className="max-w-80 truncate px-4 py-2">{e.description || "—"}</td>
                      <td className="px-4 py-2 text-muted-foreground">{e.from_cash_box ? "Cash box" : "Not the cash box"}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{formatMoney(e.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Panel>

          <Panel title="Payments" note="To find a difference: open a bill to check how it was paid.">
            {payments.length === 0 ? (
              <Empty>No payments on this day.</Empty>
            ) : (
              <table className="w-full text-sm whitespace-nowrap">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="px-4 py-2 font-medium">Time</th>
                    <th className="px-4 py-2 font-medium">Receipt</th>
                    <th className="px-4 py-2 font-medium">Method</th>
                    <th className="px-4 py-2 text-right font-medium">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {payments.map((p) => (
                    <tr key={p.id}>
                      <td className="px-4 py-2 tabular-nums">{formatTime(p.paid_at)}</td>
                      <td className="px-4 py-2 tabular-nums">
                        <Link href={`/reception/visits/${p.visit_id}/checkout`} className="text-primary hover:underline">
                          {p.visit?.receipt_no ?? "Open bill"}
                        </Link>
                      </td>
                      <td className="px-4 py-2">
                        {PAYMENT_METHOD_LABEL[p.method]}
                        {p.reference && <span className="ml-1 text-xs text-muted-foreground">{p.reference}</span>}
                      </td>
                      <td className="px-4 py-2 text-right tabular-nums">{formatMoney(p.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Panel>
        </>
      )}
    </div>
  );
}
