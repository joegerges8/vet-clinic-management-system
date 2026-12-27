import { MessageCircle, Phone } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { formatDate, formatPhone, formatTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

import { PageHeader } from "../ui";
import { MarkReadButton } from "./mark-read-button";

export const metadata: Metadata = { title: "WhatsApp messages" };

/** Newest messages read from the database; older ones stay saved but are not listed. */
const LIMIT = 500;
/** Messages shown per person before "older messages". */
const SHOWN = 5;

/** What to show for a message without text. The webhook saves the kind, not the file. */
const KIND_LABEL: Record<string, string> = {
  image: "Photo",
  video: "Video",
  audio: "Voice message",
  document: "Document",
  sticker: "Sticker",
  location: "Location",
  contacts: "Contact card",
  reaction: "Reacted to a message with an emoji",
};

const linkButton =
  "inline-flex h-7 items-center gap-1 rounded-md border border-border bg-card px-2.5 text-[0.8rem] font-medium hover:bg-muted";

type Message = {
  id: string;
  from_phone: string;
  owner_id: string | null;
  profile_name: string | null;
  kind: string;
  body: string | null;
  received_at: string;
  auto_replied_at: string | null;
  seen_at: string | null;
  owners: { first_name: string; last_name: string } | null;
};

const isNew = (m: Message) => !m.seen_at && m.kind !== "reaction";

function MessageRow({ message: m }: { message: Message }) {
  const label = KIND_LABEL[m.kind];
  return (
    <li className="flex items-start gap-3 px-5 py-2.5">
      <span className={`mt-1.5 size-2 shrink-0 rounded-full ${isNew(m) ? "bg-primary" : "bg-transparent"}`} aria-hidden />
      <div className="min-w-0 flex-1">
        {isNew(m) && <span className="sr-only">New: </span>}
        {label && <p className="text-xs text-muted-foreground italic">{label}</p>}
        {m.body && (
          <p dir="auto" className={`text-sm break-words whitespace-pre-wrap ${isNew(m) ? "font-medium" : ""}`}>
            {m.body}
          </p>
        )}
        {!label && !m.body && <p className="text-xs text-muted-foreground italic">Message without text ({m.kind})</p>}
      </div>
      <div className="shrink-0 text-right text-[0.6875rem] text-muted-foreground">
        <p>
          {formatDate(m.received_at)}, {formatTime(m.received_at)}
        </p>
        {m.auto_replied_at && <p>Automatic reply sent</p>}
      </div>
    </li>
  );
}

/** Admin: who wrote to the WhatsApp reminders number, newest first, grouped by person. */
export default async function MessagesPage() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("whatsapp_messages_in")
    .select(
      "id, from_phone, owner_id, profile_name, kind, body, received_at, auto_replied_at, seen_at, owners(first_name, last_name)",
    )
    .order("received_at", { ascending: false })
    .limit(LIMIT);

  const messages: Message[] = data ?? [];
  // Newest first, so people come out in the order of their latest message.
  const people = new Map<string, Message[]>();
  for (const m of messages) people.set(m.from_phone, [...(people.get(m.from_phone) ?? []), m]);
  const unread = messages.filter(isNew).length;

  return (
    <div className="flex max-w-4xl flex-col gap-4">
      <PageHeader
        title="WhatsApp messages"
        subtitle="What people wrote to the reminders number. New messages appear here by themselves."
      >
        {unread > 0 && <MarkReadButton phone={null} upTo={messages[0].received_at} label="Mark all as read" />}
      </PageHeader>

      {error ? (
        <p className="text-sm text-destructive">The messages could not be loaded: {error.message}</p>
      ) : people.size === 0 ? (
        <p className="rounded-xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">
          Nobody has written to the reminders number yet.
        </p>
      ) : (
        [...people].map(([phone, list]) => {
          const linked = list.find((m) => m.owners);
          const owner = linked?.owners;
          const whatsappName = list.find((m) => m.profile_name)?.profile_name;
          const name = owner ? `${owner.first_name} ${owner.last_name}`.trim() : whatsappName || "Unknown number";
          const newCount = list.filter(isNew).length;
          const older = list.slice(SHOWN);
          return (
            <section key={phone} className="overflow-hidden rounded-xl border border-border bg-card">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border px-5 py-3">
                <div className="min-w-0">
                  <h2 className="flex flex-wrap items-center gap-2 text-sm font-medium">
                    {linked?.owner_id ? (
                      <Link href={`/customers/${linked.owner_id}`} className="hover:underline">
                        {name}
                      </Link>
                    ) : (
                      <bdi>{name}</bdi>
                    )}
                    {!owner && (
                      <span className="rounded-full bg-muted px-2 py-0.5 text-[0.625rem] font-semibold text-muted-foreground">
                        Not a customer
                      </span>
                    )}
                    {newCount > 0 && (
                      <span className="rounded-full bg-primary px-2 py-0.5 text-[0.625rem] font-semibold text-white">
                        {newCount} new
                      </span>
                    )}
                  </h2>
                  <p className="text-xs text-muted-foreground">{formatPhone(phone)}</p>
                </div>
                <div className="ml-auto flex flex-wrap items-center gap-2">
                  {newCount > 0 && <MarkReadButton phone={phone} upTo={list[0].received_at} label="Mark as read" />}
                  <a href={`tel:${phone}`} className={linkButton}>
                    <Phone size={13} /> Call
                  </a>
                  <a href={`https://wa.me/${phone.replace(/\D/g, "")}`} target="_blank" rel="noreferrer" className={linkButton}>
                    <MessageCircle size={13} /> Open in WhatsApp
                  </a>
                </div>
              </div>
              <ul className="divide-y divide-border">
                {list.slice(0, SHOWN).map((m) => (
                  <MessageRow key={m.id} message={m} />
                ))}
              </ul>
              {older.length > 0 && (
                <details className="border-t border-border">
                  <summary className="cursor-pointer px-5 py-2.5 text-xs text-primary hover:underline">
                    {older.length} older {older.length === 1 ? "message" : "messages"}
                  </summary>
                  <ul className="divide-y divide-border border-t border-border">
                    {older.map((m) => (
                      <MessageRow key={m.id} message={m} />
                    ))}
                  </ul>
                </details>
              )}
            </section>
          );
        })
      )}
      {messages.length === LIMIT && (
        <p className="text-xs text-muted-foreground">Showing the latest {LIMIT} messages.</p>
      )}
    </div>
  );
}
