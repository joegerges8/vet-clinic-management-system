import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { cents, type ItemType, type PaymentMethod } from "@/lib/billing";
import type { Database } from "@/lib/supabase/database.types";
import type { VisitStatus } from "@/lib/visit";

type Client = SupabaseClient<Database>;

/**
 * Every row of a query, 1000 at a time (the API returns at most 1000 rows per request).
 * `page` runs the query for rows from..to.
 */
export async function allRows<T>(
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

/**
 * The old PetDb records were imported on 2026-12-22, so every old customer and pet looks "new" that
 * day. Customers and pets count as new only from the day after.
 */
const LEGACY_IMPORT_DONE = "2026-12-23T00:00:00+02:00";

type CostRow = { catalog_item_id: string; cost: number; valid_from: string };

/**
 * What one unit of an item cost the clinic when it was billed: the cost in force at that time,
 * or for lines billed before the first cost was entered, that first cost. Null: no cost at all.
 * `history` is the item's costs, oldest first.
 */
function costAt(history: CostRow[] | undefined, at: string): number | null {
  if (!history?.length) return null;
  const time = Date.parse(at);
  let cost = history[0].cost;
  for (const c of history) {
    if (Date.parse(c.valid_from) <= time) cost = c.cost;
    else break;
  }
  return cost;
}

const beirutDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Beirut" });
/** The Beirut day ("YYYY-MM-DD") of a timestamp. */
export const dayOf = (iso: string) => beirutDay.format(new Date(iso));

export type ReportVisit = {
  id: string;
  status: VisitStatus;
  /** A bill opened at the counter, without a visit. */
  counter_sale: boolean;
  reason: string;
  arrived_at: string;
  receipt_no: string | null;
  pet: { name: string } | null;
  owner: { first_name: string; last_name: string } | null;
  doctor: { name: string } | null;
  /** Bill total, payments (any day) and what is still owed. */
  total: number;
  paid: number;
  balance: number;
  /** What the billed items cost the clinic. */
  cost: number;
};

export type ItemSold = {
  key: string;
  name: string;
  type: ItemType | "other";
  qty: number;
  discount: number;
  billed: number;
  /** Null when the item has no cost entered. */
  cost: number | null;
};

export type ReportPayment = {
  id: string;
  amount: number;
  method: PaymentMethod;
  reference: string | null;
  paid_at: string;
  visit: {
    id: string;
    receipt_no: string | null;
    pet: { name: string } | null;
    owner: { first_name: string; last_name: string } | null;
  } | null;
};

export type ReportExpense = {
  id: string;
  spent_on: string;
  category: string;
  description: string | null;
  amount: number;
  staff: { name: string } | null;
};

export type Report = {
  /** Visits that arrived in the period, cancelled ones included (marked). */
  visits: ReportVisit[];
  /** Payments taken in the period (for any visit). */
  payments: ReportPayment[];
  expenses: ReportExpense[];
  items: ItemSold[];
  byType: { type: ItemType | "other"; billed: number; cost: number }[];
  byDoctor: { name: string; visits: number; billed: number; cost: number }[];
  byMethod: { method: PaymentMethod; count: number; amount: number }[];
  totals: {
    visits: number;
    cancelled: number;
    notClosed: number;
    patients: number;
    billed: number;
    discounts: number;
    itemCosts: number;
    grossProfit: number;
    expenses: number;
    netProfit: number;
    received: number;
    /** Still owed on the period's visits. */
    owed: number;
    /** Bill lines of vaccines, medications and products whose item has no cost entered yet. */
    linesWithoutCost: number;
  };
  newCustomers: number;
  newPets: number;
};

/**
 * Everything the daily and monthly reports show for the period [from, to) (timestamps) and
 * [fromDay, toDay) (dates, for expenses). Sales count on the day the visit arrived; payments on
 * the day they were taken; expenses on their date.
 */
export async function loadReport(
  supabase: Client,
  period: { from: string; to: string; fromDay: string; toDay: string },
): Promise<Report> {
  // Monthly expenses (rent, salaries...) of a new month go in on its 1st, before they are counted.
  const { error: generateError } = await supabase.rpc("generate_recurring_expenses");
  if (generateError) console.error("generate_recurring_expenses failed", generateError);
  const [visitRows, payments, expenses, costRows, newCustomers, newPets] = await Promise.all([
    allRows<{
      id: string;
      status: VisitStatus;
      counter_sale: boolean;
      reason: string;
      arrived_at: string;
      receipt_no: string | null;
      pet_id: string;
      pet: { name: string } | null;
      owner: { first_name: string; last_name: string } | null;
      doctor: { name: string } | null;
      invoice_items: {
        catalog_item_id: string | null;
        description: string;
        qty: number;
        discount: number;
        line_total: number | null;
        created_at: string;
        catalog_item: { name: string; type: ItemType } | null;
      }[];
      payments: { amount: number }[];
    }>(
      (from, to) =>
        supabase
          .from("visits")
          .select(
            "id, status, counter_sale, reason, arrived_at, receipt_no, pet_id, pet:pets(name), owner:owners(first_name, last_name), doctor:doctors(name), " +
              "invoice_items(catalog_item_id, description, qty, discount, line_total, created_at, catalog_item:catalog_items(name, type)), payments(amount)",
          )
          .gte("arrived_at", period.from)
          .lt("arrived_at", period.to)
          .order("arrived_at")
          .order("id")
          .range(from, to) as never,
    ),
    allRows<ReportPayment>((from, to) =>
      supabase
        .from("payments")
        .select(
          "id, amount, method, reference, paid_at, visit:visits(id, receipt_no, pet:pets(name), owner:owners(first_name, last_name))",
        )
        .gte("paid_at", period.from)
        .lt("paid_at", period.to)
        .order("paid_at")
        .order("id")
        .range(from, to),
    ),
    allRows<ReportExpense>((from, to) =>
      supabase
        .from("expenses")
        .select("id, spent_on, category, description, amount, staff:staff_members(name)")
        .gte("spent_on", period.fromDay)
        .lt("spent_on", period.toDay)
        .order("spent_on")
        .order("created_at")
        .range(from, to),
    ),
    allRows<CostRow>((from, to) =>
      supabase.from("item_costs").select("catalog_item_id, cost, valid_from").order("valid_from").order("id").range(from, to),
    ),
    supabase
      .from("owners")
      .select("id", { count: "exact", head: true })
      .gte("created_at", period.from)
      .gte("created_at", LEGACY_IMPORT_DONE)
      .lt("created_at", period.to),
    supabase
      .from("pets")
      .select("id", { count: "exact", head: true })
      .gte("created_at", period.from)
      .gte("created_at", LEGACY_IMPORT_DONE)
      .lt("created_at", period.to),
  ]);
  if (newCustomers.error) throw new Error(newCustomers.error.message);
  if (newPets.error) throw new Error(newPets.error.message);

  const costsByItem = new Map<string, CostRow[]>();
  for (const c of costRows) costsByItem.set(c.catalog_item_id, [...(costsByItem.get(c.catalog_item_id) ?? []), c]);

  const items = new Map<string, ItemSold>();
  const byType = new Map<ItemType | "other", { billed: number; cost: number }>();
  const byDoctor = new Map<string, { visits: number; billed: number; cost: number }>();
  let linesWithoutCost = 0;
  let discounts = 0;

  const visits: ReportVisit[] = visitRows.map((v) => {
    const total = v.invoice_items.reduce((sum, i) => sum + (i.line_total ?? 0), 0);
    const paid = v.payments.reduce((sum, p) => sum + p.amount, 0);
    let cost = 0;
    const counted = v.status !== "cancelled";

    for (const i of v.invoice_items) {
      const type = i.catalog_item?.type ?? "other";
      const unitCost = i.catalog_item_id ? costAt(costsByItem.get(i.catalog_item_id), i.created_at) : null;
      const lineCost = unitCost === null ? null : unitCost * i.qty;
      if (lineCost !== null) cost += lineCost;
      if (!counted) continue;

      if (lineCost === null && type !== "service" && type !== "other") linesWithoutCost++;
      discounts += i.discount;

      const key = i.catalog_item_id ?? `text:${i.description.trim().toLowerCase()}`;
      const item = items.get(key) ?? {
        key,
        name: i.catalog_item?.name ?? i.description,
        type,
        qty: 0,
        discount: 0,
        billed: 0,
        cost: null,
      };
      item.qty += i.qty;
      item.discount += i.discount;
      item.billed += i.line_total ?? 0;
      if (lineCost !== null) item.cost = (item.cost ?? 0) + lineCost;
      items.set(key, item);

      const t = byType.get(type) ?? { billed: 0, cost: 0 };
      t.billed += i.line_total ?? 0;
      t.cost += lineCost ?? 0;
      byType.set(type, t);
    }

    if (counted) {
      const name = v.counter_sale ? "Counter sales" : v.doctor?.name ? `Dr ${v.doctor.name}` : "No vet chosen";
      const d = byDoctor.get(name) ?? { visits: 0, billed: 0, cost: 0 };
      d.visits++;
      d.billed += total;
      d.cost += cost;
      byDoctor.set(name, d);
    }

    return {
      id: v.id,
      status: v.status,
      counter_sale: v.counter_sale,
      reason: v.reason,
      arrived_at: v.arrived_at,
      receipt_no: v.receipt_no,
      pet: v.pet,
      owner: v.owner,
      doctor: v.doctor,
      total: cents(total),
      paid: cents(paid),
      balance: cents(total - paid),
      cost: cents(cost),
    };
  });

  const active = visits.filter((v) => v.status !== "cancelled");
  const activeRows = visitRows.filter((v) => v.status !== "cancelled");
  const billed = cents(active.reduce((sum, v) => sum + v.total, 0));
  const itemCosts = cents(active.reduce((sum, v) => sum + v.cost, 0));
  const expenseTotal = cents(expenses.reduce((sum, e) => sum + e.amount, 0));
  const received = cents(payments.reduce((sum, p) => sum + p.amount, 0));
  const methods: PaymentMethod[] = ["cash", "card", "transfer", "other"];

  return {
    visits,
    payments,
    expenses,
    items: [...items.values()]
      .map((i) => ({
        ...i,
        qty: cents(i.qty),
        discount: cents(i.discount),
        billed: cents(i.billed),
        cost: i.cost === null ? null : cents(i.cost),
      }))
      .sort((a, b) => b.billed - a.billed),
    byType: [...byType.entries()]
      .map(([type, t]) => ({
        type,
        billed: cents(t.billed),
        cost: cents(t.cost),
      }))
      .sort((a, b) => b.billed - a.billed),
    byDoctor: [...byDoctor.entries()]
      .map(([name, d]) => ({
        name,
        visits: d.visits,
        billed: cents(d.billed),
        cost: cents(d.cost),
      }))
      .sort((a, b) => b.billed - a.billed),
    byMethod: methods
      .map((method) => {
        const rows = payments.filter((p) => p.method === method);
        return {
          method,
          count: rows.length,
          amount: cents(rows.reduce((sum, p) => sum + p.amount, 0)),
        };
      })
      .filter((m) => m.count > 0),
    totals: {
      // Bills opened at the counter without a visit count as money, not as visits or patients.
      visits: active.filter((v) => !v.counter_sale).length,
      cancelled: visits.length - active.length,
      notClosed: active.filter((v) => v.status !== "closed").length,
      patients: new Set(activeRows.filter((v) => !v.counter_sale).map((v) => v.pet_id)).size,
      billed,
      discounts: cents(discounts),
      itemCosts,
      grossProfit: cents(billed - itemCosts),
      expenses: expenseTotal,
      netProfit: cents(billed - itemCosts - expenseTotal),
      received,
      owed: cents(active.reduce((sum, v) => sum + Math.max(v.balance, 0), 0)),
      linesWithoutCost,
    },
    newCustomers: newCustomers.count ?? 0,
    newPets: newPets.count ?? 0,
  };
}

export type DayMoney = {
  /** Bills of the visits and counter sales that arrived in the period, cancelled ones left out. */
  sales: number;
  /** Payments taken in the period (for any visit), oldest first. */
  payments: {
    id: string;
    visit_id: string;
    amount: number;
    method: PaymentMethod;
    reference: string | null;
    paid_at: string;
    visit: { receipt_no: string | null } | null;
  }[];
  /** Expenses entered at reception that day, oldest first. */
  expenses: { id: string; description: string | null; amount: number; from_cash_box: boolean }[];
};

/**
 * Sales and payments of [from, to) for reception's daily cash page, counted as in loadReport, and the expenses
 * reception entered on `day`. The admin's own expenses (salaries, rent...) are left out, for admins too.
 */
export async function loadDayMoney(
  supabase: Client,
  period: { from: string; to: string; day: string },
): Promise<DayMoney> {
  const [visits, payments, expenses] = await Promise.all([
    allRows<{ invoice_items: { line_total: number | null }[] }>((from, to) =>
      supabase
        .from("visits")
        .select("id, invoice_items(line_total)")
        .neq("status", "cancelled")
        .gte("arrived_at", period.from)
        .lt("arrived_at", period.to)
        .order("arrived_at")
        .order("id")
        .range(from, to),
    ),
    allRows<DayMoney["payments"][number]>((from, to) =>
      supabase
        .from("payments")
        .select("id, visit_id, amount, method, reference, paid_at, visit:visits(receipt_no)")
        .gte("paid_at", period.from)
        .lt("paid_at", period.to)
        .order("paid_at")
        .order("id")
        .range(from, to),
    ),
    allRows<DayMoney["expenses"][number]>((from, to) =>
      supabase
        .from("expenses")
        .select("id, description, amount, from_cash_box")
        .eq("at_reception", true)
        .eq("spent_on", period.day)
        .order("created_at")
        .order("id")
        .range(from, to),
    ),
  ]);
  return {
    sales: cents(visits.reduce((sum, v) => sum + v.invoice_items.reduce((s, i) => s + (i.line_total ?? 0), 0), 0)),
    payments,
    expenses,
  };
}
