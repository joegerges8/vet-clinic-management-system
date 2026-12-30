import { z } from "zod";

/** Kinds of running expense (the database checks the same list). */
export const EXPENSE_CATEGORIES = [
  "salaries",
  "rent",
  "electricity",
  "water",
  "internet_phone",
  "stock",
  "supplies",
  "maintenance",
  "other",
] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export const EXPENSE_CATEGORY_LABEL: Record<ExpenseCategory, string> = {
  salaries: "Staff salaries",
  rent: "Rent",
  electricity: "Electricity",
  water: "Water",
  internet_phone: "Internet & phone",
  stock: "Supplier goods",
  supplies: "Supplies",
  maintenance: "Maintenance",
  other: "Other",
};

/** Kinds that usually come back every month: "Repeat every month" starts ticked for them. */
export const MONTHLY_BY_DEFAULT: readonly ExpenseCategory[] = ["salaries", "rent", "electricity", "water", "internet_phone"];

export const expenseSchema = z.object({
  spentOn: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Choose the date."),
  category: z.enum(EXPENSE_CATEGORIES, {
    error: "Choose the kind of expense.",
  }),
  description: z.string().trim().max(200, "Keep the note under 200 characters."),
  /** Who was paid, for a salary; empty otherwise. */
  staffMemberId: z.union([z.literal(""), z.uuid()]),
  amount: z
    .string()
    .trim()
    .transform((v) => v.replace(",", "."))
    .refine((v) => /^\d+(\.\d{1,2})?$/.test(v), "The amount must be like 12 or 12.50.")
    .transform(Number)
    .refine((v) => v > 0, "The amount must be more than 0.")
    .refine((v) => v <= 10_000_000, "The amount is too large."),
  /** Copy it onto the 1st of every coming month, same amount, until changed or stopped. */
  repeat: z.boolean(),
});
export type ExpenseInput = z.input<typeof expenseSchema>;

/** An expense entered at reception, always dated today: written in their own words, without a kind. */
export const dailyExpenseSchema = z.object({
  description: z.string().trim().min(1, "Enter what the expense is.").max(200, "Keep it under 200 characters."),
  amount: expenseSchema.shape.amount,
  /** Paid with cash from the box: taken off the day's cash. */
  fromCashBox: z.boolean(),
});
export type DailyExpenseInput = z.input<typeof dailyExpenseSchema>;

/** "YYYY-MM" is a real month. */
export const isMonth = (v: unknown): v is string => typeof v === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);

/** "2026-12" plus a number of months. */
export function addMonths(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
}

// ---------------------------------------------------------------------------
// Payroll: the people the clinic pays a salary to (not logins: the vets share one)
// ---------------------------------------------------------------------------

export const STAFF_ROLES = ["vet", "reception", "assistant", "cleaner", "other"] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

export const STAFF_ROLE_LABEL: Record<StaffRole, string> = {
  vet: "Vet",
  reception: "Reception",
  assistant: "Assistant",
  cleaner: "Cleaner",
  other: "Other",
};

/** A salary as typed ("1200", "1200,50"). */
const salaryText = z
  .string()
  .trim()
  .transform((v) => v.replace(",", "."))
  .refine((v) => /^\d+(\.\d{1,2})?$/.test(v), "Enter each salary, like 1200 or 1200.50 (or untick the person).")
  .refine((v) => Number(v) > 0 && Number(v) <= 10_000_000, "Each salary must be more than 0.");

export const staffMemberSchema = z.object({
  name: z.string().trim().min(1, "Enter the name.").max(80, "Keep the name under 80 characters."),
  role: z.enum(STAFF_ROLES, { error: "Choose the job." }),
});
export type StaffMemberInput = z.input<typeof staffMemberSchema>;

/** Paying several salaries at once: one expense per person. */
export const salaryPaymentSchema = z.object({
  spentOn: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Choose the date."),
  description: z.string().trim().max(200, "Keep the note under 200 characters."),
  lines: z
    .array(z.object({ staffMemberId: z.uuid(), amount: salaryText }))
    .min(1, "Tick at least one person to pay.")
    .max(100),
  /** Pay the same salaries on the 1st of every coming month. */
  repeat: z.boolean(),
});
export type SalaryPaymentInput = z.input<typeof salaryPaymentSchema>;
