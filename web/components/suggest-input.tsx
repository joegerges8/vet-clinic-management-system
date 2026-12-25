"use client";

import { useId, useState } from "react";

import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/**
 * A text box with a list of suggestions under it, in the app's own (light) style.
 * Used in place of a <datalist>, whose list the browser draws itself (dark on a dark Windows theme).
 * Anything may still be typed; picking a suggestion fills the box.
 */
export function SuggestInput({
  id,
  value,
  onChange,
  options,
  className,
  placeholder,
  maxLength,
  maxShown = 50,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  options: string[];
  className?: string;
  placeholder?: string;
  maxLength?: number;
  maxShown?: number;
}) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);

  const q = value.trim().toLowerCase();
  // Names that start with the text first, then those that contain it; all of them while empty.
  const shown = (
    q
      ? [...options.filter((o) => o.toLowerCase().startsWith(q)), ...options.filter((o) => !o.toLowerCase().startsWith(q) && o.toLowerCase().includes(q))]
      : options
  )
    .filter((o) => o.toLowerCase() !== q)
    .slice(0, maxShown);
  const visible = open && shown.length > 0;

  function pick(option: string) {
    onChange(option);
    setOpen(false);
    setActive(-1);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((a) => Math.min(a + 1, shown.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter" && visible && active >= 0) {
      e.preventDefault();
      pick(shown[active]);
    } else if (e.key === "Escape" && visible) {
      e.preventDefault();
      setOpen(false);
    }
  }

  return (
    <div className="relative">
      <Input
        id={id}
        role="combobox"
        aria-expanded={visible}
        aria-controls={listId}
        aria-autocomplete="list"
        autoComplete="off"
        className={className}
        placeholder={placeholder}
        maxLength={maxLength}
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
          setActive(-1);
        }}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
      />
      {visible && (
        <ul
          id={listId}
          role="listbox"
          className="absolute top-full right-0 left-0 z-50 mt-1 max-h-64 overflow-y-auto rounded-lg border bg-white py-1 text-sm shadow-md"
        >
          {shown.map((o, i) => (
            <li
              key={o}
              role="option"
              aria-selected={i === active}
              // mousedown, not click: picking must happen before the box loses focus and closes the list.
              onMouseDown={(e) => {
                e.preventDefault();
                pick(o);
              }}
              onMouseEnter={() => setActive(i)}
              className={cn("cursor-pointer px-3 py-1.5", i === active ? "bg-zinc-100" : "hover:bg-zinc-50")}
            >
              {o}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
