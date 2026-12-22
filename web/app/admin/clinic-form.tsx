"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { ClinicSettingsInput } from "@/lib/billing";

import { saveClinicSettings } from "./clinic-actions";

/** The clinic's name, address, phone and receipt footer, printed on receipts and visit summaries. */
export function ClinicForm({ initial }: { initial: ClinicSettingsInput }) {
  const router = useRouter();
  const [values, setValues] = useState(initial);
  const [error, setError] = useState("");
  const [saving, startSaving] = useTransition();

  const set = (key: keyof ClinicSettingsInput) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setValues((v) => ({ ...v, [key]: e.target.value }));
    setError("");
  };

  function submit(e: React.FormEvent) {
    e.preventDefault();
    startSaving(async () => {
      const result = await saveClinicSettings(values);
      if ("error" in result) {
        setError(result.error);
        return;
      }
      toast.success("Clinic details saved.");
      router.refresh();
    });
  }

  return (
    <form onSubmit={submit} className="grid gap-4 p-6 sm:grid-cols-2">
      <div className="space-y-1.5">
        <Label htmlFor="clinic-name">Clinic name</Label>
        <Input id="clinic-name" value={values.name} onChange={set("name")} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="clinic-phone">Phone</Label>
        <Input id="clinic-phone" placeholder="+961 1 234 567" value={values.phone} onChange={set("phone")} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="clinic-address">Address</Label>
        <Textarea id="clinic-address" rows={2} value={values.address} onChange={set("address")} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="clinic-footer">Footer (optional)</Label>
        <Textarea id="clinic-footer" rows={2} placeholder="Thank you! Open Monday to Saturday, 9:00–19:00" value={values.receipt_footer} onChange={set("receipt_footer")} />
      </div>
      <div className="flex items-center gap-3 sm:col-span-2">
        <Button type="submit" disabled={saving}>
          {saving ? "Saving…" : "Save"}
        </Button>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
    </form>
  );
}
