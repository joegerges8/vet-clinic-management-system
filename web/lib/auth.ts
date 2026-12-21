import "server-only";

import { redirect } from "next/navigation";
import { cache } from "react";

import { createClient } from "@/lib/supabase/server";

export type Role = "reception" | "vet" | "admin";

export type Staff = {
  id: string;
  email: string;
  fullName: string;
  role: Role | null;
  active: boolean;
};

/** Where each role lands after logging in. */
export const ROLE_HOME: Record<Role, string> = {
  reception: "/reception",
  vet: "/vet",
  admin: "/admin",
};

export const ROLE_LABEL: Record<Role, string> = {
  reception: "Reception",
  vet: "Veterinarian",
  admin: "Administrator",
};

/**
 * The logged-in staff member and their role, or null when nobody is logged in.
 * Cached per request, so layouts and pages can all call it.
 */
export const getStaff = cache(async (): Promise<Staff | null> => {
  const supabase = await createClient();

  // getClaims() verifies the login token's signature, so it cannot be faked by editing cookies.
  // The check runs locally with the project's public key: no round trip to Supabase.
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, role, active")
    .eq("id", claims.sub)
    .maybeSingle();

  const email = typeof claims.email === "string" ? claims.email : "";
  return {
    id: claims.sub,
    email,
    fullName: profile?.full_name || email,
    role: (profile?.role as Role | null) ?? null,
    active: profile?.active ?? false,
  };
});

/**
 * Use at the top of a protected layout or page.
 * Sends visitors to the right place when they may not see it:
 * not logged in → /login, no role or deactivated → /pending, wrong role → their own home.
 * Admins may open every section.
 */
export async function requireRole(allowed: Role[]): Promise<Staff & { role: Role }> {
  const staff = await getStaff();
  if (!staff) redirect("/login");
  if (!staff.role || !staff.active) redirect("/pending");
  if (staff.role !== "admin" && !allowed.includes(staff.role)) {
    redirect(ROLE_HOME[staff.role]);
  }
  return staff as Staff & { role: Role };
}
