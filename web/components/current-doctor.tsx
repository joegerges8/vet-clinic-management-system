"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { createClient } from "@/lib/supabase/client";

/** Fired after a patient is handed to another doctor, so the top bar updates at once. */
export const DOCTOR_CHANGED_EVENT = "doctor-changed";

const VISIT_PAGE = /^\/vet\/visits\/([0-9a-f-]{36})/i;

/**
 * Name in the top bar for the shared vet login: on a patient's visit page, the doctor treating
 * that patient; anywhere else (or before a doctor takes the patient), all the doctors (`everyone`).
 */
export function CurrentDoctor({ everyone }: { everyone: string }) {
  const pathname = usePathname();
  const visitId = VISIT_PAGE.exec(pathname)?.[1] ?? null;
  // The doctor's name for the visit being viewed, tagged with that visit's id.
  const [current, setCurrent] = useState<{ visitId: string; name: string | null } | null>(null);

  useEffect(() => {
    if (!visitId) return;
    let cancelled = false;
    const load = async () => {
      const { data } = await createClient().from("visits").select("doctor:doctors(name)").eq("id", visitId).maybeSingle();
      if (!cancelled) setCurrent({ visitId, name: data?.doctor?.name ?? null });
    };
    void load();
    window.addEventListener(DOCTOR_CHANGED_EVENT, load);
    return () => {
      cancelled = true;
      window.removeEventListener(DOCTOR_CHANGED_EVENT, load);
    };
  }, [visitId]);

  if (!visitId) return <>{everyone}</>;
  if (current?.visitId !== visitId) return <span className="text-zinc-400">…</span>;
  return <>{current.name ? `Dr ${current.name}` : everyone}</>;
}
