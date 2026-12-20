import type { Metadata } from "next";

import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <main className="flex flex-1 items-center justify-center bg-zinc-50 p-6">
      <div className="w-full max-w-sm rounded-xl border border-zinc-200 bg-white p-8 shadow-sm">
        <h1 className="text-xl font-semibold">Vet Clinic</h1>
        <p className="mb-6 text-sm text-zinc-500">Sign in with your staff account.</p>
        <LoginForm />
        <p className="mt-6 text-xs text-zinc-500">
          No account? Ask the clinic administrator to create one for you.
        </p>
      </div>
    </main>
  );
}
