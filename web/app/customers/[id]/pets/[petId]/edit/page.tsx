import { io } from "next/cache";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { isUuid } from "@/lib/owner";
import { petToInput, todayInBeirut } from "@/lib/pet";
import { createClient } from "@/lib/supabase/server";

import { PetForm } from "../../../../pet-form";

export const metadata: Metadata = { title: "Edit pet" };

export default async function EditPetPage({ params }: PageProps<"/customers/[id]/pets/[petId]/edit">) {
  const { id, petId } = await params;
  if (!isUuid(id) || !isUuid(petId)) notFound();

  const supabase = await createClient();
  await io(); // the date is read below: keep it out of the prerender
  const { data: pet } = await supabase
    .from("pets")
    .select(
      "name, species, sex, neutered, birth_date, breed, color, microchip_no, allergies, chronic_conditions, notes, deceased_at",
    )
    .eq("id", petId)
    .eq("owner_id", id) // the pet must belong to the customer in the URL
    .maybeSingle();
  if (!pet) notFound();

  return (
    <div className="max-w-3xl space-y-4">
      <h1 className="text-2xl font-semibold">Edit {pet.name}</h1>
      <PetForm ownerId={id} petId={petId} defaults={petToInput(pet)} today={todayInBeirut()} />
    </div>
  );
}
