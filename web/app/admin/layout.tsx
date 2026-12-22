import { Suspense, type ReactNode } from "react";

import { AdminShell, AdminShellFallback } from "@/components/admin-shell";

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<AdminShellFallback />}>
      <AdminShell>{children}</AdminShell>
    </Suspense>
  );
}
