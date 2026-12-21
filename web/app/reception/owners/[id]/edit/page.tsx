import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { formatPhone } from "@/lib/format";
import { isUuid, type OwnerInput } from "@/lib/owner";
import { createClient } from "@/lib/supabase/server";

import { OwnerForm } from "../../owner-form";

export const metadata: Metadata = { title: "Edit customer" };

export default async function EditOwnerPage({ params }: PageProps<"/reception/owners/[id]/edit">) {
  const { id } = await params;
  if (!isUuid(id)) notFound();

  const supabase = await createClient();
  const { data: owner } = await supabase
    .from("owners")
    .select("first_name, last_name, phone, phone_alt, email, address, notes")
    .eq("id", id)
    .maybeSingle();
  if (!owner) notFound();

  // Phones are shown the readable way ("+961 71 123 456"); the form accepts that format back.
  const defaults: OwnerInput = {
    first_name: owner.first_name,
    last_name: owner.last_name,
    phone: formatPhone(owner.phone),
    phone_alt: formatPhone(owner.phone_alt),
    email: owner.email ?? "",
    address: owner.address ?? "",
    notes: owner.notes ?? "",
  };

  return (
    <div className="max-w-3xl space-y-4">
      <h1 className="text-2xl font-semibold">
        Edit {owner.first_name} {owner.last_name}
      </h1>
      <OwnerForm defaults={defaults} ownerId={id} />
    </div>
  );
}
