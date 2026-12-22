import { ChevronLeftIcon, MessageSquareIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { BillEditor } from "@/components/bill-editor";
import { ComingSoon } from "@/components/coming-soon";
import { formatDate, formatTime } from "@/lib/format";
import { isUuid } from "@/lib/owner";
import { todayInBeirut } from "@/lib/pet";
import { createClient } from "@/lib/supabase/server";
import { addDays, type CatalogOption } from "@/lib/vet";
import { cents } from "@/lib/billing";
import { EDITABLE_STATUSES, VISIT_STATUS_CLASS, VISIT_STATUS_LABEL } from "@/lib/visit";

import { PaymentPanel } from "./payment-panel";

export const metadata: Metadata = { title: "Checkout" };

/**
 * Checkout: what the vet did, the vet's message, and the bill, which reception can still change
 * (add from the price list, quantity, discount, remove lines) until the visit is closed;
 * then payments, printing and closing the visit.
 */
export default async function CheckoutPage({ params }: PageProps<"/reception/visits/[id]/checkout">) {
  const { id } = await params;
  if (!isUuid(id)) notFound();

  const supabase = await createClient();
  const [
    { data: visit },
    { data: items },
    { data: vaccinations },
    { data: prescriptions },
    { data: catalogRows },
    { data: payments },
  ] =
    await Promise.all([
      supabase
        .from("visits")
        .select(
          "id, status, reason, arrived_at, ready_at, receipt_no, owner_id, doctor:doctors(name), pet:pets(name, species), owner:owners(first_name, last_name), consultation:consultations(diagnosis, follow_up_days, reception_message)",
        )
        .eq("id", id)
        .maybeSingle(),
      supabase
        .from("invoice_items")
        .select("id, description, qty, unit_price, discount, line_total")
        .eq("visit_id", id)
        .order("created_at"),
      supabase.from("vaccinations").select("vaccine_name, next_due_date").eq("visit_id", id).order("created_at"),
      supabase.from("prescriptions").select("medication, dose, frequency, duration").eq("visit_id", id).order("created_at"),
      supabase.from("catalog_items").select("id, name, type, price, unit, vaccine_valid_days").eq("active", true).order("name"),
      supabase.from("payments").select("id, amount, method, reference, paid_at").eq("visit_id", id).order("paid_at"),
    ]);
  if (!visit || !visit.pet || !visit.owner) notFound();

  const today = todayInBeirut();
  const catalog: CatalogOption[] = (catalogRows ?? []).map((c) => ({
    id: c.id,
    name: c.name,
    type: c.type,
    price: c.price,
    unit: c.unit,
    validDays: c.vaccine_valid_days,
  }));
  const c = visit.consultation;
  const editable = EDITABLE_STATUSES.includes(visit.status);
  // Same sums as the visit_balance view, from the rows already loaded.
  const total = cents((items ?? []).reduce((sum, i) => sum + (i.line_total ?? 0), 0));
  const paid = cents((payments ?? []).reduce((sum, p) => sum + p.amount, 0));

  return (
    <div className="max-w-4xl space-y-5">
      <div className="space-y-1">
        <Link href="/reception" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ChevronLeftIcon className="size-4" /> Waiting board
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold">Checkout: {visit.pet.name}</h1>
          <Link href={`/customers/${visit.owner_id}`} className="text-muted-foreground hover:underline">
            {visit.owner.first_name} {visit.owner.last_name}
          </Link>
          <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${VISIT_STATUS_CLASS[visit.status]}`}>
            {VISIT_STATUS_LABEL[visit.status]}
          </span>
          <span className="text-sm text-muted-foreground">
            {formatDate(visit.arrived_at)} {formatTime(visit.arrived_at)}
            {visit.doctor?.name && ` · Dr ${visit.doctor.name}`}
          </span>
        </div>
      </div>

      {c?.reception_message && (
        <p className="flex items-start gap-2 rounded-xl border border-sky-200 bg-sky-50 p-3 text-sm text-sky-950">
          <MessageSquareIcon className="mt-0.5 size-4 shrink-0" />
          <span>
            <span className="font-medium">Message from {visit.doctor?.name ? `Dr ${visit.doctor.name}` : "the vet"}:</span>{" "}
            {c.reception_message}
          </span>
        </p>
      )}

      <section className="grid gap-x-8 gap-y-3 rounded-xl border bg-white p-4 text-sm sm:grid-cols-2">
        <Item label="Reason">{visit.reason}</Item>
        <Item label="Diagnosis">{c?.diagnosis || "—"}</Item>
        <Item label="Vaccines given">
          {vaccinations && vaccinations.length > 0
            ? vaccinations
                .map((v) => v.vaccine_name + (v.next_due_date ? ` (next ${formatDate(v.next_due_date)})` : ""))
                .join(", ")
            : "—"}
        </Item>
        <Item label="Prescriptions">
          {prescriptions && prescriptions.length > 0
            ? prescriptions.map((p) => [p.medication, p.dose, p.frequency, p.duration].filter(Boolean).join(" ")).join("; ")
            : "—"}
        </Item>
        {c?.follow_up_days && (
          <Item label="Come back">
            In {c.follow_up_days} days, around {formatDate(addDays(today, c.follow_up_days))}
          </Item>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Bill</h2>
        <div className="rounded-xl border bg-white p-4">
          {!editable && (
            <p className="mb-3 text-sm text-muted-foreground">
              {visit.status === "waiting" ? "The vet has not started this visit yet." : `This visit is ${VISIT_STATUS_LABEL[visit.status].toLowerCase()}; its bill can no longer be changed.`}
            </p>
          )}
          <BillEditor
            visitId={visit.id}
            readOnly={!editable}
            items={items ?? []}
            catalog={catalog}
            emptyText="The vet did not bill anything. Add items from the price list."
            note="Items added here, e.g. food bought at the counter, go on the same bill. The pencil changes a line's quantity or discount."
          />
        </div>
      </section>

      {visit.status !== "cancelled" && (
        <section className="space-y-2">
          <h2 className="text-lg font-semibold">Payment</h2>
          <div className="rounded-xl border bg-white p-4">
            <PaymentPanel
              visitId={visit.id}
              status={visit.status}
              total={total}
              paid={paid}
              balance={cents(total - paid)}
              payments={payments ?? []}
              receiptNo={visit.receipt_no}
            />
          </div>
        </section>
      )}

      <ComingSoon phase="Phase 5" items={["Book the next appointment, with the suggested date"]} />
    </div>
  );
}

function Item({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div>{children}</div>
    </div>
  );
}
