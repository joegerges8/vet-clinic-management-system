import { io } from "next/cache";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cents, PAYMENT_METHOD_LABEL, PAYMENT_METHODS } from "@/lib/billing";
import { startOfDayInBeirut } from "@/lib/board";
import { formatDate, formatMoney, formatTime } from "@/lib/format";
import { todayInBeirut } from "@/lib/pet";
import { createClient } from "@/lib/supabase/server";
import { addDays } from "@/lib/vet";
import { VISIT_STATUS_CLASS, VISIT_STATUS_LABEL, visitReason } from "@/lib/visit";

export const metadata: Metadata = { title: "Daily report" };

/**
 * Daily report for a chosen day (Beirut time): visits, money received by payment method,
 * and every visit that still has money owed (any day).
 */
export default async function ReportsPage({ searchParams }: PageProps<"/admin/reports">) {
  const query = await searchParams;
  await io(); // the date is read below: keep it out of the prerender
  const today = todayInBeirut();
  const day = typeof query.day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(query.day) && query.day <= today ? query.day : today;
  const from = startOfDayInBeirut(day);
  const to = startOfDayInBeirut(addDays(day, 1));

  const supabase = await createClient();
  const [{ data: payments, error: paymentsError }, { data: visits, error: visitsError }, { data: owing, error: owingError }] =
    await Promise.all([
      supabase
        .from("payments")
        .select("id, amount, method, reference, paid_at, visit:visits(id, receipt_no, pet:pets(name), owner:owners(first_name, last_name))")
        .gte("paid_at", from)
        .lt("paid_at", to)
        .order("paid_at"),
      supabase
        .from("visits")
        .select(
          "id, status, reason, arrived_at, receipt_no, pet:pets(name), owner:owners(first_name, last_name), doctor:doctors(name), invoice_items(line_total), payments(amount)",
        )
        .gte("arrived_at", from)
        .lt("arrived_at", to)
        .order("arrived_at"),
      supabase.from("visit_balance").select("visit_id, total, paid, balance").gt("balance", 0).limit(500),
    ]);
  const loadError = paymentsError ?? visitsError ?? owingError;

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

  const collected = cents((payments ?? []).reduce((sum, p) => sum + p.amount, 0));
  const byMethod = PAYMENT_METHODS.map((m) => {
    const rows = (payments ?? []).filter((p) => p.method === m);
    return { method: m, count: rows.length, amount: cents(rows.reduce((sum, p) => sum + p.amount, 0)) };
  }).filter((r) => r.count > 0);

  const dayVisits = (visits ?? []).map((v) => {
    const total = cents(v.invoice_items.reduce((sum, i) => sum + (i.line_total ?? 0), 0));
    const paid = cents(v.payments.reduce((sum, p) => sum + p.amount, 0));
    return { ...v, total, paid, balance: cents(total - paid) };
  });
  const active = dayVisits.filter((v) => v.status !== "cancelled");
  const billed = cents(active.reduce((sum, v) => sum + v.total, 0));
  const cancelled = dayVisits.length - active.length;
  const stillOpen = active.filter((v) => v.status !== "closed").length;
  const owedTotal = cents((owingVisits ?? []).reduce((sum, v) => sum + (balanceOf.get(v.id)?.balance ?? 0), 0));

  return (
    <div className="max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-medium tracking-[-0.02em]">Daily report</h1>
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
      <p className="-mt-4 text-sm text-muted-foreground">{formatDate(from)}{day === today && " (today, so far)"}</p>

      {loadError && <p className="text-sm text-destructive">Part of the report could not be loaded: {loadError.message}</p>}

      <dl className="grid gap-3 sm:grid-cols-4">
        <Stat label="Visits" value={String(active.length)} note={[stillOpen && `${stillOpen} not closed`, cancelled && `${cancelled} cancelled`].filter(Boolean).join(" · ")} />
        <Stat label="Billed" value={formatMoney(billed)} note="Bills of the day's visits" />
        <Stat label="Received" value={formatMoney(collected)} note={`${(payments ?? []).length} payments`} />
        <Stat label="Unpaid balances" value={formatMoney(owedTotal)} note={`${(owingVisits ?? []).length} visits, any day`} warn={owedTotal > 0} />
      </dl>

      <div className="grid gap-6 lg:grid-cols-[1fr_2fr]">
        <Panel title="Received by payment method">
          {byMethod.length === 0 ? (
            <Empty>No payments on this day.</Empty>
          ) : (
            <table className="w-full text-sm whitespace-nowrap">
              <tbody className="divide-y">
                {byMethod.map((r) => (
                  <tr key={r.method}>
                    <td className="px-4 py-2">{PAYMENT_METHOD_LABEL[r.method]}</td>
                    <td className="px-4 py-2 text-muted-foreground">{r.count}×</td>
                    <td className="px-4 py-2 text-right font-medium tabular-nums">{formatMoney(r.amount)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t font-semibold">
                  <td className="px-4 py-2" colSpan={2}>
                    Total
                  </td>
                  <td className="px-4 py-2 text-right tabular-nums">{formatMoney(collected)}</td>
                </tr>
              </tfoot>
            </table>
          )}
        </Panel>

        <Panel title="Payments">
          {(payments ?? []).length === 0 ? (
            <Empty>No payments on this day.</Empty>
          ) : (
            <table className="w-full text-sm whitespace-nowrap">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="px-4 py-2 font-medium">Time</th>
                  <th className="px-4 py-2 font-medium">Customer · pet</th>
                  <th className="px-4 py-2 font-medium">Receipt</th>
                  <th className="px-4 py-2 font-medium">Method</th>
                  <th className="px-4 py-2 text-right font-medium">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {(payments ?? []).map((p) => (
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
                    <td className="px-4 py-2 tabular-nums">{p.visit?.receipt_no ?? <span className="text-muted-foreground">not closed</span>}</td>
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
      </div>

      <Panel title="Visits of the day">
        {dayVisits.length === 0 ? (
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
                <th className="px-4 py-2 text-right font-medium">Paid</th>
                <th className="px-4 py-2 text-right font-medium">Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {dayVisits.map((v) => (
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
                  <td className="px-4 py-2 text-right tabular-nums">{formatMoney(v.paid)}</td>
                  <td className={`px-4 py-2 text-right tabular-nums ${v.balance > 0 && v.status !== "cancelled" ? "font-medium text-destructive" : ""}`}>
                    {formatMoney(v.balance)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>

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
                    <td className="px-4 py-2 text-right font-medium text-destructive tabular-nums">{formatMoney(money?.balance)}</td>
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

const iconLink = "inline-flex size-8 items-center justify-center rounded-lg border bg-white hover:bg-zinc-50";

function Stat({ label, value, note, warn = false }: { label: string; value: string; note?: string; warn?: boolean }) {
  return (
    <div className={`rounded-xl border p-5 ${warn ? "border-red-200 bg-red-50" : "bg-card"}`}>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-1 text-[1.375rem] leading-[1.1] font-bold tracking-[-0.02em] tabular-nums">{value}</dd>
      {note && <dd className="text-xs text-muted-foreground">{note}</dd>}
    </div>
  );
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="overflow-x-auto rounded-xl border bg-white">
      <h3 className="border-b px-4 py-3 font-medium tracking-[-0.01em]">{title}</h3>
      {children}
    </section>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="px-4 py-6 text-center text-sm text-muted-foreground">{children}</p>;
}
