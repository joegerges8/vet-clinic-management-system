// whatsapp-webhook: Meta calls this when a customer writes to the reminders number, and when
// a message we sent is delivered, read or fails. See migration 20261225195328_whatsapp_webhook.sql.
//
// Meta setup (developers.facebook.com > app > WhatsApp > Configuration > Webhook):
//   Callback URL  https://<project-ref>.supabase.co/functions/v1/whatsapp-webhook
//   Verify token  the value of WA_VERIFY_TOKEN
//   Subscribe to  messages
//
// Secrets (Supabase dashboard > Edge Functions > Secrets):
//   WA_VERIFY_TOKEN  any long random text, also typed in Meta (checked once, when Meta connects)
//   WA_APP_SECRET    the app's App secret (Meta app > App settings > Basic): proves each call is from Meta
//   WA_TOKEN, WA_PHONE_ID, WA_API_VERSION  shared with send-reminders, used for the automatic answer
import { createClient } from "npm:@supabase/supabase-js@2";

const env = (name: string) => Deno.env.get(name)?.trim() ?? "";

// The answer to anyone who writes to the reminders number.
const AUTO_REPLY =
  "This number only sends reminders. Please WhatsApp or call us on 76 722 500.\n" +
  "هذا الرقم مخصص للتذكيرات فقط. يرجى التواصل معنا على واتساب أو الاتصال على 76 722 500.";
// Every message a customer writes gets the answer (clinic choice, 2026-12-25), except
// reactions (an emoji on a message) and WhatsApp system notices, which are not replies.
const NO_ANSWER_KINDS = new Set(["reaction", "system", "unsupported"]);
// Only answer messages written in the last 10 minutes.
const MAX_ANSWER_AGE_MS = 10 * 60 * 1000;

// Statuses only move forward: a late "delivered" never replaces "read".
const STATUS_RANK: Record<string, number> = { sent: 1, delivered: 2, read: 3, failed: 4 };

async function validSignature(raw: string, header: string | null, secret: string) {
  if (!header?.startsWith("sha256=")) return false;
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(raw)));
  const expected = Array.from(mac, (b) => b.toString(16).padStart(2, "0")).join("");
  const given = header.slice("sha256=".length);
  if (given.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ given.charCodeAt(i);
  return diff === 0;
}

// deno-lint-ignore no-explicit-any
type Json = any;

Deno.serve(async (req) => {
  const url = new URL(req.url);

  // Meta checks the URL once when the webhook is saved.
  if (req.method === "GET") {
    // Setup check: says whether the secrets are set (their length only, never the values).
    if (url.searchParams.get("check") === "secrets") {
      return Response.json({
        WA_VERIFY_TOKEN_length: env("WA_VERIFY_TOKEN").length,
        WA_APP_SECRET_set: env("WA_APP_SECRET") !== "",
        WA_TOKEN_set: env("WA_TOKEN") !== "",
        WA_PHONE_ID_set: env("WA_PHONE_ID") !== "",
      });
    }
    const ok = url.searchParams.get("hub.mode") === "subscribe" &&
      env("WA_VERIFY_TOKEN") !== "" &&
      url.searchParams.get("hub.verify_token") === env("WA_VERIFY_TOKEN");
    return ok
      ? new Response(url.searchParams.get("hub.challenge") ?? "", { status: 200 })
      : new Response("Forbidden", { status: 403 });
  }
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });

  const raw = await req.text();
  const appSecret = env("WA_APP_SECRET");
  if (!appSecret || !(await validSignature(raw, req.headers.get("x-hub-signature-256"), appSecret))) {
    return new Response("Invalid signature", { status: 401 });
  }

  let payload: Json;
  try {
    payload = JSON.parse(raw);
  } catch {
    return new Response("Bad JSON", { status: 400 });
  }

  const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false },
  });
  const phoneId = env("WA_PHONE_ID");
  const token = env("WA_TOKEN");
  const apiVersion = env("WA_API_VERSION") || "v25.0";

  for (const entry of payload?.entry ?? []) {
    for (const change of entry?.changes ?? []) {
      if (change?.field !== "messages") continue;
      const value = change.value ?? {};
      // Only the reminders number (the business has other WhatsApp numbers).
      if (phoneId && value?.metadata?.phone_number_id !== phoneId) continue;

      // What happened to messages we sent.
      for (const s of value.statuses ?? []) {
        const status = String(s?.status ?? "");
        if (!STATUS_RANK[status] || !s?.id) continue;
        const { data: rem } = await db.from("reminders")
          .select("id, delivery_status").eq("wa_message_id", s.id).maybeSingle();
        if (!rem) continue; // e.g. our automatic answer
        if ((STATUS_RANK[rem.delivery_status ?? ""] ?? 0) >= STATUS_RANK[status]) continue;
        const update: Record<string, unknown> = {
          delivery_status: status,
          delivery_status_at: s.timestamp ? new Date(Number(s.timestamp) * 1000).toISOString() : new Date().toISOString(),
        };
        if (status === "failed") {
          const e = s.errors?.[0] ?? {};
          update.error = `Not delivered: ${e.title ?? e.message ?? "unknown"} (code ${e.code ?? "?"})` +
            (e.error_data?.details ? ` ${e.error_data.details}` : "");
        }
        await db.from("reminders").update(update).eq("id", rem.id);
      }

      // Messages customers wrote to us.
      const names: Record<string, string> = {};
      for (const c of value.contacts ?? []) if (c?.wa_id) names[c.wa_id] = c?.profile?.name ?? "";

      for (const m of value.messages ?? []) {
        if (!m?.id || !m?.from) continue;
        const from = `+${String(m.from).replace(/\D/g, "")}`;
        const kind = String(m.type ?? "unknown");
        const body = m.text?.body ?? m.button?.text ?? m.interactive?.button_reply?.title ??
          m.image?.caption ?? m.video?.caption ?? m.document?.caption ?? null;

        const { data: owner } = await db.from("owners").select("id").eq("phone", from).limit(1).maybeSingle();
        const { data: saved, error: insertError } = await db.from("whatsapp_messages_in").insert({
          wa_message_id: m.id,
          from_phone: from,
          owner_id: owner?.id ?? null,
          profile_name: names[m.from] || null,
          kind,
          body,
          received_at: m.timestamp ? new Date(Number(m.timestamp) * 1000).toISOString() : new Date().toISOString(),
        }).select("id").maybeSingle();
        if (insertError || !saved) continue; // already kept (Meta sends some events twice)

        if (!token || !phoneId || NO_ANSWER_KINDS.has(kind)) continue;
        // Meta re-sends messages it could not deliver to us, sometimes hours later: keep them,
        // but do not answer a message the customer wrote long ago.
        const sentAt = m.timestamp ? Number(m.timestamp) * 1000 : Date.now();
        if (Date.now() - sentAt > MAX_ANSWER_AGE_MS) continue;

        const res = await fetch(`https://graph.facebook.com/${apiVersion}/${phoneId}/messages`, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            messaging_product: "whatsapp",
            to: from.replace("+", ""),
            type: "text",
            text: { body: AUTO_REPLY },
          }),
        });
        if (res.ok) {
          await db.from("whatsapp_messages_in").update({ auto_replied_at: new Date().toISOString() }).eq("id", saved.id);
        } else {
          console.error("auto-reply failed", res.status, await res.text());
        }
      }
    }
  }

  // Always 200 for a valid call, or Meta keeps sending it again.
  return new Response("OK", { status: 200 });
});
