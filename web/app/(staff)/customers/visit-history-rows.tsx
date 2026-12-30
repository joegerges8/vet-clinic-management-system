"use client";

import { ChevronDownIcon } from "lucide-react";
import { useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { TableBody, TableCell, TableRow } from "@/components/ui/table";
import { formatMoney } from "@/lib/format";

/** The latest visits (or hospital stays), with the older ones folded behind a button. */
export function VisitHistoryRows({
  rows,
  visibleCount,
  columns,
  hiddenUnpaid,
  noun = "visit",
}: {
  rows: ReactNode[];
  visibleCount: number;
  columns: number;
  /** Owed on the folded visits: shown on the button, so a debt is not missed. */
  hiddenUnpaid: number;
  /** What a row is, for the button. */
  noun?: "visit" | "stay";
}) {
  const [expanded, setExpanded] = useState(false);
  const hiddenCount = Math.max(rows.length - visibleCount, 0);

  return (
    <TableBody>
      {expanded ? rows : rows.slice(0, visibleCount)}
      {hiddenCount > 0 && (
        <TableRow className="hover:bg-transparent">
          <TableCell colSpan={columns} className="p-1">
            <Button variant="ghost" className="w-full" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
              {expanded ? "Show less" : `Show ${hiddenCount} older ${noun}${hiddenCount === 1 ? "" : "s"}`}
              {!expanded && hiddenUnpaid > 0 && <span className="text-destructive">· {formatMoney(hiddenUnpaid)} unpaid</span>}
              <ChevronDownIcon className={`transition-transform ${expanded ? "rotate-180" : ""}`} />
            </Button>
          </TableCell>
        </TableRow>
      )}
    </TableBody>
  );
}
