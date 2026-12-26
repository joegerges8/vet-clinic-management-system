import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { cents, type ItemType } from "@/lib/billing";
import { startOfDayInBeirut } from "@/lib/board";
import type { Database } from "@/lib/supabase/database.types";
import { addDays } from "@/lib/vet";
import type { VisitStatus } from "@/lib/visit";

type Client = SupabaseClient<Database>;

/** How many months the performance chart shows, this month included. */
const CHART_MONTHS = 7;

/** "2026-12" plus a number of months. */
function addMonths(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}

/** Midnight in Beirut on the 1st of "YYYY-MM". */
const monthStart = (month: string) => startOfDayInBeirut(`${month}-01`);

const beirutDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Beirut" });
/** The Beirut month ("YYYY-MM") of a timestamp. */
const monthOf = (iso: string) => beirutDay.format(new Date(iso)).slice(0, 7);

const monthName = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" });

/**
 * Every row of a query, 1000 at a time (the API returns at most 1000 rows per request).
 * `page` runs the query for rows from..to.
 */
async function allRows<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await page(from, from + 999);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if (!data || data.length < 1000) return rows;
  }
}

export type TodayVisit = {
  id: string;
  status: VisitStatus;
  reason: string;
  arrived_at: string;
  pet: { name: string; species: string } | null;
  owner: { first_name: string; last_name: string } | null;
  doctor: { name: string } | null;
};

export type Dashboard = {
  today: {
    visits: TodayVisit[];
    active: number;
    closed: number;
    open: number;
    readyToPay: number;
    waiting: number;
    appointmentsLeft: number;
  };
  patients: { total: number; seenThisMonth: number };
  revenue: { thisMonth: number; lastMonth: number };
  unpaid: { total: number; visits: number };
  chart: { month: string; label: string; visits: number; revenue: number }[];
  billedByType: { type: ItemType | "other"; amount: number }[];
};

/** Everything the admin dashboard shows, for `today` ("YYYY-MM-DD", Beirut). */
export async function loadDashboard(supabase: Client, today: string): Promise<Dashboard> {
  const dayStart = startOfDayInBeirut(today);
  const dayEnd = startOfDayInBeirut(addDays(today, 1));
  const thisMonth = today.slice(0, 7);
  const months = Array.from({ length: CHART_MONTHS }, (_, i) => addMonths(thisMonth, i - CHART_MONTHS + 1));
  const chartFrom = monthStart(months[0]);
  const thisMonthFrom = monthStart(thisMonth);

  const [todayVisits, appointmentsLeft, patients, monthVisits, payments, items, owing, ...visitCounts] = await Promise.all([
    supabase
      .from("visits")
      .select("id, status, reason, arrived_at, pet:pets(name, species), owner:owners(first_name, last_name), doctor:doctors(name)")
      .eq("counter_sale", false) // food bought at the counter is revenue, not a visit
      .gte("arrived_at", dayStart)
      .lt("arrived_at", dayEnd)
      .order("arrived_at"),
    supabase
      .from("appointments")
      .select("id", { count: "exact", head: true })
      .in("status", ["scheduled", "confirmed"])
      .gte("scheduled_at", new Date().toISOString())
      .lt("scheduled_at", dayEnd),
    supabase.from("pets").select("id", { count: "exact", head: true }).is("deceased_at", null),
    allRows<{ pet_id: string }>((from, to) =>
      supabase.from("visits").select("pet_id").gte("arrived_at", thisMonthFrom).neq("status", "cancelled").eq("counter_sale", false).range(from, to),
    ),
    allRows<{ amount: number; paid_at: string }>((from, to) =>
      supabase.from("payments").select("amount, paid_at").gte("paid_at", chartFrom).order("id").range(from, to),
    ),
    allRows<{ line_total: number | null; catalog_item: { type: ItemType } | null; visit: { status: VisitStatus } | null }>(
      (from, to) =>
        supabase
          .from("invoice_items")
          .select("line_total, catalog_item:catalog_items(type), visit:visits(status)")
          .gte("created_at", thisMonthFrom)
          .order("id")
          .range(from, to),
    ),
    supabase.from("visit_balance").select("visit_id, balance").gt("balance", 0).limit(500),
    ...months.map((m) =>
      supabase
        .from("visits")
        .select("id", { count: "exact", head: true })
        .gte("arrived_at", monthStart(m))
        .lt("arrived_at", monthStart(addMonths(m, 1)))
        .neq("status", "cancelled")
        .eq("counter_sale", false),
    ),
  ]);
  const failed = [todayVisits, appointmentsLeft, patients, owing, ...visitCounts].find((r) => r.error)?.error;
  if (failed) throw new Error(failed.message);

  // Unpaid balances of visits that were not cancelled (as on the daily report).
  const owingIds = (owing.data ?? []).map((o) => o.visit_id).filter((id): id is string => !!id);
  const { data: owingVisits, error: owingError } = owingIds.length
    ? await supabase.from("visits").select("id").in("id", owingIds).neq("status", "cancelled")
    : { data: [], error: null };
  if (owingError) throw new Error(owingError.message);
  const owingKept = new Set((owingVisits ?? []).map((v) => v.id));
  const unpaid = (owing.data ?? []).filter((o) => o.visit_id && owingKept.has(o.visit_id));

  const revenueByMonth = new Map<string, number>();
  for (const p of payments) revenueByMonth.set(monthOf(p.paid_at), (revenueByMonth.get(monthOf(p.paid_at)) ?? 0) + p.amount);

  const byType = new Map<ItemType | "other", number>();
  for (const i of items) {
    if (i.visit?.status === "cancelled") continue;
    const type = i.catalog_item?.type ?? "other";
    byType.set(type, (byType.get(type) ?? 0) + (i.line_total ?? 0));
  }

  const visits = (todayVisits.data ?? []) as TodayVisit[];
  const active = visits.filter((v) => v.status !== "cancelled");

  return {
    today: {
      visits,
      active: active.length,
      closed: active.filter((v) => v.status === "closed").length,
      open: active.filter((v) => v.status !== "closed").length,
      readyToPay: active.filter((v) => v.status === "ready_for_payment").length,
      waiting: active.filter((v) => v.status === "waiting").length,
      appointmentsLeft: appointmentsLeft.count ?? 0,
    },
    patients: { total: patients.count ?? 0, seenThisMonth: new Set(monthVisits.map((v) => v.pet_id)).size },
    revenue: {
      thisMonth: cents(revenueByMonth.get(thisMonth) ?? 0),
      lastMonth: cents(revenueByMonth.get(addMonths(thisMonth, -1)) ?? 0),
    },
    unpaid: { total: cents(unpaid.reduce((sum, o) => sum + (o.balance ?? 0), 0)), visits: unpaid.length },
    chart: months.map((m, i) => ({
      month: m,
      label: monthName.format(new Date(`${m}-01T00:00:00Z`)),
      visits: visitCounts[i].count ?? 0,
      revenue: cents(revenueByMonth.get(m) ?? 0),
    })),
    billedByType: [...byType.entries()]
      .map(([type, amount]) => ({ type, amount: cents(amount) }))
      .filter((t) => t.amount > 0)
      .sort((a, b) => b.amount - a.amount),
  };
}
