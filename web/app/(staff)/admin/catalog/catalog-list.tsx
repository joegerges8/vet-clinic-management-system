"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { fetchAll } from "@/lib/fetch-all";
import { createClient } from "@/lib/supabase/client";

import { CatalogTable, type CatalogRow } from "./catalog-table";

/** The list as last seen in this tab: shown at once while a fresh one loads. */
let lastItems: CatalogRow[] | null = null;

/** Every item with its latest cost. The database lets only admins and reception read costs. */
async function loadItems(): Promise<CatalogRow[]> {
  const supabase = createClient();
  const [items, costs] = await Promise.all([
    fetchAll((from, to) =>
      supabase
        .from("catalog_items")
        .select("id, name, type, price, unit, vaccine_valid_days, active, barcode, species, price_group, min_kg, max_kg, kg_per_unit, parasite_control")
        .order("type")
        .order("name")
        .order("id")
        .range(from, to),
    ),
    fetchAll((from, to) =>
      supabase.from("item_costs").select("catalog_item_id, cost").order("valid_from", { ascending: false }).order("id").range(from, to),
    ),
  ]);
  const error = items.error ?? costs.error;
  if (error) throw new Error(error.message);
  // The latest cost of each item (rows come newest first).
  const costOf = new Map<string, number>();
  for (const c of costs.data) if (!costOf.has(c.catalog_item_id)) costOf.set(c.catalog_item_id, c.cost);
  return items.data.map((i) => ({ ...i, cost: costOf.get(i.id) ?? null }));
}

/**
 * The price list with its costs, to manage: the same for admins and reception.
 * The browser loads it once and then changes only the edited row; when it came with the page,
 * every save or deactivation sent all 2000 items again.
 */
export function CatalogList() {
  const [items, setItems] = useState(lastItems);
  const [error, setError] = useState("");
  /** Counts the changes made here, so a load that started before one does not undo it on screen. */
  const changes = useRef(0);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        for (;;) {
          const before = changes.current;
          const loaded = await loadItems();
          if (cancelled) return;
          if (before !== changes.current) continue;
          lastItems = loaded;
          setItems(loaded);
          return;
        }
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "unknown error");
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  /** Puts a changed or new item in the list. */
  const onChange = useCallback((row: CatalogRow) => {
    changes.current++;
    setItems((list) => {
      const next = withRow(list ?? [], row);
      lastItems = next;
      return next;
    });
  }, []);

  if (items) return <CatalogTable items={items} onChange={onChange} />;
  if (error) return <p className="text-sm text-destructive">The price list could not be loaded: {error}</p>;
  return <div className="h-96 animate-pulse rounded-xl border bg-white" role="status" aria-label="Loading the price list" />;
}

function withRow(list: CatalogRow[], row: CatalogRow): CatalogRow[] {
  if (list.some((i) => i.id === row.id)) return list.map((i) => (i.id === row.id ? row : i));
  // A new item goes in its alphabetical place among its type.
  const at = list.findIndex((i) => i.type === row.type && i.name.localeCompare(row.name) > 0);
  return at === -1 ? [...list, row] : [...list.slice(0, at), row, ...list.slice(at)];
}
