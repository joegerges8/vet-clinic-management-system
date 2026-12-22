"use client";

import { PrinterIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { Button } from "@/components/ui/button";
import { printHref, type PaperSize, type PrintDoc } from "@/lib/billing";

const SIZE_KEY = "print-paper-size";

/**
 * Bar above the printout (not printed): which document, which paper, and Print.
 * The paper size chosen last is remembered on this computer (the receipt printer or A4).
 */
export function PrintToolbar({
  visitId,
  doc,
  size,
  sizeChosen,
  autoPrint,
}: {
  visitId: string;
  doc: PrintDoc;
  size: PaperSize;
  /** False when the address had no size: the remembered size is used instead. */
  sizeChosen: boolean;
  autoPrint: boolean;
}) {
  const router = useRouter();

  useEffect(() => {
    const remembered = localStorage.getItem(SIZE_KEY);
    if (!sizeChosen && (remembered === "80mm" || remembered === "a4") && remembered !== size) {
      router.replace(printHref(visitId, doc, { size: remembered, autoPrint }));
      return;
    }
    if (sizeChosen) localStorage.setItem(SIZE_KEY, size);
    if (autoPrint) {
      // Let the browser lay out the page first.
      const t = setTimeout(() => window.print(), 300);
      return () => clearTimeout(t);
    }
  }, [visitId, doc, size, sizeChosen, autoPrint, router]);

  const tab = (active: boolean) =>
    "rounded-md px-3 py-1.5 text-sm font-medium " + (active ? "bg-teal-50 text-teal-800" : "text-zinc-600 hover:bg-zinc-100");

  return (
    <div className="sticky top-0 z-10 border-b bg-white print:hidden">
      <div className="mx-auto flex max-w-4xl flex-wrap items-center gap-2 px-4 py-2">
        <nav className="flex gap-1" aria-label="Document">
          <Link replace href={printHref(visitId, "receipt", { size })} className={tab(doc === "receipt")}>
            Receipt
          </Link>
          <Link replace href={printHref(visitId, "summary", { size })} className={tab(doc === "summary")}>
            Visit summary
          </Link>
        </nav>
        <span className="mx-2 h-5 w-px bg-zinc-200" />
        <nav className="flex gap-1" aria-label="Paper">
          <Link replace href={printHref(visitId, doc, { size: "80mm" })} className={tab(size === "80mm")}>
            Receipt printer (80 mm)
          </Link>
          <Link replace href={printHref(visitId, doc, { size: "a4" })} className={tab(size === "a4")}>
            A4
          </Link>
        </nav>
        <Button className="ml-auto" onClick={() => window.print()}>
          <PrinterIcon /> Print
        </Button>
      </div>
    </div>
  );
}
