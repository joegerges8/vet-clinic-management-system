import { io } from "next/cache";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { cents, PAYMENT_METHOD_LABEL, type PaperSize, type PrintDoc } from "@/lib/billing";
import { formatDate, formatMoney, formatPhone, formatTime } from "@/lib/format";
import { isUuid } from "@/lib/owner";
import { createClient } from "@/lib/supabase/server";
import { addDays } from "@/lib/vet";
import { visitReason } from "@/lib/visit";

import { PrintToolbar } from "./print-toolbar";

export const metadata: Metadata = { title: "Print" };

/**
 * Printouts of a visit, printed from the browser:
 * - receipt: clinic, receipt number, customer and pet, items, totals, payments, next appointment;
 * - visit summary for the owner: vaccines and next due dates, medications, the vet's advice, next appointment.
 * Two paper sizes: 80 mm receipt printer and A4.
 */
export default async function PrintVisitPage({ params, searchParams }: PageProps<"/print/visits/[id]">) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const query = await searchParams;
  const doc: PrintDoc = query.doc === "summary" ? "summary" : "receipt";
  const sizeChosen = query.size === "a4" || query.size === "80mm";
  const size: PaperSize = query.size === "a4" ? "a4" : "80mm";
  const autoPrint = query.print === "1";

  const supabase = await createClient();
  await io(); // the date is read below: keep it out of the prerender
  const [{ data: visit }, { data: clinic }, { data: items }, { data: payments }, { data: vaccinations }, { data: prescriptions }] =
    await Promise.all([
      supabase
        .from("visits")
        .select(
          "id, status, counter_sale, reason, arrived_at, ready_at, closed_at, receipt_no, pet_id, doctor:doctors(name), pet:pets(name, species, breed), owner:owners(first_name, last_name, phone), consultation:consultations(follow_up_days, owner_advice)",
        )
        .eq("id", id)
        .maybeSingle(),
      supabase.from("clinic_settings").select("name, address, phone, receipt_footer").maybeSingle(),
      supabase.from("invoice_items").select("id, description, qty, unit_price, discount, line_total").eq("visit_id", id).order("created_at"),
      supabase.from("payments").select("id, amount, method, paid_at").eq("visit_id", id).order("paid_at"),
      supabase.from("vaccinations").select("id, vaccine_name, next_due_date").eq("visit_id", id).order("created_at"),
      supabase
        .from("prescriptions")
        .select("id, medication, dose, frequency, duration, route, instructions")
        .eq("visit_id", id)
        .order("created_at"),
    ]);
  if (!visit || !visit.pet || !visit.owner) notFound();

  const { data: nextAppointment } = await supabase
    .from("appointments")
    .select("scheduled_at")
    .eq("pet_id", visit.pet_id)
    .in("status", ["scheduled", "confirmed"])
    .gt("scheduled_at", new Date().toISOString())
    .order("scheduled_at")
    .limit(1)
    .maybeSingle();

  const total = cents((items ?? []).reduce((sum, i) => sum + (i.line_total ?? 0), 0));
  const discounts = cents((items ?? []).reduce((sum, i) => sum + i.discount, 0));
  const paid = cents((payments ?? []).reduce((sum, p) => sum + p.amount, 0));
  const balance = cents(total - paid);

  // Next appointment if booked; otherwise the vet's "come back in X days".
  const followUp = visit.consultation?.follow_up_days;
  const visitDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Beirut" }).format(new Date(visit.ready_at ?? visit.arrived_at));
  const next = visit.counter_sale
    ? null
    : nextAppointment
    ? `${formatDate(nextAppointment.scheduled_at)} at ${formatTime(nextAppointment.scheduled_at)}`
    : followUp
      ? `Please come back around ${formatDate(addDays(visitDay, followUp))} (in ${followUp} days). Call us to book.`
      : null;

  const small = size === "80mm";
  const clinicName = clinic?.name || "Vet Clinic";
  const pet = `${visit.pet.name} (${visit.pet.species === "cat" ? "cat" : "dog"}${visit.pet.breed ? `, ${visit.pet.breed}` : ""})`;
  const owner = `${visit.owner.first_name} ${visit.owner.last_name}`;
  const ownerPhone = visit.owner.phone !== "0" ? formatPhone(visit.owner.phone) : "";

  return (
    <>
      {/* Paper size and margins for the browser's print dialog. */}
      <style>{small ? "@page { margin: 2mm; }" : "@page { size: A4; margin: 15mm; }"}</style>
      <PrintToolbar visitId={visit.id} doc={doc} size={size} sizeChosen={sizeChosen} autoPrint={autoPrint} />

      <div className="py-6 print:py-0">
        <article
          className={
            "mx-auto bg-white text-black shadow-sm print:shadow-none " +
            (small ? "w-[72mm] p-[3mm] text-[11px] leading-snug print:p-0" : "w-[180mm] p-[15mm] text-sm print:w-auto print:p-0")
          }
        >
          {/* Clinic */}
          <header className={small ? "mb-2 border-b border-dashed border-black pb-2 text-center" : "mb-6 flex items-start justify-between border-b pb-4"}>
            <div>
              <div className={small ? "text-sm font-bold" : "text-xl font-bold"}>{clinicName}</div>
              {clinic?.address && <div className="whitespace-pre-line">{clinic.address}</div>}
              {clinic?.phone && <div>Tel. {clinic.phone}</div>}
            </div>
            {!small && (
              <div className="text-right">
                <div className="text-lg font-semibold">{doc === "receipt" ? "Receipt" : "Visit summary"}</div>
                {doc === "receipt" && <ReceiptNo no={visit.receipt_no} />}
                <div>{formatDate(visit.arrived_at)}</div>
              </div>
            )}
          </header>
          {small && (
            <div className="mb-2 text-center">
              <div className="font-bold uppercase">{doc === "receipt" ? "Receipt" : "Visit summary"}</div>
              {doc === "receipt" && <ReceiptNo no={visit.receipt_no} />}
              <div>
                {formatDate(visit.arrived_at)} {formatTime(visit.closed_at ?? visit.arrived_at)}
              </div>
            </div>
          )}

          {/* Customer and pet */}
          <dl className={small ? "mb-2 space-y-0.5" : "mb-6 grid grid-cols-2 gap-x-8 gap-y-1"}>
            <Row label="Customer" small={small}>
              {owner}
              {ownerPhone && !small && <span className="text-zinc-600"> · {ownerPhone}</span>}
            </Row>
            {!visit.counter_sale && (
              <Row label="Pet" small={small}>
                {pet}
              </Row>
            )}
            {visit.doctor?.name && (
              <Row label="Vet" small={small}>
                Dr {visit.doctor.name}
              </Row>
            )}
            {doc === "summary" && (
              <Row label="Reason" small={small}>
                {visitReason(visit.reason)}
              </Row>
            )}
          </dl>

          {doc === "receipt" ? (
            <>
              {small ? (
                <div className="border-t border-dashed border-black pt-1">
                  {(items ?? []).map((i) => (
                    <div key={i.id} className="py-0.5">
                      <div>{i.description}</div>
                      <div className="flex justify-between tabular-nums">
                        <span>
                          {i.qty} × {formatMoney(i.unit_price)}
                          {i.discount > 0 && ` −${formatMoney(i.discount)}`}
                        </span>
                        <span>{formatMoney(i.line_total)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <table className="mb-4 w-full">
                  <thead>
                    <tr className="border-b text-left text-xs text-zinc-600">
                      <th className="py-1.5 font-medium">Item</th>
                      <th className="py-1.5 text-right font-medium">Qty</th>
                      <th className="py-1.5 text-right font-medium">Unit price</th>
                      <th className="py-1.5 text-right font-medium">Discount</th>
                      <th className="py-1.5 text-right font-medium">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {(items ?? []).map((i) => (
                      <tr key={i.id}>
                        <td className="py-1.5">{i.description}</td>
                        <td className="py-1.5 text-right tabular-nums">{i.qty}</td>
                        <td className="py-1.5 text-right tabular-nums">{formatMoney(i.unit_price)}</td>
                        <td className="py-1.5 text-right tabular-nums">{i.discount > 0 ? `−${formatMoney(i.discount)}` : ""}</td>
                        <td className="py-1.5 text-right tabular-nums">{formatMoney(i.line_total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {(items ?? []).length === 0 && <p className="py-1 text-zinc-600">Nothing billed.</p>}

              <div className={small ? "mt-1 border-t border-dashed border-black pt-1" : "ml-auto w-72 space-y-0.5"}>
                {discounts > 0 && <Money label="Discounts" value={-discounts} />}
                <Money label="Total" value={total} bold />
                {(payments ?? []).map((p) => (
                  <Money
                    key={p.id}
                    label={`Paid, ${PAYMENT_METHOD_LABEL[p.method].toLowerCase()}${formatDate(p.paid_at) !== formatDate(visit.arrived_at) ? ` (${formatDate(p.paid_at)})` : ""}`}
                    value={p.amount}
                  />
                ))}
                <Money label={balance < 0 ? "Overpaid" : "Balance due"} value={Math.abs(balance)} bold />
              </div>
            </>
          ) : (
            <div className={small ? "space-y-2" : "space-y-5"}>
              <Section title="Vaccines given" small={small}>
                {vaccinations && vaccinations.length > 0 ? (
                  <ul className="space-y-0.5">
                    {vaccinations.map((v) => (
                      <li key={v.id}>
                        <span className="font-medium">{v.vaccine_name}</span>
                        {v.next_due_date && <> · next dose {formatDate(v.next_due_date)}</>}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-zinc-600">None this visit.</p>
                )}
              </Section>

              <Section title="Medications" small={small}>
                {prescriptions && prescriptions.length > 0 ? (
                  <ul className={small ? "space-y-1" : "space-y-2"}>
                    {prescriptions.map((p) => (
                      <li key={p.id}>
                        <div className="font-medium">{p.medication}</div>
                        <div>{[p.dose, p.frequency, p.duration && `for ${p.duration}`, p.route].filter(Boolean).join(" · ")}</div>
                        {p.instructions && <div className="italic">{p.instructions}</div>}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-zinc-600">None.</p>
                )}
              </Section>

              {visit.consultation?.owner_advice && (
                <Section title="Advice from the vet" small={small}>
                  <p className="whitespace-pre-line">{visit.consultation.owner_advice}</p>
                </Section>
              )}
            </div>
          )}

          {next && (
            <div className={small ? "mt-2 border-t border-dashed border-black pt-1" : "mt-6 rounded border p-3"}>
              <span className="font-semibold">Next appointment: </span>
              {next}
            </div>
          )}

          <footer className={small ? "mt-3 text-center" : "mt-8 border-t pt-3 text-center text-zinc-600"}>
            {doc === "summary" && clinic?.phone && <div>Questions? Call us on {clinic.phone}.</div>}
            {clinic?.receipt_footer && <div className="whitespace-pre-line">{clinic.receipt_footer}</div>}
          </footer>
        </article>
      </div>
    </>
  );
}

function ReceiptNo({ no }: { no: string | null }) {
  return no ? <div>No. {no}</div> : <div className="font-medium">Not final: visit not closed yet</div>;
}

function Row({ label, small, children }: { label: string; small: boolean; children: ReactNode }) {
  return small ? (
    <div>
      <span className="font-semibold">{label}: </span>
      {children}
    </div>
  ) : (
    <div>
      <dt className="text-xs text-zinc-500">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function Money({ label, value, bold = false }: { label: string; value: number; bold?: boolean }) {
  return (
    <div className={`flex justify-between gap-2 tabular-nums ${bold ? "font-bold" : ""}`}>
      <span>{label}</span>
      <span>{formatMoney(value)}</span>
    </div>
  );
}

function Section({ title, small, children }: { title: string; small: boolean; children: ReactNode }) {
  return (
    <section>
      <h2 className={small ? "font-bold uppercase" : "mb-1 border-b pb-1 font-semibold"}>{title}</h2>
      {children}
    </section>
  );
}
