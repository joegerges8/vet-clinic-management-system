"use client";

import { useEffect, useState } from "react";

import { loadCatalog } from "@/lib/catalog";
import { createClient } from "@/lib/supabase/client";
import type { CatalogOption } from "@/lib/vet";

/** The price list as last loaded in this tab: usable at once while a fresh one loads. */
let lastCatalog: CatalogOption[] | null = null;

const NONE: CatalogOption[] = [];

/**
 * The price list for a bill (2000 items), loaded by the browser once per page opened. When it came with
 * the page, opening a visit waited for it and every change to the bill sent it again.
 * `enabled`: false when the bill can no longer be changed (nothing to pick).
 */
export function useCatalog(enabled: boolean): { catalog: CatalogOption[]; catalogState: "loading" | "ready" | "failed" } {
  const [catalog, setCatalog] = useState(lastCatalog);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    loadCatalog(createClient())
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) {
          setFailed(true);
          return;
        }
        lastCatalog = data;
        setCatalog(data);
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [enabled]);

  return { catalog: catalog ?? NONE, catalogState: catalog ? "ready" : failed ? "failed" : "loading" };
}
