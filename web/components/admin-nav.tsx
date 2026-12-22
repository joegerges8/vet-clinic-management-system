"use client";

import {
  CalendarDays,
  ChartColumn,
  ChevronRight,
  ClipboardList,
  LayoutDashboard,
  Settings,
  Stethoscope,
  Tags,
  Users,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

type Item = { href: string; label: string; icon: LucideIcon };

/** The admin sidebar, in groups. Links outside /admin open the reception and vet screens. */
const GROUPS: { label: string; items: Item[] }[] = [
  {
    label: "Overview",
    items: [
      { href: "/admin", label: "Dashboard", icon: LayoutDashboard },
      { href: "/admin/reports", label: "Daily report", icon: ChartColumn },
    ],
  },
  {
    label: "Clinic",
    items: [
      { href: "/reception", label: "Reception", icon: ClipboardList },
      { href: "/reception/calendar", label: "Calendar", icon: CalendarDays },
      { href: "/vet", label: "Vet", icon: Stethoscope },
      { href: "/customers", label: "Customers", icon: Users },
    ],
  },
  {
    label: "Admin",
    items: [
      { href: "/admin/catalog", label: "Price list", icon: Tags },
      { href: "/admin/settings", label: "Staff & settings", icon: Settings },
    ],
  },
];

const ALL = GROUPS.flatMap((g) => g.items);

/** The most specific item matching the address (/admin/catalog is "Price list", not "Dashboard"). */
function currentItem(pathname: string): Item | undefined {
  return ALL.filter((i) => pathname === i.href || pathname.startsWith(i.href + "/")).sort(
    (x, y) => y.href.length - x.href.length,
  )[0];
}

/** Sidebar links. `badges` puts a count next to an item, keyed by its link. */
export function AdminNav({ badges }: { badges: Record<string, number> }) {
  const current = currentItem(usePathname())?.href;

  return (
    <nav className="flex-1 overflow-y-auto px-3 py-4">
      {GROUPS.map((group) => (
        <div key={group.label} className="mb-5">
          <p className="mb-1.5 px-3 text-[0.625rem] font-semibold tracking-[0.08em] text-[rgba(226,234,242,0.35)] uppercase">
            {group.label}
          </p>
          <ul className="space-y-0.5">
            {group.items.map(({ href, label, icon: Icon }) => {
              const active = href === current;
              const badge = badges[href];
              return (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={active ? "page" : undefined}
                    className={
                      "flex w-full items-center gap-3 rounded-md px-3 py-2 text-[0.8125rem] transition-colors duration-150 " +
                      (active
                        ? "bg-sidebar-accent font-medium text-white"
                        : "text-[rgba(226,234,242,0.65)] hover:bg-white/5 hover:text-white")
                    }
                  >
                    <Icon size={15} className={active ? "text-primary" : "text-[rgba(226,234,242,0.5)]"} />
                    <span>{label}</span>
                    {badge ? (
                      <span className="ml-auto rounded-full bg-primary px-1.5 py-0.5 text-[0.625rem] leading-none text-white">
                        {badge}
                      </span>
                    ) : (
                      active && <ChevronRight size={12} className="ml-auto text-[rgba(226,234,242,0.4)]" />
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

/** "Clinic name / Page" at the top of the admin pages. */
export function AdminCrumb({ clinic }: { clinic: string }) {
  const page = currentItem(usePathname())?.label ?? "Admin";
  return (
    <nav className="flex items-center gap-1 text-xs text-muted-foreground" aria-label="Breadcrumb">
      <span>{clinic}</span>
      <span className="mx-1 opacity-40">/</span>
      <span className="font-medium text-foreground">{page}</span>
    </nav>
  );
}
