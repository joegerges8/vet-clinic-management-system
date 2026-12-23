import { Suspense, type ReactNode } from "react";

import { ShellFallback, StaffShell } from "@/components/staff-shell";

/**
 * One page frame for every staff section (admin, reception, vet, customers). Because it sits
 * above all of them, it stays on screen when staff move between sections: only the page changes.
 * Each section's own layout checks that the role may open it.
 */
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<ShellFallback />}>
      <StaffShell allowed={["reception", "vet", "admin"]}>{children}</StaffShell>
    </Suspense>
  );
}
