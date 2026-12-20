"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export type NavItem = { href: string; label: string };

export function NavLinks({ items }: { items: NavItem[] }) {
  const pathname = usePathname();

  return (
    <nav className="flex gap-1">
      {items.map((item) => {
        const active = pathname === item.href || pathname.startsWith(item.href + "/");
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
