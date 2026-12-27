"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { createClient } from "@/lib/supabase/client";

/** The admin screen that lists the messages. */
export const MESSAGES_PATH = "/admin/messages";

/**
 * How many WhatsApp messages are new, kept up to date with Supabase Realtime.
 * `initial` comes from the server. While the messages screen is open, it is reloaded too.
 */
export function useUnreadMessages(initial: number): number {
  const [count, setCount] = useState(initial);
  const [shownInitial, setShownInitial] = useState(initial);
  // A newer number from the server replaces the one counted here.
  if (shownInitial !== initial) {
    setShownInitial(initial);
    setCount(initial);
  }

  const router = useRouter();
  const pathname = usePathname();
  const onChange = useRef(() => {});
  useEffect(() => {
    onChange.current = () => {
      if (pathname === MESSAGES_PATH) router.refresh();
    };
  }, [pathname, router]);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase.channel("admin-whatsapp-messages");
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const reload = () => {
      // Several changes often arrive together: count once.
      if (timer) clearTimeout(timer);
      timer = setTimeout(async () => {
        const { count: unread, error } = await supabase
          .from("whatsapp_messages_in")
          .select("id", { count: "exact", head: true })
          .is("seen_at", null)
          .neq("kind", "reaction");
        if (cancelled) return;
        if (!error) setCount(unread ?? 0);
        onChange.current();
      }, 300);
    };

    (async () => {
      // Realtime checks the database's role rules, so it needs the logged-in user's token.
      const { data } = await supabase.auth.getSession();
      if (cancelled) return;
      if (data.session) supabase.realtime.setAuth(data.session.access_token);
      channel
        .on("postgres_changes", { event: "*", schema: "public", table: "whatsapp_messages_in" }, reload)
        .subscribe();
    })();

    // Coming back to the tab (or the network) may have missed changes: reload.
    const onVisible = () => document.visibilityState === "visible" && reload();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", reload);

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", reload);
      supabase.removeChannel(channel);
    };
  }, []);

  return count;
}
