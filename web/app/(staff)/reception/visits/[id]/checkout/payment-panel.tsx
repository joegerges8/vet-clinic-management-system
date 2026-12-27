"use client";

import { CheckCircle2Icon, FileTextIcon, LockIcon, PrinterIcon, ReceiptTextIcon } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { closeVisit, takePayment } from "@/app/bill-actions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useBillSaving } from "@/lib/bill-saving";
import { PAYMENT_METHOD_LABEL, PAYMENT_METHODS, printHref, type PaymentMethod } from "@/lib/billing";
import { formatDate, formatMoney, formatTime } from "@/lib/format";
import { CLOSABLE_STATUSES, type VisitStatus } from "@/lib/visit";

export type PanelPayment = {
  id: string;
  amount: number;
  method: PaymentMethod;
  reference: string | null;
  paid_at: string;
};

/**
 * Checkout: totals, payments taken, a form to take a payment, printing and closing the visit.
 * Payments are allowed while the visit is ready to pay or the patient is hospitalized (nothing closes by itself then), and after it is closed for a remaining balance.
 */
export function PaymentPanel({
  visitId,
  status,
  total,
  paid,
  balance,
  payments,
  receiptNo,
  counterSale,
}: {
  visitId: string;
  status: VisitStatus;
  total: number;
  paid: number;
  balance: number;
  payments: PanelPayment[];
  receiptNo: string | null;
  /** A bill without a visit: there is no visit summary to print. */
  counterSale: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [confirmOpen, setConfirmOpen] = useState(false);
  // Lines still being saved: the total below is not final yet.
  const billSaving = useBillSaving();

  const canPay = (CLOSABLE_STATUSES.includes(status) || status === "closed") && balance > 0;
  const canClose = CLOSABLE_STATUSES.includes(status);
  const staying = status === "hospitalized";

  /**
   * Closes the visit; with `print`, opens the receipt in a new tab once the receipt number exists.
   * The tab is opened during the click (browsers block pop-ups opened later) and pointed at the receipt after.
   */
  function close(print: boolean) {
    const tab = print ? window.open("", "_blank") : null;
    startTransition(async () => {
      const result = await closeVisit(visitId);
      if ("error" in result) {
        tab?.close();
        toast.error(result.error);
        return;
      }
      setConfirmOpen(false);
      toast.success(result.receiptNo ? `Visit closed. Receipt ${result.receiptNo}.` : "Visit closed.");
      if (tab) tab.location.href = printHref(visitId, "receipt", { autoPrint: true });
    });
  }

  /** Close, asking first when money is still owed or was overpaid, or when the patient is still hospitalized. */
  function askClose(print: boolean) {
    if (balance !== 0 || staying) setConfirmOpen(true);
    else close(print);
  }

  const prints = (
    <>
      <a href={printHref(visitId, "receipt")} target="_blank" rel="noopener" className={linkButton}>
        <ReceiptTextIcon className="size-4" /> {receiptNo ? "Print receipt" : "Print bill"}
      </a>
      {!counterSale && (
        <a href={printHref(visitId, "summary")} target="_blank" rel="noopener" className={linkButton}>
          <FileTextIcon className="size-4" /> Print visit summary
        </a>
      )}
    </>
  );

  return (
    <div className="space-y-4">
      <dl className="grid grid-cols-3 gap-3 text-center">
        <Amount label="Total" value={total} />
        <Amount label="Paid" value={paid} />
        <Amount
          label={balance < 0 ? "Overpaid" : "Balance"}
          value={Math.abs(balance)}
          className={balance > 0 ? "border-red-200 bg-red-50 text-red-900" : "border-emerald-200 bg-emerald-50 text-emerald-900"}
        />
      </dl>
      {balance < 0 && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
          The customer paid {formatMoney(-balance)} more than the bill (a line was removed after paying). Give it back,
          and ask the administrator to correct the payment.
        </p>
      )}

      {payments.length > 0 && (
        <ul className="divide-y rounded-lg border text-sm">
          {payments.map((p) => (
            <li key={p.id} className="flex items-center gap-3 px-3 py-2">
              <CheckCircle2Icon className="size-4 text-emerald-600" />
              <span className="font-medium tabular-nums">{formatMoney(p.amount)}</span>
              <span>{PAYMENT_METHOD_LABEL[p.method]}</span>
              {p.reference && <span className="truncate text-muted-foreground">{p.reference}</span>}
              <span className="ml-auto text-xs text-muted-foreground">
                {formatDate(p.paid_at)} {formatTime(p.paid_at)}
              </span>
            </li>
          ))}
        </ul>
      )}

      {status === "in_consultation" && (
        <p className="text-sm text-muted-foreground">The vet is still with the patient. Payment opens once the vet finishes.</p>
      )}

      {staying && (
        <p className="text-sm text-muted-foreground">
          The patient is hospitalized. You can take payments during the stay; close the visit when the patient goes home.
        </p>
      )}

      {canPay ? (
        <PaymentForm
          key={balance}
          visitId={visitId}
          balance={balance}
          status={status}
          prints={prints}
          onClose={askClose}
          closing={pending}
          billSaving={billSaving}
        />
      ) : (
        <div className="flex flex-wrap items-center gap-2 border-t pt-4">
          {prints}
          {canClose && (
            <div className="ml-auto flex gap-2">
              <Button variant="outline" disabled={pending || billSaving} onClick={() => askClose(false)}>
                <LockIcon /> Close
              </Button>
              <Button disabled={pending || billSaving} onClick={() => askClose(true)}>
                <PrinterIcon /> {pending ? "Closing…" : "Close and print receipt"}
              </Button>
            </div>
          )}
          {status === "closed" && receiptNo && (
            <span className="ml-auto text-sm text-muted-foreground">Closed · receipt {receiptNo}</span>
          )}
        </div>
      )}

      <Dialog open={confirmOpen} onOpenChange={(next) => !pending && setConfirmOpen(next)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {balance > 0
                ? `${formatMoney(balance)} is still unpaid`
                : balance < 0
                  ? `Overpaid by ${formatMoney(-balance)}`
                  : "Is the patient going home?"}
            </DialogTitle>
            <DialogDescription>
              {staying && "This ends the hospitalization. "}
              {balance === 0
                ? "The bill is paid. Once the visit is closed, nothing more can be added to it."
                : balance > 0
                ? "Close anyway? The bill is locked, and the customer can pay the rest later from this page. The visit shows under unpaid balances in the daily report."
                : "Close anyway? Give the difference back to the customer, and ask the administrator to correct the payment."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmOpen(false)} disabled={pending}>
              Go back
            </Button>
            <Button variant="outline" onClick={() => close(false)} disabled={pending}>
              Close
            </Button>
            <Button onClick={() => close(true)} disabled={pending}>
              Close and print
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

const linkButton =
  "inline-flex h-8 items-center gap-1.5 rounded-lg border bg-background px-2.5 text-sm font-medium hover:bg-muted";

function Amount({ label, value, className = "" }: { label: string; value: number; className?: string }) {
  return (
    <div className={`rounded-lg border p-3 ${className}`}>
      <dt className="text-xs opacity-70">{label}</dt>
      <dd className="text-xl font-semibold tabular-nums">{formatMoney(value)}</dd>
    </div>
  );
}

/**
 * Amount (balance filled in), method and an optional reference (card slip, Whish reference).
 * "Take payment and print receipt" records the payment; when it pays the bill off it also closes the
 * visit and prints the receipt. While the patient is hospitalized it only records the payment, unless
 * "Pay, close and print" is chosen. A part payment is only recorded, so cash and card can be taken in turn.
 */
function PaymentForm({
  visitId,
  balance,
  status,
  prints,
  onClose,
  closing,
  billSaving,
}: {
  visitId: string;
  balance: number;
  status: VisitStatus;
  prints: React.ReactNode;
  onClose: (print: boolean) => void;
  closing: boolean;
  billSaving: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [amount, setAmount] = useState(balance.toFixed(2));
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [reference, setReference] = useState("");
  const [error, setError] = useState("");

  const staying = status === "hospitalized";

  function submit(e: React.FormEvent) {
    e.preventDefault();
    pay(false);
  }

  /** `goingHome`: also end the hospital stay, when this pays the bill off. */
  function pay(goingHome: boolean) {
    setError("");
    const value = Number(amount.replace(",", "."));
    // Pays the rest of the bill: close the visit (if still open) and print the receipt.
    const paysOff = value > 0 && Math.round(value * 100) >= Math.round(balance * 100);
    const willClose = paysOff && (status === "ready_for_payment" || (staying && goingHome));
    const willPrint = willClose || status === "closed";
    // Opened during the click (browsers block pop-ups opened later), pointed at the receipt after.
    const tab = willPrint ? window.open("", "_blank") : null;
    startTransition(async () => {
      const result = await takePayment(visitId, { amount, method, reference: method === "cash" ? "" : reference });
      if ("error" in result) {
        tab?.close();
        setError(result.error);
        return;
      }
      const paidText = `${formatMoney(value)} ${PAYMENT_METHOD_LABEL[method].toLowerCase()} received.`;
      if (willClose) {
        const closed = await closeVisit(visitId);
        if ("error" in closed) {
          tab?.close();
          toast.error(`${paidText} The visit could not be closed: ${closed.error}`);
          return;
        }
        toast.success(closed.receiptNo ? `${paidText} Visit closed. Receipt ${closed.receiptNo}.` : `${paidText} Visit closed.`);
      } else if (!paysOff) {
        toast.success(`${paidText} ${formatMoney(balance - value)} still to pay.`);
      } else {
        toast.success(paidText);
      }
      if (tab) tab.location.href = printHref(visitId, "receipt", { autoPrint: true });
    });
  }

  const busy = pending || closing || billSaving;

  return (
    <form onSubmit={submit} className="space-y-3 rounded-lg border bg-zinc-50/60 p-3">
      <fieldset disabled={busy} className="flex flex-wrap items-end gap-3">
        <legend className="mb-2 text-sm font-medium">Take a payment</legend>
        <div className="w-32 space-y-1.5">
          <Label htmlFor="pay-amount">Amount (USD)</Label>
          <Input
            id="pay-amount"
            inputMode="decimal"
            className="bg-white text-right text-base tabular-nums"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Method</Label>
          <div className="flex gap-1" role="radiogroup" aria-label="Payment method">
            {PAYMENT_METHODS.map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={method === m}
                onClick={() => setMethod(m)}
                className={
                  "h-8 rounded-lg border px-3 text-sm " +
                  (method === m ? "border-primary bg-primary text-primary-foreground" : "bg-white hover:bg-zinc-50")
                }
              >
                {PAYMENT_METHOD_LABEL[m]}
              </button>
            ))}
          </div>
        </div>
        {method !== "cash" && (
          <div className="min-w-40 flex-1 space-y-1.5">
            <Label htmlFor="pay-ref">Reference (optional)</Label>
            <Input
              id="pay-ref"
              className="bg-white"
              placeholder={method === "card" ? "Slip number" : method === "transfer" ? "Whish reference" : "Reference"}
              value={reference}
              maxLength={100}
              onChange={(e) => setReference(e.target.value)}
            />
          </div>
        )}
      </fieldset>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <p className="text-xs text-muted-foreground">
        Part payments are fine: take cash and card separately.{" "}
        {staying ? "The visit stays open until you close it." : "The receipt prints once the bill is paid."}
      </p>
      <div className="flex flex-wrap items-center gap-2 border-t pt-3">
        {prints}
        <div className="ml-auto flex flex-wrap justify-end gap-2">
          {CLOSABLE_STATUSES.includes(status) && (
            <Button type="button" variant="outline" disabled={busy} onClick={() => onClose(false)}>
              <LockIcon /> Close
            </Button>
          )}
          {staying && (
            <Button type="button" variant="outline" disabled={busy} onClick={() => pay(true)}>
              <PrinterIcon /> Pay, close and print
            </Button>
          )}
          <Button type="submit" disabled={busy}>
            {!staying && <PrinterIcon />} {pending ? "Saving…" : closing ? "Closing…" : billSaving ? "Updating the total…" : staying ? "Take payment" : "Take payment and print receipt"}
          </Button>
        </div>
      </div>
    </form>
  );
}
