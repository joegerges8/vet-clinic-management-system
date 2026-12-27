import type { ReactNode } from "react";

import { requireRole, ROLE_LABEL, type Role } from "@/lib/auth";
import { loadBoard, loadDoctors } from "@/lib/board";
import { createClient } from "@/lib/supabase/server";

import { AdminChrome } from "./admin-nav";
import { AdminFrame, FRAME_CLASS, SidebarBrand, SidebarUser } from "./admin-shell";
import { CurrentDoctor } from "./current-doctor";
import { StaffNav } from "./staff-nav";

/**
 * Page frame for logged-in staff: dark sidebar with the menu, the user's name and sign out.
 * Admins get their own menu and top bar (AdminFrame); the look is the same.
 * Checks the role first; visitors without access are redirected (see requireRole).
 * Must be rendered inside <Suspense>, because it reads the login cookie.
 */
export async function StaffShell({ allowed, children }: { allowed: Role[]; children: ReactNode }) {
  const staff = await requireRole(allowed);
  if (staff.role === "admin") return <AdminFrame staff={staff}>{children}</AdminFrame>;

  const supabase = await createClient();
  const [{ data: clinic }, visits, doctors] = await Promise.all([
    supabase.from("clinic_settings").select("name").maybeSingle(),
    // Only the menu's count needs it: a failure here must not take the whole page down.
    loadBoard(supabase).catch(() => []),
    staff.role === "vet" ? loadDoctors(supabase) : [],
  ]);
  const clinicName = clinic?.name || "Vet Clinic";
  // The vets share one login: show the clinic's doctors instead of the account's name.
  const doctorNames = doctors.map((d) => `Dr\u00a0${d.name}`).join(" · ") || staff.fullName;

  return (
    <div className={FRAME_CLASS}>
      <AdminChrome
        barOnlyOnSmall
        sidebar={
          <>
            <SidebarBrand clinicName={clinicName} />
            <StaffNav role={staff.role} initial={visits} />
            <SidebarUser
              name={staff.role === "vet" ? <CurrentDoctor everyone={doctorNames} /> : staff.fullName}
              role={ROLE_LABEL[staff.role]}
            />
          </>
        }
        bar={<span className="truncate text-sm font-semibold">{clinicName}</span>}
      >
        <div className="max-w-screen-2xl">{children}</div>
      </AdminChrome>
    </div>
  );
}

/** Shown while the role check runs: the empty frame, so nothing jumps when the page arrives. */
export function ShellFallback() {
  return (
    <div className={FRAME_CLASS}>
      <div className="hidden w-60 shrink-0 bg-sidebar lg:block" />
      <main className="p-6 text-muted-foreground">Loading…</main>
    </div>
  );
}
