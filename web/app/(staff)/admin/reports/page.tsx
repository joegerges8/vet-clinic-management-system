import { io } from "next/cache";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cents, PAYMENT_METHOD_LABEL } from "@/lib/billing";
import { startOfDayInBeirut } from "@/lib/board";
import { formatDate, formatMoney, formatTime } from "@/lib/format";
import { todayInBeirut } from "@/lib/pet";
import { loadReport, type Report } from "@/lib/reports";
import { createClient } from "@/lib/supabase/server";
import { addDays } from "@/lib/vet";
import { VISIT_STATUS_CLASS, VISIT_STATUS_LABEL, visitReason } from "@/lib/visit";

import { ByDoctor, ByMethod, Empty, ExpensesPanel, iconLink, ItemsSold, Panel, ProfitStatement, Stat } from "./report-ui";

export const metadata: Metadata = { title: "Daily report" };

/**
 * Daily report for a chosen day (Beirut time): visits, sales and profit, items sold, vets,
 * money received, the day's expenses, and every visit that still has money owed (any day).
 */
export default async function ReportsPage({ searchParams }: PageProps<"/admin/reports">) {
  const query = await searchParams;
  await io(); // the date is read below: keep it out of the prerender
  const today = todayInBeirut();
  const day = typeof query.day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(query.day) && query.day <= today ? query.day : today;
  const from = startOfDayInBeirut(day);
  const to = startOfDayInBeirut(addDays(day, 1));

  const supabase = await createClient();
  let report: Report | null = null;
  let loadError: string | null = null;
  const [loaded, { data: owing, error: owingError }] = await Promise.all([
    loadReport(supabase, {
      from,
      to,
      fromDay: day,
      toDay: addDays(day, 1),
    }).catch((e: Error) => e),
    supabase.from("visit_balance").select("visit_id, total, paid, balance").gt("balance", 0).limit(500),
  ]);
  if (loaded instanceof Error) {
    console.error("loadReport failed", loaded);
    loadError = loaded.message;
  } else report = loaded;
  if (owingError) loadError ??= owingError.message;

  // Visits that still owe money, with their details (cancelled visits are left out).
  const owingIds = (owing ?? []).map((o) => o.visit_id).filter((id): id is string => !!id);
  const { data: owingVisits } = owingIds.length
    ? await supabase
        .from("visits")
        .select("id, status, arrived_at, receipt_no, pet:pets(name), owner:owners(first_name, last_name, phone)")
        .in("id", owingIds)
        .neq("status", "cancelled")
        .order("arrived_at", { ascending: false })
    : { data: [] };
  const balanceOf = new Map((owing ?? []).map((o) => [o.visit_id, o]));
  const owedTotal = cents((owingVisits ?? []).reduce((sum, v) => sum + (balanceOf.get(v.id)?.balance ?? 0), 0));

  const t = report?.totals;

  return (
    <div className="max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <div className="space-y-2">
          <h1 className="text-2xl font-medium tracking-[-0.02em]">Daily report</h1>
        </div>
        <div className="ml-auto flex items-center gap-1">
          <Link href={`/admin/reports?day=${addDays(day, -1)}`} className={iconLink} aria-label="Previous day">
            <ChevronLeftIcon className="size-4" />
          </Link>
          <form className="flex items-center gap-1">
            <Input type="date" name="day" defaultValue={day} max={today} className="w-40 bg-white" aria-label="Day" />
            <Button type="submit" variant="outline">
              Show
            </Button>
          </form>
          {day < today ? (
            <Link href={`/admin/reports?day=${addDays(day, 1)}`} className={iconLink} aria-label="Next day">
              <ChevronRightIcon className="size-4" />
            </Link>
          ) : (
            <span className={iconLink + " pointer-events-none opacity-40"}>
              <ChevronRightIcon className="size-4" />
            </span>
          )}
          {day !== today && (
            <Link href="/admin/reports" className="ml-1 text-sm text-primary hover:underline">
              Today
            </Link>
          )}
        </div>
      </div>
      <p className="-mt-3 text-sm text-muted-foreground">
        {formatDate(from)}
        {day === today && " (today, so far)"}
      </p>

      {loadError && <p className="text-sm text-destructive">Part of the report could not be loaded: {loadError}</p>}

      {report && t && (
        <>
          <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat
              label="Visits"
              value={String(t.visits)}
              note={[
                `${t.patients} patient${t.patients === 1 ? "" : "s"}`,
                t.notClosed && `${t.notClosed} not closed`,
                t.cancelled && `${t.cancelled} cancelled`,
              ]
                .filter(Boolean)
                .join(" · ")}
            />
            <Stat label="Billed" value={formatMoney(t.billed)} note="Bills of the day's visits" />
            <Stat
              label="Received"
              value={formatMoney(t.received)}
              note={`${report.payments.length} payment${report.payments.length === 1 ? "" : "s"}`}
            />
            <Stat
              label="Unpaid balances"
              value={formatMoney(owedTotal)}
              note={`${(owingVisits ?? []).length} visits, any day`}
              tone={owedTotal > 0 ? "warn" : "plain"}
            />
            <Stat label="Cost of items sold" value={formatMoney(t.itemCosts)} />
            <Stat label="Gross profit" value={formatMoney(t.grossProfit)} note="Billed − cost of items" />
            <Stat
              label="Expenses of the day"
              value={formatMoney(t.expenses)}
              note={`${report.expenses.length} expense${report.expenses.length === 1 ? "" : "s"}`}
            />
            <Stat
              label="Net profit of the day"
              value={formatMoney(t.netProfit)}
              note="Gross profit − the day's expenses"
              tone={t.netProfit >= 0 ? "good" : "bad"}
            />
          </dl>
          {(report.newCustomers > 0 || report.newPets > 0) && (
            <p className="-mt-3 text-sm text-muted-foreground">
              New today: {report.newCustomers} customer
              {report.newCustomers === 1 ? "" : "s"}, {report.newPets} pet
              {report.newPets === 1 ? "" : "s"}.
            </p>
          )}

          <div className="grid gap-6 lg:grid-cols-2">
            <ProfitStatement report={report} expensesNote="of the day" />
            <div className="space-y-6">
              <ByMethod report={report} />
              <ByDoctor rows={report.byDoctor} />
            </div>
          </div>

          <ItemsSold items={report.items} />

          <div className="grid gap-6 lg:grid-cols-2">
            <Panel title="Payments">
              {report.payments.length === 0 ? (
                <Empty>No payments on this day.</Empty>
              ) : (
                <table className="w-full text-sm whitespace-nowrap">
                  <thead>
                    <tr className="border-b text-left text-xs text-muted-foreground">
                      <th className="px-4 py-2 font-medium">Time</th>
                      <th className="px-4 py-2 font-medium">Customer · pet</th>
                      <th className="px-4 py-2 font-medium">Method</th>
                      <th className="px-4 py-2 text-right font-medium">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {report.payments.map((p) => (
                      <tr key={p.id}>
                        <td className="px-4 py-2 tabular-nums">{formatTime(p.paid_at)}</td>
                        <td className="px-4 py-2">
                          {p.visit ? (
                            <Link href={`/reception/visits/${p.visit.id}/checkout`} className="hover:underline">
                              {p.visit.owner?.first_name} {p.visit.owner?.last_name} · {p.visit.pet?.name}
                            </Link>
                          ) : (
                            "—"
                          )}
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
            <ExpensesPanel expenses={report.expenses} showDate={false} />
          </div>

          <Panel title="Visits of the day">
            {report.visits.length === 0 ? (
              <Empty>No visits on this day.</Empty>
            ) : (
              <table className="w-full text-sm whitespace-nowrap">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="px-4 py-2 font-medium">Arrived</th>
                    <th className="px-4 py-2 font-medium">Customer · pet</th>
                    <th className="px-4 py-2 font-medium">Reason</th>
                    <th className="px-4 py-2 font-medium">Vet</th>
                    <th className="px-4 py-2 font-medium">Status</th>
                    <th className="px-4 py-2 font-medium">Receipt</th>
                    <th className="px-4 py-2 text-right font-medium">Total</th>
                    <th className="px-4 py-2 text-right font-medium">Cost</th>
                    <th className="px-4 py-2 text-right font-medium">Profit</th>
                    <th className="px-4 py-2 text-right font-medium">Paid</th>
                    <th className="px-4 py-2 text-right font-medium">Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {report.visits.map((v) => (
                    <tr key={v.id} className={v.status === "cancelled" ? "text-muted-foreground" : ""}>
                      <td className="px-4 py-2 tabular-nums">{formatTime(v.arrived_at)}</td>
                      <td className="px-4 py-2">
                        <Link href={`/reception/visits/${v.id}/checkout`} className="hover:underline">
                          {v.owner?.first_name} {v.owner?.last_name} · {v.pet?.name}
                        </Link>
                      </td>
                      <td className="max-w-40 truncate px-4 py-2" title={visitReason(v.reason)}>
                        {visitReason(v.reason)}
                      </td>
                      <td className="px-4 py-2">{v.doctor?.name ? `Dr ${v.doctor.name}` : "—"}</td>
                      <td className="px-4 py-2">
                        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${VISIT_STATUS_CLASS[v.status]}`}>
                          {VISIT_STATUS_LABEL[v.status]}
                        </span>
                      </td>
                      <td className="px-4 py-2 tabular-nums">{v.receipt_no ?? "—"}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{formatMoney(v.total)}</td>
                      <td className="px-4 py-2 text-right tabular-nums text-muted-foreground">{formatMoney(v.cost)}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{formatMoney(v.total - v.cost)}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{formatMoney(v.paid)}</td>
                      <td
                        className={`px-4 py-2 text-right tabular-nums ${v.balance > 0 && v.status !== "cancelled" ? "font-medium text-destructive" : ""}`}
                      >
                        {formatMoney(v.balance)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Panel>
        </>
      )}

      <Panel title="Unpaid balances (all days)">
        {(owingVisits ?? []).length === 0 ? (
          <Empty>Nobody owes money.</Empty>
        ) : (
          <table className="w-full text-sm whitespace-nowrap">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th className="px-4 py-2 font-medium">Visit date</th>
                <th className="px-4 py-2 font-medium">Customer · pet</th>
                <th className="px-4 py-2 font-medium">Status</th>
                <th className="px-4 py-2 font-medium">Receipt</th>
                <th className="px-4 py-2 text-right font-medium">Total</th>
                <th className="px-4 py-2 text-right font-medium">Paid</th>
                <th className="px-4 py-2 text-right font-medium">Owed</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {(owingVisits ?? []).map((v) => {
                const money = balanceOf.get(v.id);
                return (
                  <tr key={v.id}>
                    <td className="px-4 py-2">{formatDate(v.arrived_at)}</td>
                    <td className="px-4 py-2">
                      <Link href={`/reception/visits/${v.id}/checkout`} className="hover:underline">
                        {v.owner?.first_name} {v.owner?.last_name} · {v.pet?.name}
                      </Link>
                    </td>
                    <td className="px-4 py-2">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${VISIT_STATUS_CLASS[v.status]}`}>
                        {VISIT_STATUS_LABEL[v.status]}
                      </span>
                    </td>
                    <td className="px-4 py-2 tabular-nums">{v.receipt_no ?? "—"}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{formatMoney(money?.total)}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{formatMoney(money?.paid)}</td>
                    <td className="px-4 py-2 text-right font-medium text-destructive tabular-nums">
                      {formatMoney(money?.balance)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Panel>
    </div>
  );
}
