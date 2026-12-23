"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { formatTime } from "@/lib/format";
import { consultationSchema, type ConsultationInput } from "@/lib/vet";

import { saveConsultation } from "../../actions";

export type SaveState =
  | { kind: "saved"; at: string | null }
  | { kind: "dirty" }
  | { kind: "saving" }
  | { kind: "invalid"; message: string }
  | { kind: "error"; message: string };

/** Pause in typing before saving. */
const DEBOUNCE_MS = 1200;

/**
 * Keeps the exam and follow-up fields saved while the vet types: each pause in typing saves
 * the whole consultation. Saves never overlap; changes made during a save are saved right after.
 * `flush()` saves now (used before Finish) and resolves to false if it could not.
 */
export function useConsultationAutosave(visitId: string, initial: ConsultationInput, enabled: boolean) {
  const [values, setValues] = useState(initial);
  const [state, setState] = useState<SaveState>({ kind: "saved", at: null });
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<keyof ConsultationInput, string>>>({});

  const latest = useRef(initial);
  const savedJson = useRef(JSON.stringify(initial));
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlight = useRef<Promise<boolean> | null>(null);

  const saveNow = useCallback(async (): Promise<boolean> => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (inFlight.current) await inFlight.current;

    // Loops when the vet typed something while a save was running: that is saved right after.
    for (;;) {
      const snapshot = latest.current;
      const json = JSON.stringify(snapshot);
      if (json === savedJson.current) return true;

      const parsed = consultationSchema.safeParse(snapshot);
      if (!parsed.success) {
        const errors: Partial<Record<keyof ConsultationInput, string>> = {};
        for (const issue of parsed.error.issues) errors[issue.path[0] as keyof ConsultationInput] ??= issue.message;
        setFieldErrors(errors);
        setState({ kind: "invalid", message: parsed.error.issues[0]?.message ?? "Check the form." });
        return false;
      }
      setFieldErrors({});
      setState({ kind: "saving" });

      const request = saveConsultation(visitId, snapshot)
        .then((result) => {
          if ("error" in result) {
            setState({ kind: "error", message: result.error });
            return false;
          }
          savedJson.current = json;
          setState(
            JSON.stringify(latest.current) === json ? { kind: "saved", at: formatTime(new Date()) } : { kind: "dirty" },
          );
          return true;
        })
        .catch(() => {
          setState({ kind: "error", message: "Not saved: no connection. It will try again when you type." });
          return false;
        });

      inFlight.current = request;
      const ok = await request;
      inFlight.current = null;
      if (!ok) return false;
    }
  }, [visitId]);

  const set = useCallback(
    (field: keyof ConsultationInput, value: string) => {
      if (!enabled) return;
      latest.current = { ...latest.current, [field]: value };
      setValues(latest.current);
      setState({ kind: "dirty" });
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(saveNow, DEBOUNCE_MS);
    },
    [enabled, saveNow],
  );

  // Warn before closing the tab with unsaved changes; save what is pending when leaving the page.
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (JSON.stringify(latest.current) !== savedJson.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      if (timer.current) {
        clearTimeout(timer.current);
        void saveNow();
      }
    };
  }, [saveNow]);

  return { values, set, state, fieldErrors, flush: saveNow };
}
