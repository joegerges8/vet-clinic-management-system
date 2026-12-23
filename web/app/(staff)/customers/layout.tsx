import type { ReactNode } from "react";

import { RoleGate } from "@/components/role-gate";

/** The frame comes from app/(staff)/layout.tsx; this only checks who may open the section (admins may open all). */
export default function Layout({ children }: { children: ReactNode }) {
  return <RoleGate allowed={["reception", "vet"]}>{children}</RoleGate>;
}
