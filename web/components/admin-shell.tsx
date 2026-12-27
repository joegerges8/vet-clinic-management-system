import { LogOut, PawPrint } from "lucide-react";
import { Inter } from "next/font/google";
import type { ReactNode } from "react";

import { signOut } from "@/app/actions";
import { ROLE_LABEL, type Role, type Staff } from "@/lib/auth";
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

/** The outer box of every staff page: sidebar and page side by side, in the clinic's colours (globals.css). */
export const FRAME_CLASS = `${inter.variable} admin-theme flex h-dvh w-full overflow-hidden`;

/** The short name shown in the app. Receipts and prescriptions print the full name from the settings. */
export const APP_NAME = "Medivet";

/** The name with the paw, at the top of the sidebar. */
export function SidebarBrand() {
  return (
    <div className="flex items-center gap-2.5 border-b border-sidebar-border py-5 pr-12 pl-5 lg:pr-4 lg:pl-4">
      <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary">
        <PawPrint size={16} className="text-white" />
      </div>
      <div className="whitespace-nowrap transition-opacity duration-150 rail:opacity-0">
        <p className="text-[0.8125rem] leading-tight font-bold tracking-[-0.01em] text-white">{APP_NAME}</p>
        <p className="text-[0.625rem] tracking-[0.04em] text-[rgba(226,234,242,0.5)]">CLINIC SYSTEM</p>
      </div>
    </div>
  );
}

/** Who is logged in, with Sign out, at the bottom of the sidebar. `badge` is the initials in the round badge. */
export function SidebarUser({ name, role, badge }: { name: ReactNode; role: string; badge?: string }) {
  return (
    <div className="overflow-hidden border-t border-sidebar-border px-3 py-3">
      <div className="flex items-center gap-2.5 rounded-md px-3 py-2">
        {badge && (
          <div className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-[0.6875rem] font-semibold text-white">
            {badge}
          </div>
        )}
        <div className={`min-w-0 text-left transition-opacity duration-150 lg:shrink-0 rail:opacity-0 ${badge ? "lg:w-28" : "lg:w-36"}`}>
          <p className={`text-xs font-medium text-sidebar-foreground ${badge ? "truncate" : ""}`}>{name}</p>
          <p className="truncate text-[0.625rem] text-[rgba(226,234,242,0.6)]">{role}</p>
        </div>
        <form action={signOut} className="ml-auto">
          <button
            title="Sign out"
            aria-label="Sign out"
            className="flex size-8 items-center justify-center rounded-md text-[rgba(226,234,242,0.6)] hover:bg-white/5 hover:text-white"
          >
            <LogOut size={14} />
          </button>
        </form>
      </div>
    </div>
  );
}

/**
 * The admin frame around any page, for a logged-in admin. StaffShell uses it too, so an admin
 * keeps the sidebar on the reception, calendar, vet and customer pages.
 */
export async function AdminFrame({ staff, children }: { staff: Staff & { role: Role }; children: ReactNode }) {
  const supabase = await createClient();
  const [{ count: inClinic }, { count: hospitalized }, { count: unread }] = await Promise.all([
    supabase.from("visits").select("id", { count: "exact", head: true }).in("status", OPEN_STATUSES),
    supabase.from("visits").select("id", { count: "exact", head: true }).eq("status", "hospitalized"),
    supabase
      .from("whatsapp_messages_in")
      .select("id", { count: "exact", head: true })
      .is("seen_at", null)
      .neq("kind", "reaction"),
  ]);

  return (
    <div className={FRAME_CLASS}>
      <AdminChrome
        sidebar={
          <>
            <SidebarBrand />

            <AdminNav badges={{ "/reception": (inClinic ?? 0) - (hospitalized ?? 0), "/hospitalization": hospitalized ?? 0, "/admin/messages": unread ?? 0 }} />

            <SidebarUser name={staff.fullName} role={ROLE_LABEL[staff.role]} badge={initials(staff.fullName)} />
          </>
        }
        bar={
          <>
            <AdminCrumb clinic={APP_NAME} />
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
