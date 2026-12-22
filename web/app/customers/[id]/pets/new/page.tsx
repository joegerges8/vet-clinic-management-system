import { io } from "next/cache";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { isUuid } from "@/lib/owner";
import { emptyPet, todayInBeirut } from "@/lib/pet";
import { createClient } from "@/lib/supabase/server";

import { PetForm } from "../../../pet-form";

export const metadata: Metadata = { title: "Add pet" };

export default async function NewPetPage({ params }: PageProps<"/customers/[id]/pets/new">) {
  const { id } = await params;
  if (!isUuid(id)) notFound();

  const supabase = await createClient();
  await io(); // the date is read below: keep it out of the prerender
  const { data: owner } = await supabase.from("owners").select("first_name, last_name").eq("id", id).maybeSingle();
  if (!owner) notFound();

  return (
    <div className="max-w-3xl space-y-4">
      <h1 className="text-2xl font-semibold">
        Add a pet for {owner.first_name} {owner.last_name}
      </h1>
      <PetForm ownerId={id} defaults={emptyPet} today={todayInBeirut()} />
    </div>
  );
}
