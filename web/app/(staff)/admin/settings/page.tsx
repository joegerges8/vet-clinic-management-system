import type { Metadata } from "next";

import { ComingSoon } from "@/components/coming-soon";
import { ROLE_LABEL, type Role } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

import { ClinicForm } from "../clinic-form";
import { PageHeader } from "../ui";

export const metadata: Metadata = { title: "Staff & settings" };

/** Admin: staff accounts and the clinic details printed on receipts. */
export default async function SettingsPage() {
  const supabase = await createClient();
  const [{ data: staff, error }, { data: clinic }] = await Promise.all([
    supabase.from("profiles").select("id, full_name, role, active, created_at").order("created_at"),
    supabase.from("clinic_settings").select("name, address, phone, receipt_footer").maybeSingle(),
  ]);

  return (
    <div className="flex max-w-5xl flex-col gap-6">
      <PageHeader title="Staff & settings" subtitle="Who can log in, and the clinic details on receipts and visit summaries." />

      <section className="overflow-hidden rounded-xl border border-border bg-card">
        <h3 className="px-5 pt-5 pb-3 text-lg font-medium tracking-[-0.01em]">Staff accounts</h3>
        {error ? (
          <p className="px-5 pb-5 text-sm text-destructive">Could not load staff: {error.message}</p>
        ) : (
          <table className="w-full text-[0.8125rem]">
            <thead className="border-y border-border bg-muted/50 text-left text-[0.6875rem] tracking-wide text-muted-foreground uppercase">
              <tr>
                <th className="px-5 py-2 font-medium">Name</th>
                <th className="px-5 py-2 font-medium">Role</th>
                <th className="px-5 py-2 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {staff?.map((s) => (
                <tr key={s.id} className="hover:bg-muted/40">
                  <td className="px-5 py-2.5 font-medium">{s.full_name || "(no name)"}</td>
                  <td className="px-5 py-2.5">
                    {s.role ? ROLE_LABEL[s.role as Role] : <span className="text-amber-700">No role yet</span>}
                  </td>
                  <td className="px-5 py-2.5">
                    <span
                      className={
                        "rounded-full px-2 py-0.5 text-[0.625rem] font-semibold " +
                        (s.active ? "bg-[#d1fae5] text-[#065f46]" : "bg-[#f1f5f9] text-[#475569]")
                      }
                    >
                      {s.active ? "Active" : "Disabled"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="rounded-xl border border-border bg-card">
        <h3 className="px-5 pt-5 text-lg font-medium tracking-[-0.01em]">Clinic details</h3>
        <p className="px-5 text-xs text-muted-foreground">Printed on receipts and visit summaries.</p>
        <ClinicForm
          initial={{
            name: clinic?.name ?? "Vet Clinic",
            address: clinic?.address ?? "",
            phone: clinic?.phone ?? "",
            receipt_footer: clinic?.receipt_footer ?? "",
          }}
        />
      </section>

      <ComingSoon phase="a later phase" items={["Assign roles and disable accounts from this page", "Change history (audit log)"]} />
    </div>
  );
}
