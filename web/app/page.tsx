import { redirect } from "next/navigation";
import { Suspense } from "react";

import { getStaff, ROLE_HOME } from "@/lib/auth";

/** "/" only forwards each person to the right place. */
async function RedirectToHome(): Promise<null> {
  const staff = await getStaff();
  if (!staff) redirect("/login");
  if (!staff.role || !staff.active) redirect("/pending");
  redirect(ROLE_HOME[staff.role]);
}

export default function Home() {
  return (
    <Suspense fallback={<p className="p-8 text-zinc-500">Loading…</p>}>
      <RedirectToHome />
    </Suspense>
  );
}
