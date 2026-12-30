"use server";

import type { SupabaseClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";

import { requireRole } from "@/lib/auth";
import {
  addMonths,
  expenseSchema,
  salaryPaymentSchema,
  staffMemberSchema,
  type ExpenseInput,
  type SalaryPaymentInput,
  type StaffMemberInput,
} from "@/lib/expenses";
import { isUuid } from "@/lib/owner";
import type { Database } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

type Client = SupabaseClient<Database>;

export type ExpenseResult = { ok: true } | { error: string; field?: keyof ExpenseInput };

function refresh() {
  revalidatePath("/admin/expenses");
  revalidatePath("/admin");
  revalidatePath("/reception/expenses");
  revalidatePath("/reception/cash");
}

type Template = {
  category: string;
  description: string | null;
  amount: number;
  staff_member_id: string | null;
};

/**
 * Makes an expense come back every month: a new monthly expense, or, for a person's salary,
 * their running one with the new amount. `month` is the month of the expense just saved: the
 * next copy goes on the 1st of the month after. Returns the monthly expense's id.
 */
async function startMonthly(supabase: Client, template: Template, month: string): Promise<string | null> {
  if (template.staff_member_id) {
    const { data: running } = await supabase
      .from("recurring_expenses")
      .select("id, last_month")
      .eq("active", true)
      .eq("staff_member_id", template.staff_member_id)
      .maybeSingle();
    if (running) {
      const { error } = await supabase
        .from("recurring_expenses")
        .update({ ...template, last_month: running.last_month > month ? running.last_month : month })
        .eq("id", running.id);
      if (error) {
        console.error("startMonthly update failed", error);
        return null;
      }
      return running.id;
    }
  }
  const { data, error } = await supabase
    .from("recurring_expenses")
    .insert({ ...template, last_month: month })
    .select("id")
    .single();
  if (error) {
    console.error("startMonthly insert failed", error);
    return null;
  }
  return data.id;
}

/** Names of the people among `staffIds` who already have a salary in `month` (other than `exceptId`). */
async function alreadyPaid(supabase: Client, staffIds: string[], month: string, exceptId?: string): Promise<string[]> {
  let query = supabase
    .from("expenses")
    .select("id, staff:staff_members(name)")
    .eq("category", "salaries")
    .in("staff_member_id", staffIds)
    .gte("spent_on", `${month}-01`)
    .lt("spent_on", `${addMonths(month, 1)}-01`);
  if (exceptId) query = query.neq("id", exceptId);
  const { data } = await query;
  return [...new Set((data ?? []).map((e) => e.staff?.name ?? "Someone"))];
}

const paidMessage = (names: string[]) =>
  `${names.join(", ")} already ${names.length === 1 ? "has" : "have"} a salary this month. Edit that one instead.`;

/** Adds an expense (id null) or changes one. Admin only; the database enforces it too. */
export async function saveExpense(id: string | null, input: ExpenseInput): Promise<ExpenseResult> {
  await requireRole(["admin"]);
  if (id !== null && !isUuid(id)) return { error: "Unknown expense." };
  const parsed = expenseSchema.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return {
      error: issue?.message ?? "Check the form.",
      field: issue?.path[0] as keyof ExpenseInput | undefined,
    };
  }

  const template: Template = {
    category: parsed.data.category,
    description: parsed.data.description || null,
    amount: parsed.data.amount,
    // Only a salary names who was paid.
    staff_member_id:
      parsed.data.category === "salaries" && parsed.data.staffMemberId ? parsed.data.staffMemberId : null,
  };
  const month = parsed.data.spentOn.slice(0, 7);
  const supabase = await createClient();

  // One salary per person per month: paying twice is what counted salaries double.
  if (template.staff_member_id) {
    const names = await alreadyPaid(supabase, [template.staff_member_id], month, id ?? undefined);
    if (names.length) return { error: paidMessage(names), field: "staffMemberId" };
  }

  let recurringId: string | null = null;
  if (id !== null) {
    const { data: current } = await supabase.from("expenses").select("recurring_expense_id").eq("id", id).maybeSingle();
    if (!current) return { error: "Unknown expense." };
    recurringId = current.recurring_expense_id;
  }

  if (recurringId) {
    // A monthly expense: the change carries on into the coming months, or unticking stops it.
    const { error } = await supabase
      .from("recurring_expenses")
      .update(parsed.data.repeat ? { ...template, active: true } : { active: false })
      .eq("id", recurringId);
    if (error) {
      console.error("saveExpense recurring failed", error);
      return {
        error:
          error.code === "23505"
            ? "This person already has a monthly salary. Edit that one instead."
            : "The expense could not be saved. Try again.",
      };
    }
  } else if (parsed.data.repeat) {
    recurringId = await startMonthly(supabase, template, month);
    if (!recurringId) return { error: "The expense could not be saved. Try again." };
  }

  const row = { ...template, spent_on: parsed.data.spentOn, recurring_expense_id: recurringId };
  const { error, count } =
    id === null
      ? await supabase.from("expenses").insert(row, { count: "exact" })
      : await supabase.from("expenses").update(row, { count: "exact" }).eq("id", id);
  if (error || !count) {
    if (error) console.error("saveExpense failed", error);
    return { error: "The expense could not be saved. Try again." };
  }

  // An expense dated in a past month that repeats: fill in the months since.
  await supabase.rpc("generate_recurring_expenses");
  refresh();
  return { ok: true };
}

