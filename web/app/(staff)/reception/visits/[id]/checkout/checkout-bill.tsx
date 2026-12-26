"use client";

import { type ComponentProps, useEffect, useState } from "react";

import { BillEditor } from "@/components/bill-editor";
import { loadCatalog } from "@/lib/catalog";
import { createClient } from "@/lib/supabase/client";
import type { CatalogOption } from "@/lib/vet";

/** The price list from the last checkout opened in this tab: usable at once while a fresh one loads. */
let lastCatalog: CatalogOption[] | null = null;

/**
 * The bill at checkout. The browser loads the price list (2000 items) once per checkout; when it came with
 * the page, every scan sent it again and the item took seconds to appear. The server sets the price of each line.
 */
export function CheckoutBill(props: Omit<ComponentProps<typeof BillEditor>, "catalog" | "catalogState">) {
  const [catalog, setCatalog] = useState(lastCatalog);
  const [failed, setFailed] = useState(false);
  const { readOnly } = props;

  useEffect(() => {
    if (readOnly) return;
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
  }, [readOnly]);

  return <BillEditor {...props} catalog={catalog ?? NONE} catalogState={catalog ? "ready" : failed ? "failed" : "loading"} />;
}

const NONE: CatalogOption[] = [];
