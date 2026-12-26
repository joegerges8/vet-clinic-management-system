import type { Database } from "@/lib/supabase/database.types";

export type VisitStatus = Database["public"]["Enums"]["visit_status"];

/** Statuses of a visit that is still in progress (the database allows one per pet). */
export const OPEN_STATUSES: VisitStatus[] = ["waiting", "in_consultation", "ready_for_payment"];

/** The reason kept on a bill opened at the counter without a visit. */
export const COUNTER_SALE_REASON = "Counter sale";

/** A visit's reason as shown on screen: visits imported from the old system read just "Visit". */
export function visitReason(reason: string): string {
  return reason === "Visit (old system)" ? "Visit" : reason;
}

/** How each visit status is named on screen. */
export const VISIT_STATUS_LABEL: Record<VisitStatus, string> = {
  waiting: "Waiting",
  in_consultation: "With the vet",
  ready_for_payment: "Ready to pay",
  closed: "Closed",
  cancelled: "Cancelled",
};

/** Badge colours per status (Tailwind classes). */
export const VISIT_STATUS_CLASS: Record<VisitStatus, string> = {
  waiting: "bg-amber-100 text-amber-900",
  in_consultation: "bg-sky-100 text-sky-900",
  ready_for_payment: "bg-violet-100 text-violet-900",
  closed: "bg-emerald-100 text-emerald-900",
  cancelled: "bg-zinc-100 text-zinc-600",
};

/**
 * Statuses in which the medical record and the bill can still be changed: during the consultation,
 * and after the vet finishes until the visit is closed (vet and reception can still correct it).
 */
export const EDITABLE_STATUSES: VisitStatus[] = ["in_consultation", "ready_for_payment"];
