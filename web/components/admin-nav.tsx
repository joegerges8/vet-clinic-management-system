"use client";

import {
  BedDouble,
  CalendarDays,
  ChartColumn,
  ChevronRight,
  ClipboardList,
  LayoutDashboard,
  Menu,
  MessageCircle,
  Receipt,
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

import { MESSAGES_PATH, useUnreadMessages } from "@/lib/use-unread-messages";

type Item = { href: string; label: string; icon: LucideIcon };
/** A sidebar entry that opens to show its sub-pages instead of being a link itself. */
type Folder = { label: string; icon: LucideIcon; prefix: string; items: Item[] };
type Entry = Item | Folder;
const isFolder = (e: Entry): e is Folder => "items" in e;

/** The admin sidebar, in groups. Links outside /admin open the reception and vet screens. */
const GROUPS: { label: string; items: Entry[] }[] = [
  {
    label: "Overview",
    items: [
      { href: "/admin", label: "Dashboard", icon: LayoutDashboard },
      {
        label: "Reports",
        icon: ChartColumn,
        prefix: "/admin/reports",
        items: [
          { href: "/admin/reports", label: "Daily report", icon: ChartColumn },
          { href: "/admin/reports/monthly", label: "Monthly report", icon: ChartColumn },
        ],
      },
    ],
  },
  {
    label: "Clinic",
    items: [
      { href: "/reception", label: "Reception", icon: ClipboardList },
      { href: "/reception/calendar", label: "Calendar", icon: CalendarDays },
      { href: "/vet", label: "Vet", icon: Stethoscope },
      { href: "/hospitalization", label: "Hospitalization", icon: BedDouble },
      { href: "/customers", label: "Customers", icon: Users },
      { href: MESSAGES_PATH, label: "WhatsApp messages", icon: MessageCircle },
    ],
  },
  {
    label: "Admin",
    items: [
      { href: "/admin/catalog", label: "Price list", icon: Tags },
      { href: "/admin/expenses", label: "Expenses", icon: Receipt },
      { href: "/admin/settings", label: "Staff & settings", icon: Settings },
    ],
  },
];

const ALL = GROUPS.flatMap((g) => g.items).flatMap((e) => (isFolder(e) ? e.items : [e]));

/** The most specific item matching the address (/admin/catalog is "Price list", not "Dashboard"). */
function currentItem(pathname: string): Item | undefined {
  return ALL.filter((i) => pathname === i.href || pathname.startsWith(i.href + "/")).sort(
    (x, y) => y.href.length - x.href.length,
  )[0];
}

/** Sidebar links. `badges` puts a count next to an item, keyed by its link. */
export function AdminNav({ badges }: { badges: Record<string, number> }) {
  const pathname = usePathname();
  const unread = useUnreadMessages(badges[MESSAGES_PATH] ?? 0);
  // The item just clicked is highlighted at once, before its page has loaded.
  const [clicked, setClicked] = useState<{ href: string; from: string } | null>(null);
  const current = clicked && clicked.from === pathname ? clicked.href : currentItem(pathname)?.href;

  // Folders open by themselves on their own pages; a click on the folder opens or closes it.
  const [opened, setOpened] = useState<Record<string, boolean>>({});

  const link = ({ href, label, icon: Icon }: Item, sub = false) => {
    const active = href === current;
    const badge = href === MESSAGES_PATH ? unread : badges[href];
    return (
      <li key={href}>
        <Link
          href={href}
          onClick={() => setClicked({ href, from: pathname })}
          aria-current={active ? "page" : undefined}
          className={
            "relative flex w-full items-center gap-3 overflow-hidden rounded-md py-2 text-[0.8125rem] transition-colors duration-150 " +
            (sub ? "pr-3 pl-10 rail:opacity-0 " : "px-3 ") +
            (active ? "bg-sidebar-accent font-medium text-white" : "text-[rgba(226,234,242,0.65)] hover:bg-white/5 hover:text-white")
          }
        >
          {!sub && <Icon size={15} className={`shrink-0 ${active ? "text-primary" : "text-[rgba(226,234,242,0.5)]"}`} />}
          <span className="whitespace-nowrap transition-opacity duration-150 rail:opacity-0">{label}</span>
          {badge ? (
            <span className="ml-auto rounded-full bg-primary px-1.5 py-0.5 text-[0.625rem] leading-none text-white rail:absolute rail:top-0 rail:right-0 rail:px-1">{badge}</span>
          ) : (
            active && <ChevronRight size={12} className="ml-auto text-[rgba(226,234,242,0.4)] rail:opacity-0" />
          )}
        </Link>
      </li>
    );
  };

  return (
    <nav className="flex-1 overflow-x-hidden overflow-y-auto px-3 py-4 rail:[scrollbar-width:none]">
      {GROUPS.map((group) => (
        <div key={group.label} className="mb-5">
          <p className="mb-1.5 px-3 text-[0.625rem] font-semibold tracking-[0.08em] whitespace-nowrap text-[rgba(226,234,242,0.35)] uppercase transition-opacity duration-150 rail:opacity-0">
            {group.label}
          </p>
          <ul className="space-y-0.5">
            {group.items.map((entry) => {
              if (!isFolder(entry)) return link(entry);
              const inside = pathname === entry.prefix || pathname.startsWith(entry.prefix + "/");
              const open = opened[entry.prefix] ?? inside;
              const Icon = entry.icon;
              return (
                <li key={entry.prefix}>
                  <button
                    type="button"
                    onClick={() => setOpened((o) => ({ ...o, [entry.prefix]: !open }))}
                    aria-expanded={open}
                    className={
                      "flex w-full items-center gap-3 overflow-hidden rounded-md px-3 py-2 text-[0.8125rem] transition-colors duration-150 hover:bg-white/5 hover:text-white " +
                      (inside ? "font-medium text-white" : "text-[rgba(226,234,242,0.65)]")
                    }
                  >
                    <Icon size={15} className={`shrink-0 ${inside ? "text-primary" : "text-[rgba(226,234,242,0.5)]"}`} />
                    <span className="whitespace-nowrap transition-opacity duration-150 rail:opacity-0">{entry.label}</span>
                    <ChevronRight
                      size={12}
                      className={"ml-auto text-[rgba(226,234,242,0.4)] transition-transform rail:opacity-0 " + (open ? "rotate-90" : "")}
                    />
                  </button>
                  {open && <ul className="mt-0.5 space-y-0.5">{entry.items.map((i) => link(i, true))}</ul>}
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
 * The sidebar and its menu button. On wide screens the sidebar is a strip of icons that
 * opens over the page on hover (globals.css, .staff-sidebar); on phones and
 * small tablets it slides in over the page when the button is pressed, and closes on a link,
 * a tap outside it, or Escape. `sidebar` is the sidebar's content, `bar` the rest of the top bar.
 * `barOnlyOnSmall` hides the top bar on wide screens (reception and vets: only the menu button needs it).
 */
export function AdminChrome({
  sidebar,
  bar,
  barOnlyOnSmall = false,
  children,
}: {
  sidebar: ReactNode;
  bar: ReactNode;
  barOnlyOnSmall?: boolean;
  children: ReactNode;
}) {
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
      <div className="sidebar-space hidden shrink-0 lg:block" aria-hidden />
      <aside
        id="admin-sidebar"
        className={
          "staff-sidebar fixed inset-y-0 left-0 z-50 flex h-full flex-col overflow-hidden bg-sidebar text-sidebar-foreground transition-[translate,width] duration-200 " +
          "max-lg:w-64 lg:translate-x-0 " +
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
        <div className={`flex shrink-0 items-center gap-3 border-b border-border bg-card px-4 py-3 sm:px-6 ${barOnlyOnSmall ? "lg:hidden" : ""}`}>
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
