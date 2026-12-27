"use client";

import { ReceiptTextIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";

import { openBill } from "./visit-actions";

/**
 * "Open bill": sells something at the counter without a visit, and goes straight to its checkout.
 * The bill is for this pet; when the pet already has an open bill, it goes back to that one.
 */
export function OpenBillButton({ petId, hasOpenBill }: { petId: string; hasOpenBill: boolean }) {
  const router = useRouter();
  const [opening, startOpening] = useTransition();

  function open() {
    startOpening(async () => {
      const result = await openBill(petId);
      if ("error" in result) {
        toast.error(result.error);
        return;
      }
      router.push(`/reception/visits/${result.id}/checkout`);
    });
  }

  return (
    <Button variant="outline" size="sm" onClick={open} disabled={opening} title="Sell something without a visit, e.g. food">
      <ReceiptTextIcon /> {opening ? "Opening…" : hasOpenBill ? "Continue bill" : "Open bill"}
    </Button>
  );
}
