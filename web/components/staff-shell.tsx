import type { ReactNode } from "react";

import { signOut } from "@/app/actions";
import { requireRole, ROLE_LABEL, type Role } from "@/lib/auth";
import { loadDoctors } from "@/lib/board";
import { createClient } from "@/lib/supabase/server";

import { CurrentDoctor } from "./current-doctor";
import { NavLinks, type NavItem } from "./nav-links";

/** Menu per role. Admins see every section. */
const NAV: Record<Role, NavItem[]> = {
  reception: [
    { href: "/reception", label: "Reception" },
    { href: "/reception/calendar", label: "Calendar" },
    { href: "/customers", label: "Customers" },
  ],
  vet: [
    { href: "/vet", label: "Patients" },
    { href: "/customers", label: "Customers" },
  ],
  admin: [
    { href: "/reception", label: "Reception" },
    { href: "/reception/calendar", label: "Calendar" },
    { href: "/vet", label: "Vet" },
    { href: "/customers", label: "Customers" },
    { href: "/admin", label: "Admin" },
    { href: "/admin/catalog", label: "Price list" },
    { href: "/admin/reports", label: "Reports" },
  ],
};

/**
 * Page frame for logged-in staff: top bar, menu, user name, sign out.
 * Checks the role first; visitors without access are redirected (see requireRole).
 * Must be rendered inside <Suspense>, because it reads the login cookie.
 */
export async function StaffShell({ allowed, children }: { allowed: Role[]; children: ReactNode }) {
  const staff = await requireRole(allowed);
  // The vets share one login: show the clinic's doctors instead of the account's name.
  const name =
    staff.role === "vet"
      ? (await loadDoctors(await createClient())).map((d) => `Dr ${d.name}`).join(" · ") || staff.fullName
      : staff.fullName;

  return (
    <div className="flex min-h-full flex-1 flex-col bg-zinc-50">
      <header className="border-b border-zinc-200 bg-white">
        <div className="mx-auto flex h-14 max-w-7xl items-center gap-6 px-4">
          <span className="font-semibold text-teal-800">Vet Clinic</span>
          <NavLinks items={NAV[staff.role]} />
          <div className="ml-auto flex items-center gap-4">
            <div className="text-right leading-tight">
              <div className="text-sm font-medium">{staff.role === "vet" ? <CurrentDoctor everyone={name} /> : name}</div>
              <div className="text-xs text-zinc-500">{ROLE_LABEL[staff.role]}</div>
            </div>
            <form action={signOut}>
              <button className="rounded-md border border-zinc-300 px-3 py-1.5 text-sm hover:bg-zinc-50">
                Sign out
              </button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-7xl flex-1 p-6">{children}</main>
    </div>
  );
}

/** Shown while the role check runs. */
export function ShellFallback() {
  return (
    <div className="flex min-h-full flex-1 flex-col bg-zinc-50">
      <header className="h-14 border-b border-zinc-200 bg-white" />
      <main className="p-6 text-zinc-500">Loading…</main>
    </div>
  );
}
