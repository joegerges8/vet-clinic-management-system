"use client";

import { Loader2Icon, PawPrintIcon, SearchIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { formatDate, formatPhone, normalizeSearch } from "@/lib/format";
import { createClient } from "@/lib/supabase/client";

/** Wait this long after the last key press before searching. */
const DEBOUNCE_MS = 250;
/** Shorter queries are not sent (too many matches to be useful). */
const MIN_LENGTH = 2;

type Pet = { name: string; species: string; deceased: boolean };

type Result = {
  id: string;
  fullName: string;
  phone: string;
  isReturning: boolean;
  lastVisitAt: string | null;
  pets: Pet[];
};

type SearchState =
  | { status: "idle" }
  | { status: "loading"; results: Result[] }
  | { status: "done"; results: Result[] }
  | { status: "error" };

function ownerHref(id: string) {
  return `/customers/${id}`;
}

/**
 * Customer search box (reception home and the Customers page): finds customers by name, last name, phone or pet name
 * while typing. Up/Down choose a result, Enter opens it, Escape clears.
 * Runs as the logged-in user, so the database's role rules apply.
 */
export function OwnerSearch() {
  const router = useRouter();
  const listId = useId();
  const [query, setQuery] = useState("");
  const [state, setState] = useState<SearchState>({ status: "idle" });
  const [active, setActive] = useState(0);
  // Each search gets a number; answers to older searches are ignored,
  // so a slow reply can never overwrite the results for newer typing.
  const latestRequest = useRef(0);

  const normalized = normalizeSearch(query);
  const tooShort = normalized.length < MIN_LENGTH;

  useEffect(() => {
    const request = ++latestRequest.current;
    if (tooShort) return;

    const timer = setTimeout(async () => {
      setState((prev) => ({
        status: "loading",
        results: prev.status === "done" || prev.status === "loading" ? prev.results : [],
      }));
      try {
        const results = await searchOwners(normalized);
        if (request !== latestRequest.current) return;
        setState({ status: "done", results });
        setActive(0);
      } catch {
        if (request !== latestRequest.current) return;
        setState({ status: "error" });
      }
    }, DEBOUNCE_MS);

    return () => clearTimeout(timer);
  }, [normalized, tooShort]);

  const shown = tooShort ? { status: "idle" as const } : state;
  const results = shown.status === "done" || shown.status === "loading" ? shown.results : [];

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown" && results.length) {
      event.preventDefault();
      setActive((i) => (i + 1) % results.length);
    } else if (event.key === "ArrowUp" && results.length) {
      event.preventDefault();
      setActive((i) => (i - 1 + results.length) % results.length);
    } else if (event.key === "Enter" && results[active]) {
      event.preventDefault();
      router.push(ownerHref(results[active].id));
    } else if (event.key === "Escape") {
      setQuery("");
    }
  }

  return (
    <div className="space-y-3">
      <div className="relative">
        <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground" />
        <Input
          autoFocus
          type="search"
          role="combobox"
          aria-label="Search customers"
          aria-expanded={results.length > 0}
          aria-controls={listId}
          aria-activedescendant={results[active] ? `${listId}-${active}` : undefined}
          autoComplete="off"
          placeholder="Search by name, phone or pet name…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={onKeyDown}
          className="h-11 bg-white pl-10 text-base md:text-base"
        />
        {shown.status === "loading" && (
          <Loader2Icon className="absolute top-1/2 right-3 size-5 -translate-y-1/2 animate-spin text-muted-foreground" />
        )}
      </div>

      {shown.status === "error" && (
        <p className="text-sm text-destructive">Search failed. Check the connection and try again.</p>
      )}

      {shown.status === "done" && results.length === 0 && (
        <p className="rounded-lg border border-dashed bg-white p-4 text-sm text-muted-foreground">
          No customer found for “{query.trim()}”. Check the spelling, or{" "}
          <Link
            href={`/customers/new?q=${encodeURIComponent(query.trim())}`}
            className="font-medium text-primary underline underline-offset-2"
          >
            create a new customer
          </Link>
          .
        </p>
      )}

      {results.length > 0 && (
        <ul id={listId} role="listbox" aria-label="Customers" className="divide-y overflow-hidden rounded-lg border bg-white">
          {results.map((owner, i) => (
            <li key={owner.id} id={`${listId}-${i}`} role="option" aria-selected={i === active}>
              <Link
                href={ownerHref(owner.id)}
                onMouseEnter={() => setActive(i)}
                className={
                  "flex items-center gap-4 px-4 py-3 " + (i === active ? "bg-secondary" : "hover:bg-zinc-50")
                }
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate font-medium">{owner.fullName}</span>
                    {owner.isReturning ? (
                      <Badge variant="secondary">Returning</Badge>
                    ) : (
                      <Badge variant="outline">New</Badge>
                    )}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                    <span className="tabular-nums">{formatPhone(owner.phone)}</span>
                    {owner.pets.length > 0 && (
                      <span className="flex items-center gap-1">
                        <PawPrintIcon className="size-3.5" />
                        {owner.pets.map((p) => `${p.name} (${p.species})${p.deceased ? " †" : ""}`).join(", ")}
                      </span>
                    )}
                  </div>
                </div>
                {owner.lastVisitAt && (
                  <div className="shrink-0 text-right text-xs text-muted-foreground">
                    Last visit
                    <div className="text-sm text-foreground">{formatDate(owner.lastVisitAt)}</div>
                  </div>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Calls search_owners, then fetches the pets of the matches in one extra query. */
async function searchOwners(q: string): Promise<Result[]> {
  const supabase = createClient();

  const { data: owners, error } = await supabase.rpc("search_owners", { q });
  if (error) throw error;

  const found = (owners ?? []).filter((o) => o.id);
  if (found.length === 0) return [];

  const { data: pets, error: petsError } = await supabase
    .from("pets")
    .select("owner_id, name, species, deceased_at")
    .in(
      "owner_id",
      found.map((o) => o.id!),
    )
    .order("name");
  if (petsError) throw petsError;

  return found.map((o) => ({
    id: o.id!,
    fullName: o.full_name ?? "",
    phone: o.phone ?? "",
    isReturning: o.is_returning ?? false,
    lastVisitAt: o.last_visit_at,
    pets: (pets ?? [])
      .filter((p) => p.owner_id === o.id)
      .map((p) => ({ name: p.name, species: p.species, deceased: p.deceased_at !== null })),
  }));
}
