import { PawPrintIcon } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ComingSoon } from "@/components/coming-soon";
import { Badge } from "@/components/ui/badge";
import { formatDate, formatPhone } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Customer" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Customer profile (first version): details and pets. Editing and visit history come next. */
export default async function OwnerPage({ params }: PageProps<"/reception/owners/[id]">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  const supabase = await createClient();
  const [{ data: owner }, { data: pets }] = await Promise.all([
    supabase.from("owner_overview").select("*").eq("id", id).maybeSingle(),
    supabase
      .from("pets")
      .select("id, name, species, breed, sex, birth_date, allergies, deceased_at")
      .eq("owner_id", id)
      .order("name"),
  ]);
  if (!owner) notFound();

  const details: [string, string | null][] = [
    ["Phone", formatPhone(owner.phone)],
    ["Second phone", formatPhone(owner.phone_alt) || null],
    ["Email", owner.email],
    ["Address", owner.address],
    ["WhatsApp reminders", owner.whatsapp_opt_in ? "On" : "Off (customer asked to stop)"],
    ["Customer since", formatDate(owner.created_at)],
    ["Last visit", owner.last_visit_at ? formatDate(owner.last_visit_at) : "No visits yet"],
  ];

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex items-center gap-3">
        <h1 className="text-2xl font-semibold">{owner.full_name}</h1>
        {owner.is_returning ? <Badge variant="secondary">Returning</Badge> : <Badge variant="outline">New</Badge>}
      </div>

      <section className="rounded-xl border bg-white p-6">
        <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
          {details.map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="text-sm">{value || "—"}</dd>
            </div>
          ))}
        </dl>
        {owner.notes && (
          <p className="mt-4 border-t pt-4 text-sm whitespace-pre-line">
            <span className="block text-xs text-muted-foreground">Notes</span>
            {owner.notes}
          </p>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Pets</h2>
        {pets && pets.length > 0 ? (
          <ul className="divide-y rounded-xl border bg-white">
            {pets.map((pet) => (
              <li key={pet.id} className="flex items-center gap-3 px-4 py-3">
                <PawPrintIcon className="size-4 text-muted-foreground" />
                <div className="flex-1">
                  <span className="font-medium">{pet.name}</span>{" "}
                  <span className="text-sm text-muted-foreground">
                    {[pet.species, pet.breed, pet.sex !== "unknown" ? pet.sex : null, pet.birth_date ? `born ${formatDate(pet.birth_date)}` : null]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </div>
                {pet.allergies && <Badge variant="destructive">Allergies: {pet.allergies}</Badge>}
                {pet.deceased_at && <Badge variant="outline">Deceased</Badge>}
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-xl border border-dashed bg-white p-4 text-sm text-muted-foreground">No pets yet.</p>
        )}
      </section>

      <ComingSoon
        phase="Phase 2 (next steps)"
        items={["Edit customer details", "Add and edit pets", "Open a visit", "Visit history"]}
      />
    </div>
  );
}
