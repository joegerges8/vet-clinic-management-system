import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import Link from "next/link";

import { iconLink } from "@/app/(staff)/admin/reports/report-ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { addDays } from "@/lib/vet";

/** The day in the address (?day=2026-12-30), or today when it is missing, not a date or in the future. */
export function chosenDay(value: string | string[] | undefined, today: string): string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && value <= today ? value : today;
}

/** Previous day, a date, next day, and back to today. */
export function DayPicker({ base, day, today }: { base: string; day: string; today: string }) {
  return (
    <>
      <Link href={`${base}?day=${addDays(day, -1)}`} className={iconLink} aria-label="Previous day">
        <ChevronLeftIcon className="size-4" />
      </Link>
      <form className="flex items-center gap-1">
        <Input key={day} type="date" name="day" defaultValue={day} max={today} className="w-40 bg-white" aria-label="Day" />
        <Button type="submit" variant="outline">
          Show
        </Button>
      </form>
      {day < today ? (
        <Link href={`${base}?day=${addDays(day, 1)}`} className={iconLink} aria-label="Next day">
          <ChevronRightIcon className="size-4" />
        </Link>
      ) : (
        <span className={iconLink + " pointer-events-none opacity-40"}>
          <ChevronRightIcon className="size-4" />
        </span>
      )}
      {day !== today && (
        <Link href={base} className="ml-1 text-sm text-primary hover:underline">
          Today
        </Link>
      )}
    </>
  );
}
