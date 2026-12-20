import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { signOut } from "@/app/actions";
import { getStaff, ROLE_HOME } from "@/lib/auth";

export const metadata: Metadata = { title: "Waiting for access" };

async function PendingMessage() {
  const staff = await getStaff();
  if (!staff) redirect("/login");
  if (staff.role && staff.active) redirect(ROLE_HOME[staff.role]);

  return (
    <>
      <h1 className="text-xl font-semibold">
        {staff.active ? "Your account is waiting for an administrator" : "Your account is disabled"}
      </h1>
      <p className="mt-2 text-sm text-zinc-600">
        You are signed in as <strong>{staff.email}</strong>.{" "}
        {staff.active
          ? "An administrator must give you a role (reception, vet or admin) before you can use the system."
          : "Contact the clinic administrator if you think this is a mistake."}
      </p>
    </>
  );
}

export default function PendingPage() {
  return (
    <main className="flex flex-1 items-center justify-center bg-zinc-50 p-6">
      <div className="w-full max-w-md rounded-xl border border-zinc-200 bg-white p-8 shadow-sm">
        <Suspense fallback={<p className="text-zinc-500">Loading…</p>}>
          <PendingMessage />
        </Suspense>
        <form action={signOut} className="mt-6">
          <button className="rounded-md border border-zinc-300 px-4 py-2 text-sm hover:bg-zinc-50">
            Sign out
          </button>
        </form>
      </div>
    </main>
  );
}
