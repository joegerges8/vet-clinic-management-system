"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { TriangleAlertIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { useForm, type UseFormRegisterReturn } from "react-hook-form";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { petSchema, type PetInput } from "@/lib/pet";

import { createPet, updatePet } from "./pet-actions";

/**
 * Add / edit pet form. Pass petId to edit that pet; leave it out to add a new pet to ownerId.
 * Afterwards it returns to the customer's profile.
 * `today` ("YYYY-MM-DD", Beirut) comes from the page: reading the clock while rendering is not allowed.
 */
export function PetForm({
  ownerId,
  petId,
  defaults,
  today,
}: {
  ownerId: string;
  petId?: string;
  defaults: PetInput;
  today: string;
}) {
  const router = useRouter();
  const [saving, startSaving] = useTransition();
  const profileHref = `/reception/owners/${ownerId}`;

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<PetInput>({
    resolver: zodResolver(petSchema),
    defaultValues: defaults,
    mode: "onTouched",
  });

  function onSubmit(values: PetInput) {
    startSaving(async () => {
      const result = petId ? await updatePet(petId, values) : await createPet(ownerId, values);
      if ("error" in result) {
        if (result.field) setError(result.field, { message: result.error }, { shouldFocus: true });
        toast.error(result.error);
        return;
      }
      toast.success(`${values.name} saved.`);
      router.push(profileHref);
    });
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-6 rounded-xl border bg-white p-6">
      <FieldGroup>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field data-invalid={!!errors.name}>
            <FieldLabel htmlFor="name">Name</FieldLabel>
            <Input id="name" autoFocus autoComplete="off" aria-invalid={!!errors.name} {...register("name")} />
            <FieldError errors={[errors.name]} />
          </Field>
          <Choice
            legend="Animal"
            options={[
              ["dog", "Dog"],
              ["cat", "Cat"],
            ]}
            field={register("species")}
            error={errors.species?.message}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Choice
            legend="Sex"
            options={[
              ["male", "Male"],
              ["female", "Female"],
              ["unknown", "Not known"],
            ]}
            field={register("sex")}
          />
          <Choice
            legend="Neutered / spayed"
            options={[
              ["yes", "Yes"],
              ["no", "No"],
              ["unknown", "Not known"],
            ]}
            field={register("neutered")}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <Field data-invalid={!!errors.birth_date}>
            <FieldLabel htmlFor="birth_date">Birth date (optional)</FieldLabel>
            <Input id="birth_date" type="date" max={today} aria-invalid={!!errors.birth_date} {...register("birth_date")} />
            <FieldDescription>An approximate date is fine.</FieldDescription>
            <FieldError errors={[errors.birth_date]} />
          </Field>
          <Field data-invalid={!!errors.breed}>
            <FieldLabel htmlFor="breed">Breed (optional)</FieldLabel>
            <Input id="breed" autoComplete="off" aria-invalid={!!errors.breed} {...register("breed")} />
            <FieldError errors={[errors.breed]} />
          </Field>
          <Field data-invalid={!!errors.color}>
            <FieldLabel htmlFor="color">Colour (optional)</FieldLabel>
            <Input id="color" autoComplete="off" aria-invalid={!!errors.color} {...register("color")} />
            <FieldError errors={[errors.color]} />
          </Field>
        </div>

        <Field data-invalid={!!errors.microchip_no} className="sm:max-w-xs">
          <FieldLabel htmlFor="microchip_no">Microchip number (optional)</FieldLabel>
          <Input id="microchip_no" autoComplete="off" inputMode="numeric" aria-invalid={!!errors.microchip_no} {...register("microchip_no")} />
          <FieldError errors={[errors.microchip_no]} />
        </Field>

        <Field data-invalid={!!errors.allergies} className="rounded-lg border border-red-200 bg-red-50/50 p-3">
          <FieldLabel htmlFor="allergies" className="flex items-center gap-1.5 text-red-800">
            <TriangleAlertIcon className="size-4" /> Allergies (optional)
          </FieldLabel>
          <Textarea id="allergies" rows={2} className="bg-white" placeholder="e.g. penicillin" aria-invalid={!!errors.allergies} {...register("allergies")} />
          <FieldDescription>Shown as a warning to the vet on every visit.</FieldDescription>
          <FieldError errors={[errors.allergies]} />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field data-invalid={!!errors.chronic_conditions}>
            <FieldLabel htmlFor="chronic_conditions">Chronic conditions (optional)</FieldLabel>
            <Textarea id="chronic_conditions" rows={2} aria-invalid={!!errors.chronic_conditions} {...register("chronic_conditions")} />
            <FieldError errors={[errors.chronic_conditions]} />
          </Field>
          <Field data-invalid={!!errors.notes}>
            <FieldLabel htmlFor="notes">Notes (optional)</FieldLabel>
            <Textarea id="notes" rows={2} aria-invalid={!!errors.notes} {...register("notes")} />
            <FieldError errors={[errors.notes]} />
          </Field>
        </div>

        {petId && (
          <Field data-invalid={!!errors.deceased_at} className="sm:max-w-xs">
            <FieldLabel htmlFor="deceased_at">Date of death</FieldLabel>
            <Input id="deceased_at" type="date" max={today} aria-invalid={!!errors.deceased_at} {...register("deceased_at")} />
            <FieldDescription>Only if the pet has died. Leave empty otherwise.</FieldDescription>
            <FieldError errors={[errors.deceased_at]} />
          </Field>
        )}
      </FieldGroup>

      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={() => router.push(profileHref)} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" disabled={saving}>
          {saving ? "Saving…" : petId ? "Save changes" : "Add pet"}
        </Button>
      </div>
    </form>
  );
}

/** A row of large buttons for a choice with few options (radio buttons underneath). */
function Choice({
  legend,
  options,
  field,
  error,
}: {
  legend: string;
  options: [value: string, label: string][];
  field: UseFormRegisterReturn;
  error?: string;
}) {
  return (
    <FieldSet data-invalid={!!error} className="gap-2">
      <FieldLegend variant="label">{legend}</FieldLegend>
      <div className="flex flex-wrap gap-2">
        {options.map(([value, label]) => (
          <label key={value} className="cursor-pointer">
            <input type="radio" value={value} className="peer sr-only" {...field} />
            <span className="inline-flex h-8 items-center rounded-lg border px-3 text-sm peer-checked:border-primary peer-checked:bg-primary peer-checked:text-primary-foreground peer-focus-visible:ring-3 peer-focus-visible:ring-ring/50 hover:bg-zinc-50 peer-checked:hover:bg-primary">
              {label}
            </span>
          </label>
        ))}
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
    </FieldSet>
  );
}
