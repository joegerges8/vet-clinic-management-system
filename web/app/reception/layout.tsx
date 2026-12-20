import { Suspense, type ReactNode } from "react";

import { ShellFallback, StaffShell } from "@/components/staff-shell";

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<ShellFallback />}>
      <StaffShell allowed={["reception"]}>{children}</StaffShell>
    </Suspense>
  );
}
