"use server";

import { revalidatePath } from "next/cache";

import { requireRole } from "@/lib/auth";
import { dailyExpenseSchema, type DailyExpenseInput } from "@/lib/expenses";
import { isUuid } from "@/lib/owner";
import { todayInBeirut } from "@/lib/pet";
import { createClient } from "@/lib/supabase/server";

export type DailyExpenseResult = { ok: true } | { error: string; field?: string };

const LOCKED = "This expense can no longer be changed here. Ask the administrator.";

function refresh() {
  revalidatePath("/reception/expenses");
  revalidatePath("/reception/cash");
  revalidatePath("/admin", "layout"); // dashboard, expenses and reports
}

/** Adds an expense of today (id null) or changes one of today's. The database enforces the same limits. */
export async function saveDailyExpense(id: string | null, input: DailyExpenseInput): Promise<DailyExpenseResult> {
  await requireRole(["reception"]);
  if (id !== null && !isUuid(id)) return { error: "Unknown expense." };
  const parsed = dailyExpenseSchema.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { error: issue?.message ?? "Check the form.", field: issue?.path[0] as string | undefined };
  }

  const row = {
    description: parsed.data.description,
    amount: parsed.data.amount,
    from_cash_box: parsed.data.fromCashBox,
  };
  const today = todayInBeirut();
  const supabase = await createClient();
  const { error, count } =
    id === null
      ? await supabase.from("expenses").insert(
          // Reception does not choose a kind; the admin can set one, and an edit here keeps it.
          { ...row, category: "other", spent_on: today, at_reception: true },
          { count: "exact" },
        )
      : await supabase
          .from("expenses")
          .update(row, { count: "exact" })
          .eq("id", id)
          .eq("at_reception", true)
          .eq("spent_on", today)
          .is("recurring_expense_id", null);
  if (error) {
    console.error("saveDailyExpense failed", error);
    return { error: "The expense could not be saved. Try again." };
  }
  if (!count) return { error: LOCKED };

  refresh();
  return { ok: true };
}

/** Deletes one of today's expenses. */
export async function deleteDailyExpense(id: string): Promise<DailyExpenseResult> {
  await requireRole(["reception"]);
  if (!isUuid(id)) return { error: "Unknown expense." };

  const supabase = await createClient();
  const { error, count } = await supabase
    .from("expenses")
    .delete({ count: "exact" })
    .eq("id", id)
    .eq("at_reception", true)
    .eq("spent_on", todayInBeirut())
    .is("recurring_expense_id", null);
  if (error) {
    console.error("deleteDailyExpense failed", error);
    return { error: "The expense could not be deleted. Try again." };
  }
  if (!count) return { error: LOCKED };

  refresh();
  return { ok: true };
}
