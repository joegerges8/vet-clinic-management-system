"use client";

import { useEffect, useId, useRef, useState } from "react";

import { Input } from "@/components/ui/input";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { CatalogOption } from "@/lib/vet";

/**
 * Picks one price-list item: click to see them all, or type part of the name (or scan the barcode).
 * Typing clears the choice, so the box never shows one item while another is chosen.
 */
export function ItemSearch({
  id,
  items,
  value,
  onChange,
  className,
}: {
  id: string;
  items: CatalogOption[];
  /** The chosen item's id; "" when none. */
  value: string;
  onChange: (id: string) => void;
  className?: string;
}) {
  const listId = useId();
  const listRef = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  // What was typed; null: show the chosen item's name.
  const [typed, setTyped] = useState<string | null>(null);

  const q = (typed ?? "").trim().toLowerCase();
  // Every word must be in the name, in any order: "frontline 20" finds "frontline 20 - 40 KG".
  const words = q.split(/\s+/);
  const shown = q
    ? items.filter((i) => i.barcode?.toLowerCase() === q || words.every((w) => i.name.toLowerCase().includes(w)))
    : items;

  useEffect(() => {
    if (open) listRef.current?.scrollIntoView({ block: "nearest" });
  }, [open]);

  function pick(item: CatalogOption) {
    onChange(item.id);
    setTyped(null);
    setOpen(false);
    setActive(-1);
  }

  function move(to: number) {
    const next = Math.max(0, Math.min(to, shown.length - 1));
    setOpen(true);
    setActive(next);
    listRef.current?.children[next]?.scrollIntoView({ block: "nearest" });
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (shown.length) move(active + (e.key === "ArrowDown" ? 1 : -1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      // A barcode scanner ends with Enter: the scanned item, else the only match.
      const item =
        (open ? shown[active] : undefined) ??
        (q ? (shown.find((i) => i.barcode?.toLowerCase() === q) ?? (shown.length === 1 ? shown[0] : undefined)) : undefined);
      if (item) pick(item);
    } else if (e.key === "Escape" && open) {
      e.preventDefault();
      setOpen(false);
    }
  }

  return (
    <div className="relative">
      <Input
        id={id}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined}
        autoComplete="off"
        className={className}
        placeholder="Search or choose from the price list…"
        value={typed ?? items.find((i) => i.id === value)?.name ?? ""}
        onChange={(e) => {
          setTyped(e.target.value);
          if (value) onChange("");
          setOpen(true);
          setActive(-1);
        }}
        onFocus={(e) => {
          e.target.select();
          setOpen(true);
        }}
        onClick={() => setOpen(true)}
        onBlur={() => {
          setOpen(false);
          setActive(-1);
        }}
        onKeyDown={onKeyDown}
      />
      {open && (
        <ul
          ref={listRef}
          id={listId}
          role="listbox"
          // Keeps the box focused while the list is clicked or scrolled; losing focus closes the list.
          onMouseDown={(e) => e.preventDefault()}
          className="absolute top-full right-0 left-0 z-50 mt-1 max-h-72 overflow-y-auto rounded-lg border bg-white py-1 text-sm shadow-md"
        >
          {shown.map((item, i) => (
            <li
              key={item.id}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={item.id === value}
              onClick={() => pick(item)}
              onMouseEnter={() => setActive(i)}
              className={cn(
                "flex cursor-pointer items-center justify-between gap-3 px-3 py-1.5",
                i === active && "bg-zinc-100",
                item.id === value && "font-medium text-teal-800",
              )}
            >
              <span>{item.name}</span>
              <span className="text-muted-foreground tabular-nums">{formatMoney(item.price)}</span>
            </li>
          ))}
          {shown.length === 0 && <li className="px-3 py-1.5 text-muted-foreground">No item matches.</li>}
        </ul>
      )}
    </div>
  );
}
