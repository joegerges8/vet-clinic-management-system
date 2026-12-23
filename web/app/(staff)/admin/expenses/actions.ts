"use server";

import { revalidatePath } from "next/cache";

import { requireRole } from "@/lib/auth";
import {
  expenseSchema,
  salaryPaymentSchema,
  staffMemberSchema,
  type ExpenseInput,
  type SalaryPaymentInput,
  type StaffMemberInput,
} from "@/lib/expenses";
import { isUuid } from "@/lib/owner";
import { createClient } from "@/lib/supabase/server";

export type ExpenseResult = { ok: true } | { error: string; field?: keyof ExpenseInput };

function refresh() {
  revalidatePath("/admin/expenses");
  revalidatePath("/admin");
}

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

  const row = {
    spent_on: parsed.data.spentOn,
    category: parsed.data.category,
    description: parsed.data.description || null,
    amount: parsed.data.amount,
    // Only a salary names who was paid.
    staff_member_id: parsed.data.category === "salaries" && parsed.data.staffMemberId ? parsed.data.staffMemberId : null,
  };
  const supabase = await createClient();
  const { error, count } =
    id === null
      ? await supabase.from("expenses").insert(row, { count: "exact" })
      : await supabase.from("expenses").update(row, { count: "exact" }).eq("id", id);
  if (error || !count) {
    if (error) console.error("saveExpense failed", error);
    return { error: "The expense could not be saved. Try again." };
  }

  refresh();
  return { ok: true };
}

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

/** Pays several salaries on one date: one expense per person ticked. */
export async function paySalaries(input: SalaryPaymentInput): Promise<{ ok: true; count: number } | { error: string }> {
  await requireRole(["admin"]);
  const parsed = salaryPaymentSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form." };

  const supabase = await createClient();
  const rows = parsed.data.lines.map((l) => ({
    spent_on: parsed.data.spentOn,
    category: "salaries",
    staff_member_id: l.staffMemberId,
    amount: Number(l.amount),
    description: parsed.data.description || null,
  }));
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
