"use client";

import { CheckIcon } from "lucide-react";
import { useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";

import { markMessagesRead } from "./actions";

/** Marks one number's messages as read, or everyone's when `phone` is null. */
export function MarkReadButton({ phone, upTo, label }: { phone: string | null; upTo: string; label: string }) {
  const [pending, start] = useTransition();
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const result = await markMessagesRead({ phone, upTo });
          if ("error" in result) toast.error(result.error);
        })
      }
    >
      <CheckIcon /> {pending ? "Saving…" : label}
    </Button>
  );
}
