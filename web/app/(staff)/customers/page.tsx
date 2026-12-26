import { io } from "next/cache";
import { ChevronRightIcon, PlusIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { buttonVariants } from "@/components/ui/button";
import { getStaff } from "@/lib/auth";
import { loadFinishedToday, startOfDayInBeirut, type FinishedVisit } from "@/lib/board";
import { formatMoney, formatPhone, formatTime } from "@/lib/format";
import { todayInBeirut } from "@/lib/pet";
import { createClient } from "@/lib/supabase/server";
import { visitReason } from "@/lib/visit";

import { CustomerReports } from "./customer-reports";
import { OwnerSearch } from "./owner-search";

export const metadata: Metadata = { title: "Customers" };

/**
 * Customers: search and create, then the customers whose visit finished today (reception and vets),
 * or the customer reports (admins).
 */
export default function CustomersPage() {
  return (
    <div className="space-y-8">
      <section className="max-w-3xl space-y-3">
        <div className="flex items-center justify-between gap-4">
          <h1 className="text-2xl font-semibold">Customers</h1>
          <Link href="/customers/new" className={buttonVariants()}>
            <PlusIcon /> New customer
          </Link>
        </div>
        <OwnerSearch />
      </section>

      <Suspense fallback={<div className="h-24 max-w-3xl animate-pulse rounded-xl bg-white" />}>
        <BelowSearch />
      </Suspense>
    </div>
  );
}

/** Admins get the customer reports; reception and vets the list of visits finished today. */
async function BelowSearch() {
  const staff = await getStaff();
  return staff?.role === "admin" ? <CustomerReports /> : <FinishedToday />;
}

/** Visits closed today (paid and left), newest first. */
async function FinishedToday() {
  const supabase = await createClient();
  await io(); // the date is read below: keep it out of the prerender
  const [visits, staff] = await Promise.all([
    loadFinishedToday(supabase, startOfDayInBeirut(todayInBeirut())),
    getStaff(),
  ]);
  // The receipt lives on the checkout page, which only reception (and admins) can open.
  const showReceipt = staff?.role === "reception" || staff?.role === "admin";

  return (
    <section className="max-w-3xl space-y-2">
      <h2 className="flex items-center gap-2 text-lg font-semibold">
        Finished today
        <span className="rounded-full bg-zinc-100 px-2 text-sm font-normal tabular-nums">{visits.length}</span>
      </h2>
      {visits.length === 0 ? (
        <p className="rounded-xl border border-dashed bg-white p-4 text-sm text-muted-foreground">
          Customers will be listed here once their visit is closed.
        </p>
      ) : (
        <ul className="divide-y rounded-xl border bg-white">
          {visits.map((v) => (
            <FinishedRow key={v.id} visit={v} showReceipt={showReceipt} />
          ))}
        </ul>
      )}
    </section>
  );
}

function FinishedRow({ visit: v, showReceipt }: { visit: FinishedVisit; showReceipt: boolean }) {
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5">
      <span className="w-12 text-sm text-muted-foreground tabular-nums" title="Closed at">
        {formatTime(v.closedAt)}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <Link href={`/customers/${v.ownerId}`} className="font-medium hover:underline">
            {v.ownerName}
          </Link>
          <span className="text-sm text-muted-foreground tabular-nums">{formatPhone(v.phone)}</span>
        </div>
        <p className="truncate text-sm text-muted-foreground">
          {!v.counterSale && `${v.petName} (${v.species === "cat" ? "Cat" : "Dog"}) — `}
          {visitReason(v.reason)}
          {v.doctorName && ` · Dr ${v.doctorName}`}
        </p>
      </div>
      <span className="text-sm font-medium tabular-nums">{formatMoney(v.paid)}</span>
      {showReceipt ? (
        <Link href={`/reception/visits/${v.id}/checkout`} className={buttonVariants({ variant: "outline", size: "sm" })}>
          {v.receiptNo ? `Receipt ${v.receiptNo}` : "Bill"} <ChevronRightIcon />
        </Link>
      ) : (
        <Link href={`/customers/${v.ownerId}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
          Open <ChevronRightIcon />
        </Link>
      )}
    </li>
  );
}
