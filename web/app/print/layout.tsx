import { Suspense, type ReactNode } from "react";

import { requireRole } from "@/lib/auth";

/** Printouts: no top bar, white page. Reception and vets (and admins) may print. */
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-zinc-500">Loading…</p>}>
      <Guard>{children}</Guard>
    </Suspense>
  );
}

async function Guard({ children }: { children: ReactNode }) {
  await requireRole(["reception", "vet"]);
  return <div className="flex-1 bg-zinc-100 print:bg-white">{children}</div>;
}
