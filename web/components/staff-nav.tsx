"use client";

import { Banknote, BedDouble, CalendarDays, ClipboardList, PawPrint, Tags, Users, Wallet, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

import type { BoardVisit } from "@/lib/board";
import { useLiveBoard } from "@/lib/use-live-board";

type Item = { href: string; label: string; icon: LucideIcon };

const HOSPITALIZATION = "/hospitalization";

/** Menu per role; admins have their own (components/admin-nav.tsx). */
const NAV: Record<"reception" | "vet", Item[]> = {
  reception: [
    { href: "/reception", label: "Reception", icon: ClipboardList },
    { href: HOSPITALIZATION, label: "Hospitalization", icon: BedDouble },
    { href: "/reception/calendar", label: "Calendar", icon: CalendarDays },
    { href: "/customers", label: "Customers", icon: Users },
    { href: "/reception/prices", label: "Price list", icon: Tags },
    { href: "/reception/expenses", label: "Daily expenses", icon: Wallet },
    { href: "/reception/cash", label: "Daily cash", icon: Banknote },
  ],
  vet: [
    { href: "/vet", label: "Patients", icon: PawPrint },
    { href: HOSPITALIZATION, label: "Hospitalization", icon: BedDouble },
    { href: "/customers", label: "Customers", icon: Users },
  ],
};

/**
 * Sidebar links for reception and the vets. The first link carries a live count:
 * today's visits in the clinic for reception, patients waiting for the vets. Hospitalization has its own.
 */
export function StaffNav({ role, initial }: { role: "reception" | "vet"; initial: BoardVisit[] }) {
  const pathname = usePathname();
  const { visits } = useLiveBoard(initial, "sidebar-count");
  // The item just clicked is highlighted at once, before its page has loaded.
  const [clicked, setClicked] = useState<{ href: string; from: string } | null>(null);

  const items = NAV[role];
  // The most specific item that matches is highlighted (/reception/calendar: "Calendar", not "Reception").
  const here = items
    .filter((i) => pathname === i.href || pathname.startsWith(i.href + "/"))
    .sort((x, y) => y.href.length - x.href.length)[0]?.href;
  const current = clicked && clicked.from === pathname ? clicked.href : here;
  const hospitalized = visits.filter((v) => v.status === "hospitalized").length;
  const counts: Record<string, { count: number; label: string }> = {
    "/vet": { count: visits.filter((v) => v.status === "waiting").length, label: "waiting" },
    "/reception": { count: visits.length - hospitalized, label: "in the clinic" },
    [HOSPITALIZATION]: { count: hospitalized, label: "hospitalized" },
  };

  return (
    <nav aria-label="Main" className="flex-1 overflow-x-hidden overflow-y-auto px-3 py-4 rail:[scrollbar-width:none]">
      <ul className="space-y-1">
        {items.map(({ href, label, icon: Icon }) => {
          const { count, label: countLabel } = counts[href] ?? { count: 0, label: "" };
          const active = href === current;
          return (
            <li key={href}>
              <Link
                href={href}
                onClick={() => setClicked({ href, from: pathname })}
                aria-current={active ? "page" : undefined}
                className={
                  "relative flex min-h-10 items-center gap-3 overflow-hidden rounded-lg px-3 text-sm transition-colors duration-150 " +
                  (active ? "bg-primary font-semibold text-white" : "text-[#b9c7d4] hover:bg-white/5 hover:text-white")
                }
              >
                <Icon size={17} className="shrink-0" />
                <span className="whitespace-nowrap transition-opacity duration-150 rail:opacity-0">{label}</span>
                {count > 0 && (
                  <span className="ml-auto rounded-full bg-white/15 px-2 py-0.5 text-xs text-white tabular-nums rail:absolute rail:top-0.5 rail:right-0.5 rail:bg-white rail:px-1 rail:py-0 rail:text-[0.625rem] rail:font-semibold rail:text-sidebar" title={`${count} ${countLabel}`}>
                    {count}
                    <span className="sr-only"> {countLabel}</span>
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
