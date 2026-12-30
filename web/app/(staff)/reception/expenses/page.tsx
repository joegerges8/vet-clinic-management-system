import type { Metadata } from "next";
import { io } from "next/cache";

import { startOfDayInBeirut } from "@/lib/board";
import { formatDate } from "@/lib/format";
import { todayInBeirut } from "@/lib/pet";
import { createClient } from "@/lib/supabase/server";

import { chosenDay, DayPicker } from "../day-picker";
import { DailyExpenses } from "./daily-expenses";

export const metadata: Metadata = { title: "Daily expenses" };

/**
 * Reception: what was paid out on a day (a supplier, a repair...). Same table as the admin's expenses, so it
 * counts there and in the reports; only what was entered here is shown, and only today's can be changed.
 */
export default async function DailyExpensesPage({ searchParams }: PageProps<"/reception/expenses">) {
  const query = await searchParams;
  await io(); // the date is read below: keep it out of the prerender
  const today = todayInBeirut();
  const day = chosenDay(query.day, today);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("expenses")
    .select("id, description, amount, from_cash_box, recurring_expense_id")
    .eq("at_reception", true)
    .eq("spent_on", day)
    .order("created_at");
  if (error) console.error("daily expenses failed", error);

  return (
    <div className="max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <div>
          <h1 className="text-2xl font-medium tracking-[-0.02em]">Daily expenses</h1>
          <p className="text-sm text-muted-foreground">
            {formatDate(startOfDayInBeirut(day))}
            {day === today ? " (today)" : " · only the administrator can change an earlier day"}
          </p>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-1">
          <DayPicker base="/reception/expenses" day={day} today={today} />
        </div>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          The expenses could not be loaded. Refresh the page to try again.
        </p>
      ) : (
        <DailyExpenses key={day} expenses={data} editable={day === today} />
      )}
    </div>
  );
}
