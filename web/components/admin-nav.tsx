"use client";

import {
  CalendarDays,
  ChartColumn,
  ChevronRight,
  ClipboardList,
  LayoutDashboard,
  Menu,
  Settings,
  Stethoscope,
  Tags,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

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
  const pathname = usePathname();
  // The item just clicked is highlighted at once, before its page has loaded.
  const [clicked, setClicked] = useState<{ href: string; from: string } | null>(null);
  const current = clicked && clicked.from === pathname ? clicked.href : currentItem(pathname)?.href;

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
                    onClick={() => setClicked({ href, from: pathname })}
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
    <nav className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground" aria-label="Breadcrumb">
      <span className="hidden truncate sm:inline">{clinic}</span>
      <span className="mx-1 hidden opacity-40 sm:inline">/</span>
      <span className="font-medium text-foreground">{page}</span>
    </nav>
  );
}

/**
 * The sidebar and its menu button. On wide screens the sidebar is always shown; on phones and
 * small tablets it slides in over the page when the button is pressed, and closes on a link,
 * a tap outside it, or Escape. `sidebar` is the sidebar's content, `bar` the rest of the top bar.
 */
export function AdminChrome({ sidebar, bar, children }: { sidebar: ReactNode; bar: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const [shownFor, setShownFor] = useState(pathname);
  // Close the menu after moving to another page.
  if (shownFor !== pathname) {
    setShownFor(pathname);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      {open && <div className="fixed inset-0 z-40 bg-black/40 lg:hidden" onClick={() => setOpen(false)} aria-hidden />}
      <aside
        id="admin-sidebar"
        className={
          "fixed inset-y-0 left-0 z-50 flex h-full w-64 shrink-0 flex-col bg-sidebar text-sidebar-foreground transition-transform duration-200 " +
          "lg:static lg:w-60 lg:translate-x-0 " +
          (open ? "translate-x-0 shadow-xl" : "-translate-x-full")
        }
      >
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label="Close menu"
          className="absolute top-5 right-3 flex size-8 items-center justify-center rounded-md text-[rgba(226,234,242,0.6)] hover:bg-white/5 hover:text-white lg:hidden"
        >
          <X size={16} />
        </button>
        {sidebar}
      </aside>

      <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <div className="flex shrink-0 items-center gap-3 border-b border-border bg-card px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label="Open menu"
            aria-expanded={open}
            aria-controls="admin-sidebar"
            className="-ml-1 flex size-8 shrink-0 items-center justify-center rounded-md text-foreground hover:bg-muted lg:hidden"
          >
            <Menu size={18} />
          </button>
          {bar}
        </div>
        <div className="flex-1 overflow-auto p-4 sm:p-6">{children}</div>
      </main>
    </>
  );
}
