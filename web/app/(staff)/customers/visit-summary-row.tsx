"use client";

import { useState } from "react";

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { TableRow } from "@/components/ui/table";

/**
 * A visit history row that opens a summary of the visit when clicked.
 * Links and buttons inside the row keep working on their own.
 */
export function VisitSummaryRow({
  title,
  description,
  summary,
  children,
}: {
  title: string;
  description: string;
  summary: React.ReactNode;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <TableRow
        className="cursor-pointer"
        tabIndex={0}
        title="Show the visit summary"
        onClick={(e) => {
          if ((e.target as HTMLElement).closest("a, button")) return;
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget) return;
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setOpen(true);
          }
        }}
      >
        {children}
      </TableRow>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          {summary}
        </DialogContent>
      </Dialog>
    </>
  );
}
