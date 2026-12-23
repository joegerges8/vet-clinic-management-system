import { Suspense, type ReactNode } from "react";

import { requireRole, type Role } from "@/lib/auth";

import { PageSkeleton } from "./skeletons";

async function Check({ allowed, children }: { allowed: Role[]; children: ReactNode }) {
  await requireRole(allowed); // redirects anyone who may not open this section (admins may open all)
  return children;
}

/**
 * A section's layout: checks the role inside the shared staff frame, so the frame stays on screen
 * and only the page area shows a placeholder while the check and the page load.
 */
export function RoleGate({ allowed, children }: { allowed: Role[]; children: ReactNode }) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Check allowed={allowed}>{children}</Check>
    </Suspense>
  );
}
