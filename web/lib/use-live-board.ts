"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { loadBoard, type BoardVisit } from "@/lib/board";
import { createClient } from "@/lib/supabase/client";

export type LiveState = "connecting" | "live" | "offline";

/** How often "waiting 12 min" labels are refreshed. */
const TICK_MS = 30_000;

/**
 * The open visits, kept up to date with Supabase Realtime.
 * `initial` comes from the server so the list shows at once; after that, every change to a
 * visit (opened, started by the vet, finished, cancelled) reloads it within a second.
 * `now` is the browser clock (null until mounted), refreshed every 30 seconds.
 */
export function useLiveBoard(initial: BoardVisit[], channelName: string) {
  const [visits, setVisits] = useState(initial);
  const [live, setLive] = useState<LiveState>("connecting");
  const [now, setNow] = useState<number | null>(null);
  const reloadTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const reload = useCallback(() => {
    // Several changes often arrive together (e.g. a visit and its timestamps): reload once.
    if (reloadTimer.current) clearTimeout(reloadTimer.current);
    reloadTimer.current = setTimeout(async () => {
      try {
        setVisits(await loadBoard(createClient()));
      } catch {
        setLive("offline");
      }
    }, 300);
  }, []);

  useEffect(() => {
    const supabase = createClient();
    let cancelled = false;
    const channel = supabase.channel(channelName);

    (async () => {
      // Realtime checks the database's role rules, so it needs the logged-in user's token.
      const { data } = await supabase.auth.getSession();
      if (cancelled) return;
      if (data.session) supabase.realtime.setAuth(data.session.access_token);
      channel
        .on("postgres_changes", { event: "*", schema: "public", table: "visits" }, reload)
        .subscribe((status) => {
          if (status === "SUBSCRIBED") {
            setLive("live");
            reload(); // catch anything that changed between the server render and now
          } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
            setLive("offline");
          }
        });
    })();

    // Coming back to the tab (or the network) may have missed changes: reload.
    const onVisible = () => document.visibilityState === "visible" && reload();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", reload);

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", reload);
      if (reloadTimer.current) clearTimeout(reloadTimer.current);
      supabase.removeChannel(channel);
    };
  }, [reload, channelName]);

  // Clock for "waiting 12 min"; read only in the browser, after the first render.
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const id = setInterval(tick, TICK_MS);
    return () => clearInterval(id);
  }, []);

  return { visits, live, now };
}

/** "4 min", "1 h 05". */
export function minutesSince(iso: string, now: number): string {
  const min = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60_000));
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")}`;
}
