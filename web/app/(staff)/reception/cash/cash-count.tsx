"use client";

import { RefreshCwIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cents } from "@/lib/billing";
import { formatMoney } from "@/lib/format";

/** An amount as typed ("120", "120,50"); null when it is empty or not an amount. */
function parseAmount(text: string): number | null {
  const v = text.trim().replace(",", ".");
  return /^\d+(\.\d{1,2})?$/.test(v) ? Number(v) : null;
}

/** Compares the cash counted in the box with the day's cash payments, less the expenses paid from the box. A calculator only: nothing is saved. */
export function CashCount({ cash, expenses }: { cash: number; expenses: number }) {
  const [opening, setOpening] = useState("");
  const [counted, setCounted] = useState("");

  const start = opening.trim() === "" ? 0 : parseAmount(opening);
  const count = parseAmount(counted);
  const invalid = start === null || (counted.trim() !== "" && count === null);
  const expected = cents((start ?? 0) + cash - expenses);
  const difference = start === null || count === null ? null : cents(count - expected);

  return (
    <div className="space-y-4 p-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="cash-opening">In the box at opening (USD)</Label>
          <Input
            id="cash-opening"
            inputMode="decimal"
            autoComplete="off"
            placeholder="0.00"
            className="text-right text-base tabular-nums"
            value={opening}
            onChange={(e) => setOpening(e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="cash-counted">Counted now (USD)</Label>
          <Input
            id="cash-counted"
            inputMode="decimal"
            autoComplete="off"
            placeholder="0.00"
            className="text-right text-base tabular-nums"
            value={counted}
            onChange={(e) => setCounted(e.target.value)}
          />
        </div>
      </div>
      <dl className="space-y-1.5 text-sm">
        <div className="flex justify-between gap-4">
          <dt className="text-muted-foreground">Cash received</dt>
          <dd className="tabular-nums">{formatMoney(cash)}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-muted-foreground">Expenses paid from the box</dt>
          <dd className="tabular-nums">− {formatMoney(expenses)}</dd>
        </div>
        <div className="flex justify-between gap-4 font-medium">
          <dt>Should be in the box</dt>
          <dd className="tabular-nums">{start === null ? "—" : formatMoney(expected)}</dd>
        </div>
      </dl>
      <div role="status">
        {invalid ? (
          <p className="text-sm text-destructive">Enter amounts like 120 or 120.50.</p>
        ) : difference === null ? (
          <p className="text-sm text-muted-foreground">Count the cash and enter it to compare.</p>
        ) : (
          <p
            className={
              "rounded-lg border p-3 font-medium " +
              (difference === 0
                ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                : "border-red-200 bg-red-50 text-red-900")
            }
          >
            {difference === 0
              ? "The box matches."
              : difference < 0
                ? `${formatMoney(-difference)} missing from the box`
                : `${formatMoney(difference)} too much in the box`}
          </p>
        )}
      </div>
    </div>
  );
}

/** Loads the payments taken since the page was opened; the amounts typed in the count stay. */
export function RefreshButton() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <Button type="button" variant="outline" disabled={pending} onClick={() => startTransition(() => router.refresh())}>
      <RefreshCwIcon className={pending ? "animate-spin" : ""} /> Refresh
    </Button>
  );
}
