"use client";

import { useSyncExternalStore } from "react";

/**
 * Whether bill lines are still being saved. New lines show at once, before the server has them, so the
 * payment panel waits for this: otherwise a customer could pay the total from before the last scan.
 */
let saving = false;
const listeners = new Set<() => void>();

export function setBillSaving(next: boolean) {
  if (saving === next) return;
  saving = next;
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useBillSaving(): boolean {
  return useSyncExternalStore(subscribe, () => saving, () => false);
}