/** Deletes one month's expense. A monthly one still comes back next month (stop it to end it). */
export async function deleteExpense(id: string): Promise<ExpenseResult> {
  await requireRole(["admin"]);
  if (!isUuid(id)) return { error: "Unknown expense." };

  const supabase = await createClient();
  const { error, count } = await supabase.from("expenses").delete({ count: "exact" }).eq("id", id);
  if (error || !count) {
    if (error) console.error("deleteExpense failed", error);
    return { error: "The expense could not be deleted. Try again." };
  }

  refresh();
  return { ok: true };
}

/** Stops a monthly expense: the months already added stay, no new ones come. */
export async function stopMonthly(recurringId: string): Promise<ExpenseResult> {
  await requireRole(["admin"]);
  if (!isUuid(recurringId)) return { error: "Unknown expense." };

  const supabase = await createClient();
  const { error, count } = await supabase
    .from("recurring_expenses")
    .update({ active: false }, { count: "exact" })
    .eq("id", recurringId);
  if (error || !count) {
    if (error) console.error("stopMonthly failed", error);
    return { error: "It could not be stopped. Try again." };
  }

  refresh();
  return { ok: true };
}

/** Pays several salaries on one date: one expense per person ticked. */
export async function paySalaries(input: SalaryPaymentInput): Promise<{ ok: true; count: number } | { error: string }> {
  await requireRole(["admin"]);
  const parsed = salaryPaymentSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form." };

  const supabase = await createClient();
  const month = parsed.data.spentOn.slice(0, 7);
  const ids = parsed.data.lines.map((l) => l.staffMemberId);
  if (new Set(ids).size !== ids.length) return { error: "Each person can be paid once." };
  const names = await alreadyPaid(supabase, ids, month);
  if (names.length) return { error: paidMessage(names) + " Or untick them." };

  const rows = [];
  for (const l of parsed.data.lines) {
    const template: Template = {
      category: "salaries",
      staff_member_id: l.staffMemberId,
      amount: Number(l.amount),
      description: parsed.data.description || null,
    };
    let recurringId: string | null = null;
    if (parsed.data.repeat) {
      recurringId = await startMonthly(supabase, template, month);
      if (!recurringId) return { error: "The salaries could not be saved. Try again." };
    }
    rows.push({ ...template, spent_on: parsed.data.spentOn, recurring_expense_id: recurringId });
  }
  const { error, count } = await supabase.from("expenses").insert(rows, { count: "exact" });
  if (error || !count) {
    if (error) console.error("paySalaries failed", error);
    return { error: "The salaries could not be saved. Try again." };
  }

  // Remember each amount: it is filled in the next time salaries are paid.
  for (const l of parsed.data.lines) {
    const { error: rememberError } = await supabase
      .from("staff_members")
      .update({ monthly_salary: Number(l.amount) })
      .eq("id", l.staffMemberId);
    if (rememberError) console.error("paySalaries remember failed", rememberError);
  }

  await supabase.rpc("generate_recurring_expenses");
  refresh();
  return { ok: true, count };
}

/** Adds a person to pay (name and job); their salary is remembered once paid. */
export async function addStaffMember(input: StaffMemberInput): Promise<{ ok: true } | { error: string }> {
  await requireRole(["admin"]);
  const parsed = staffMemberSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the name." };

  const supabase = await createClient();
  const { error } = await supabase.from("staff_members").insert({ name: parsed.data.name, role: parsed.data.role });
  if (error) {
    console.error("addStaffMember failed", error);
    return { error: "The person could not be added. Try again." };
  }

  refresh();
  return { ok: true };
}
