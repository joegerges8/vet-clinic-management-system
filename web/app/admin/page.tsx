import type { Metadata } from "next";

import { ComingSoon } from "@/components/coming-soon";
import { ROLE_LABEL, type Role } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Admin" };

export default async function AdminHome() {
  const supabase = await createClient();
  const { data: staff, error } = await supabase
    .from("profiles")
    .select("id, full_name, role, active, created_at")
    .order("created_at");

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Admin</h1>

      <section className="rounded-xl border border-zinc-200 bg-white">
        <h2 className="border-b border-zinc-200 px-6 py-3 font-medium">Staff accounts</h2>
        {error ? (
          <p className="px-6 py-4 text-sm text-red-700">Could not load staff: {error.message}</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-left text-zinc-500">
              <tr>
                <th className="px-6 py-2 font-medium">Name</th>
                <th className="px-6 py-2 font-medium">Role</th>
                <th className="px-6 py-2 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {staff?.map((s) => (
                <tr key={s.id} className="border-t border-zinc-100">
                  <td className="px-6 py-2">{s.full_name || "(no name)"}</td>
                  <td className="px-6 py-2">
                    {s.role ? ROLE_LABEL[s.role as Role] : <span className="text-amber-700">No role yet</span>}
                  </td>
                  <td className="px-6 py-2">{s.active ? "Active" : "Disabled"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <ComingSoon
        phase="Phase 4"
        items={[
          "Assign roles and disable accounts from this page",
          "Price list (services, vaccines, medications, products)",
          "Daily report: visits, revenue by payment method, unpaid balances",
          "Change history (audit log)",
        ]}
      />
    </div>
  );
}
