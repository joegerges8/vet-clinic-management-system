"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export type NavItem = { href: string; label: string };

export function NavLinks({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  // The most specific item that matches is highlighted (/admin/catalog: "Price list", not "Admin").
  const current = items
    .filter((item) => pathname === item.href || pathname.startsWith(item.href + "/"))
    .sort((x, y) => y.href.length - x.href.length)[0]?.href;

  return (
    <nav className="flex gap-1">
      {items.map((item) => {
        const active = item.href === current;
        return (
          <Link
            key={item.href}
            href={item.href}
            className={
              "rounded-md px-3 py-1.5 text-sm font-medium " +
              (active ? "bg-teal-50 text-teal-800" : "text-zinc-600 hover:bg-zinc-100")
            }
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
