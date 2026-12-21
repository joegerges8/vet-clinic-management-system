import { Suspense, type ReactNode } from "react";

import { ShellFallback, StaffShell } from "@/components/staff-shell";

/** Customer and pet pages: shared by reception and vets (admins see everything). */
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<ShellFallback />}>
      <StaffShell allowed={["reception", "vet"]}>{children}</StaffShell>
    </Suspense>
  );
}
