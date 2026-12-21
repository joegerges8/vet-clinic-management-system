"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { TriangleAlertIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { formatPhone } from "@/lib/format";
import { ownerSchema, toE164, type OwnerInput } from "@/lib/owner";
import { createClient } from "@/lib/supabase/client";

import { createOwner, updateOwner } from "./actions";

type Duplicate = { id: string; name: string; phone: string };

/**
 * Customer form for both new customers and edits.
 * Pass ownerId to edit that customer; leave it out to create a new one.
 */
export function OwnerForm({ defaults, ownerId }: { defaults: OwnerInput; ownerId?: string }) {
  const router = useRouter();
  const [saving, startSaving] = useTransition();
  const [duplicates, setDuplicates] = useState<Duplicate[]>([]);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<OwnerInput>({
    resolver: zodResolver(ownerSchema),
    defaultValues: defaults,
    mode: "onTouched",
  });

  /** Warns (without blocking) when another customer already has this number. */
  async function checkDuplicatePhone(value: string) {
    const phone = toE164(value);
    if (!phone) {
      setDuplicates([]);
      return;
    }
    const { data } = await createClient()
      .from("owners")
      .select("id, first_name, last_name, phone")
      .or(`phone.eq."${phone}",phone_alt.eq."${phone}"`)
      .limit(5);
    setDuplicates(
      (data ?? [])
        .filter((o) => o.id !== ownerId) // when editing, the customer's own number is not a duplicate
        .map((o) => ({ id: o.id, name: `${o.first_name} ${o.last_name}`, phone: o.phone })),
    );
  }

  const backHref = ownerId ? `/reception/owners/${ownerId}` : "/reception";

  function onSubmit(values: OwnerInput) {
    startSaving(async () => {
      const result = ownerId ? await updateOwner(ownerId, values) : await createOwner(values);
      if ("error" in result) {
        toast.error(result.error);
        return;
      }
      toast.success(`${values.first_name} ${values.last_name} saved.`);
      router.push(`/reception/owners/${result.id}`);
    });
  }

  const phoneField = register("phone");

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-6 rounded-xl border bg-white p-6">
      <FieldGroup>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field data-invalid={!!errors.first_name}>
            <FieldLabel htmlFor="first_name">First name</FieldLabel>
            <Input id="first_name" autoFocus autoComplete="off" aria-invalid={!!errors.first_name} {...register("first_name")} />
            <FieldError errors={[errors.first_name]} />
          </Field>
          <Field data-invalid={!!errors.last_name}>
            <FieldLabel htmlFor="last_name">Last name</FieldLabel>
            <Input id="last_name" autoComplete="off" aria-invalid={!!errors.last_name} {...register("last_name")} />
            <FieldError errors={[errors.last_name]} />
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field data-invalid={!!errors.phone}>
            <FieldLabel htmlFor="phone">Phone</FieldLabel>
            <Input
              id="phone"
              type="tel"
              inputMode="tel"
              autoComplete="off"
              placeholder="71 123 456"
              aria-invalid={!!errors.phone}
              {...phoneField}
              onBlur={(e) => {
                phoneField.onBlur(e);
                void checkDuplicatePhone(e.target.value);
              }}
            />
            <FieldDescription>Lebanese numbers without +961. Other countries: start with + and the code.</FieldDescription>
            <FieldError errors={[errors.phone]} />
          </Field>
          <Field data-invalid={!!errors.phone_alt}>
            <FieldLabel htmlFor="phone_alt">Second phone (optional)</FieldLabel>
            <Input id="phone_alt" type="tel" inputMode="tel" autoComplete="off" aria-invalid={!!errors.phone_alt} {...register("phone_alt")} />
            <FieldError errors={[errors.phone_alt]} />
          </Field>
        </div>

        {duplicates.length > 0 && (
          <div role="status" className="flex gap-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
            <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" />
            <div>
              <p className="font-medium">This phone number already belongs to:</p>
              <ul className="mt-1 space-y-0.5">
                {duplicates.map((d) => (
                  <li key={d.id}>
                    <Link href={`/reception/owners/${d.id}`} className="underline underline-offset-2">
                      {d.name}
                    </Link>{" "}
                    · {formatPhone(d.phone)}
                  </li>
                ))}
              </ul>
              <p className="mt-1">Open that customer instead, or save anyway if this is a different person.</p>
            </div>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field data-invalid={!!errors.email}>
            <FieldLabel htmlFor="email">Email (optional)</FieldLabel>
            <Input id="email" type="email" autoComplete="off" aria-invalid={!!errors.email} {...register("email")} />
            <FieldError errors={[errors.email]} />
          </Field>
          <Field data-invalid={!!errors.address}>
            <FieldLabel htmlFor="address">Address (optional)</FieldLabel>
            <Input id="address" autoComplete="off" aria-invalid={!!errors.address} {...register("address")} />
            <FieldError errors={[errors.address]} />
          </Field>
        </div>

        <Field data-invalid={!!errors.notes}>
          <FieldLabel htmlFor="notes">Notes (optional)</FieldLabel>
          <Textarea id="notes" rows={3} aria-invalid={!!errors.notes} {...register("notes")} />
          <FieldError errors={[errors.notes]} />
        </Field>
      </FieldGroup>

      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={() => router.push(backHref)} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" disabled={saving}>
          {saving ? "Saving…" : ownerId ? "Save changes" : "Save customer"}
        </Button>
      </div>
    </form>
  );
}
