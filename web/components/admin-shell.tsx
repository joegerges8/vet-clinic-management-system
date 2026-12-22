import { LogOut, PawPrint } from "lucide-react";
import { Inter } from "next/font/google";
import type { ReactNode } from "react";

import { signOut } from "@/app/actions";
import { requireRole, ROLE_LABEL, type Role, type Staff } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { OPEN_STATUSES } from "@/lib/visit";

import { AdminChrome, AdminCrumb, AdminNav } from "./admin-nav";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

/** Initials for the round badge: "Joe Gerges" → "JG". */
function initials(name: string): string {
  const parts = name.replace(/@.*/, "").split(/[\s._-]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "A";
}

/**
 * Page frame for the admin pages: dark sidebar on the left, a thin top bar, and the page.
 * Admins only (others are redirected by requireRole). Must be rendered inside <Suspense>.
 */
export async function AdminShell({ children }: { children: ReactNode }) {
  return <AdminFrame staff={await requireRole(["admin"])}>{children}</AdminFrame>;
}

/**
 * The admin frame around any page, for a logged-in admin. StaffShell uses it too, so an admin
 * keeps the sidebar on the reception, calendar, vet and customer pages.
 */
export async function AdminFrame({ staff, children }: { staff: Staff & { role: Role }; children: ReactNode }) {
  const supabase = await createClient();
  const [{ data: clinic }, { count: inClinic }] = await Promise.all([
    supabase.from("clinic_settings").select("name").maybeSingle(),
    supabase.from("visits").select("id", { count: "exact", head: true }).in("status", OPEN_STATUSES),
  ]);
  const clinicName = clinic?.name || "Vet Clinic";

  return (
    <div className={`${inter.variable} admin-theme flex h-dvh w-full overflow-hidden`}>
      <AdminChrome
        sidebar={
          <>
            <div className="flex items-center gap-2.5 border-b border-sidebar-border py-5 pr-12 pl-5 lg:pr-5">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary">
                <PawPrint size={16} className="text-white" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-[0.8125rem] leading-tight font-bold tracking-[-0.01em] text-white">{clinicName}</p>
                <p className="text-[0.625rem] tracking-[0.04em] text-[rgba(226,234,242,0.5)]">CLINIC SYSTEM</p>
              </div>
            </div>

            <AdminNav badges={{ "/reception": inClinic ?? 0 }} />

            <div className="border-t border-sidebar-border px-3 py-3">
              <div className="flex items-center gap-2.5 rounded-md px-3 py-2">
                <div className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-[0.6875rem] font-semibold text-white">
                  {initials(staff.fullName)}
                </div>
                <div className="min-w-0 text-left">
                  <p className="truncate text-xs font-medium text-sidebar-foreground">{staff.fullName}</p>
                  <p className="truncate text-[0.625rem] text-[rgba(226,234,242,0.4)]">{ROLE_LABEL[staff.role]}</p>
                </div>
                <form action={signOut} className="ml-auto">
                  <button
                    title="Sign out"
                    aria-label="Sign out"
                    className="flex size-8 items-center justify-center rounded-md text-[rgba(226,234,242,0.45)] hover:bg-white/5 hover:text-white"
                  >
                    <LogOut size={14} />
                  </button>
                </form>
              </div>
            </div>
          </>
        }
        bar={
          <>
            <AdminCrumb clinic={clinicName} />
            <div className="ml-auto flex shrink-0 items-center gap-3">
              <span className="flex items-center gap-1.5 rounded-full bg-[#d1fae5] px-2.5 py-1 text-[0.6875rem] font-medium whitespace-nowrap text-[#065f46]">
                <span className="size-1.5 animate-pulse rounded-full bg-emerald-500" />
                {inClinic ?? 0} <span className="hidden sm:inline">in the clinic now</span>
                <span className="sm:hidden">in clinic</span>
              </span>
              <span className="hidden text-xs text-muted-foreground md:inline">{formatDate(new Date())}</span>
            </div>
          </>
        }
      >
        {children}
      </AdminChrome>
    </div>
  );
}

/** Shown while the role check runs: the same frame, empty. */
export function AdminShellFallback() {
  return (
    <div className={`${inter.variable} admin-theme flex h-dvh w-full overflow-hidden`}>
      <aside className="hidden h-full w-60 shrink-0 bg-sidebar lg:block" />
      <main className="flex flex-1 flex-col">
        <div className="h-[45px] border-b border-border bg-card" />
        <p className="p-4 text-sm text-muted-foreground sm:p-6">Loading…</p>
      </main>
    </div>
  );
}
