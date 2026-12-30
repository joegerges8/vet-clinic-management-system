import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import type { Metadata } from "next";
import { io } from "next/cache";
import Link from "next/link";

import { addMonths, isMonth } from "@/lib/expenses";
import { todayInBeirut } from "@/lib/pet";
import { createClient } from "@/lib/supabase/server";

import { ExpensesTable } from "./expenses-table";

export const metadata: Metadata = { title: "Expenses" };

const monthLabel = new Intl.DateTimeFormat("en-GB", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const iconLink = "inline-flex size-8 items-center justify-center rounded-lg border bg-white hover:bg-zinc-50";

/** Admin: the clinic's running expenses (salaries, rent, bills...), one month at a time. */
export default async function ExpensesPage({ searchParams }: PageProps<"/admin/expenses">) {
  const query = await searchParams;
  await io(); // today's date is read below: keep it out of the prerender
  const today = todayInBeirut();
  const thisMonth = today.slice(0, 7);
  const month = isMonth(query.month) && query.month <= thisMonth ? query.month : thisMonth;

  const supabase = await createClient();
  // On the first visit of a new month, the monthly expenses (rent, salaries...) are added on its 1st.
  const { error: generateError } = await supabase.rpc("generate_recurring_expenses");
  if (generateError) console.error("generate_recurring_expenses failed", generateError);
  const [{ data, error }, { data: staff, error: staffError }, { data: monthly, error: monthlyError }] = await Promise.all([
    supabase
      .from("expenses")
      .select("id, spent_on, category, description, amount, staff_member_id, recurring_expense_id, at_reception")
      .gte("spent_on", `${month}-01`)
      .lt("spent_on", `${addMonths(month, 1)}-01`)
      .order("spent_on", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase.from("staff_members").select("id, name, role, monthly_salary, active").order("name"),
    supabase
      .from("recurring_expenses")
      .select("id, category, description, amount, staff_member_id")
      .eq("active", true)
      .order("category")
      .order("created_at"),
  ]);

  return (
    <div className="max-w-5xl space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div>
          <h1 className="text-2xl font-medium tracking-[-0.02em]">Expenses</h1>
          <p className="text-sm text-muted-foreground">
            Salaries, rent, electricity, water and other running costs. They are taken off the dashboard&apos;s net profit for
            their month. Monthly ones are added again on the 1st of every month.
          </p>
        </div>
        <div className="ml-auto flex items-center gap-1">
          <Link href={`/admin/expenses?month=${addMonths(month, -1)}`} className={iconLink} aria-label="Previous month">
            <ChevronLeftIcon className="size-4" />
          </Link>
          <span className="w-36 text-center text-sm font-medium">{monthLabel.format(new Date(`${month}-01T00:00:00Z`))}</span>
          {month < thisMonth ? (
            <Link href={`/admin/expenses?month=${addMonths(month, 1)}`} className={iconLink} aria-label="Next month">
              <ChevronRightIcon className="size-4" />
            </Link>
          ) : (
            <span className={iconLink + " pointer-events-none opacity-40"}>
              <ChevronRightIcon className="size-4" />
            </span>
          )}
          {month !== thisMonth && (
            <Link href="/admin/expenses" className="ml-1 text-sm text-primary hover:underline">
              This month
            </Link>
          )}
        </div>
      </div>

      {error || staffError || monthlyError ? (
        <p className="text-sm text-destructive">
          The expenses could not be loaded: {(error ?? staffError ?? monthlyError)?.message}
        </p>
      ) : (
        <ExpensesTable
          key={month}
          expenses={data ?? []}
          staff={staff ?? []}
          monthly={monthly ?? []}
          // New expenses default to today in this month, or the 1st of a past month.
          defaultDate={month === thisMonth ? today : `${month}-01`}
          maxDate={today}
        />
      )}
    </div>
  );
}
