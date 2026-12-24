// send-reminders: sends due WhatsApp reminders through the WhatsApp Cloud API.
// Called every 10 minutes by pg_cron (see migration 20261223165123_reminder_sender.sql).
//
// Secrets (Supabase dashboard > Edge Functions > Secrets):
//   WA_TOKEN          permanent System User access token            (required)
//   WA_PHONE_ID       Phone Number ID of the reminders number        (required)
//   WA_LIVE           "true" = send to every customer. Anything else = test mode:
//                     only send to the numbers in WA_TEST_NUMBERS.
//   WA_TEST_NUMBERS   comma separated, as stored on the customer: +96171123456,+96103123456
//   WA_LANG           template language code, default "en"
//   WA_API_VERSION    Graph API version, default "v23.0"
//   WA_TEMPLATE_CONFIRMATION / WA_TEMPLATE_APPT_24H / WA_TEMPLATE_VACCINE_DUE
//                     template names, if different from the defaults below
import { createClient } from "npm:@supabase/supabase-js@2";

const env = (name: string) => Deno.env.get(name)?.trim() ?? "";
const TZ = "Asia/Beirut";
const MAX_ATTEMPTS = 3;
const RETRY_MINUTES = 15;

type Reminder = {
  id: string;
  type: "confirmation" | "appt_24h" | "vaccine_due" | "post_visit";
  attempts: number;
  phone: string;
  first_name: string;
  pet_name: string | null;
  scheduled_at: string | null;
  vaccine_name: string | null;
  next_due_date: string | null;
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "POST only" }, 405);

  const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false },
  });

  // Only pg_cron knows this secret.
  const { data: secret } = await db.rpc("reminders_cron_secret");
  if (!secret || req.headers.get("x-cron-secret") !== secret) {
    return json({ error: "unauthorized" }, 401);
  }

  const token = env("WA_TOKEN");
  const phoneId = env("WA_PHONE_ID");
  if (!token || !phoneId) return json({ skipped: "WhatsApp is not set up yet (WA_TOKEN, WA_PHONE_ID)" });

  const live = env("WA_LIVE") === "true";
  const testNumbers = env("WA_TEST_NUMBERS").split(",").map((s) => s.trim()).filter(Boolean);
  if (!live && testNumbers.length === 0) {
    return json({ skipped: "Test mode and WA_TEST_NUMBERS is empty" });
  }

  const lang = env("WA_LANG") || "en";
  const apiVersion = env("WA_API_VERSION") || "v23.0";
  const templates: Record<string, string> = {
    confirmation: env("WA_TEMPLATE_CONFIRMATION") || "appointment_confirmation",
    appt_24h: env("WA_TEMPLATE_APPT_24H") || "appointment_reminder_24h",
    vaccine_due: env("WA_TEMPLATE_VACCINE_DUE") || "vaccine_due",
  };

  const { data: clinic } = await db.from("clinic_settings").select("name, phone").single();
  const clinicName = clinic?.name || "the clinic";
  const clinicPhone = clinic?.phone || clinicName;

  const { data: rows, error } = await db.rpc("claim_due_reminders", {
    p_limit: 50,
    p_only_phones: live ? null : testNumbers,
  });
  if (error) return json({ error: error.message }, 500);

  const locale = lang.startsWith("ar") ? "ar-LB" : "en-GB";
  const fmtDate = (iso: string, timeZone = TZ) =>
    new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long", timeZone })
      .format(new Date(iso));
  const fmtTime = (iso: string) =>
    new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit", timeZone: TZ })
      .format(new Date(iso));

  const result = { sent: 0, retry: 0, failed: 0 };

  for (const r of (rows ?? []) as Reminder[]) {
    const firstName = r.first_name || "there";
    const pet = r.pet_name || "your pet";
    let params: string[];
    if (r.type === "confirmation" || r.type === "appt_24h") {
      params = [firstName, pet, clinicName, fmtDate(r.scheduled_at!), fmtTime(r.scheduled_at!)];
    } else if (r.type === "vaccine_due") {
      // A date with no time: format it as UTC so it does not shift by a day.
      params = [firstName, pet, r.vaccine_name || "", fmtDate(r.next_due_date!, "UTC"), clinicPhone, clinicName];
    } else {
      await db.from("reminders")
        .update({ status: "cancelled", error: `No template for ${r.type} yet` })
        .eq("id", r.id);
      continue;
    }

    try {
      const res = await fetch(`https://graph.facebook.com/${apiVersion}/${phoneId}/messages`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to: r.phone.replace("+", ""),
          type: "template",
          template: {
            name: templates[r.type],
            language: { code: lang },
            components: [{
              type: "body",
              // WhatsApp rejects new lines and tabs inside a variable.
              parameters: params.map((text) => ({ type: "text", text: text.replace(/\s+/g, " ").trim() })),
            }],
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message ?? JSON.stringify(data));

      await db.from("reminders").update({
        status: "sent",
        sent_at: new Date().toISOString(),
        wa_message_id: data.messages?.[0]?.id ?? null,
        attempts: r.attempts + 1,
        error: null,
      }).eq("id", r.id);
      result.sent++;
    } catch (e) {
      const attempts = r.attempts + 1;
      const message = e instanceof Error ? e.message : String(e);
      if (attempts < MAX_ATTEMPTS) {
        await db.from("reminders").update({
          attempts,
          error: message,
          send_at: new Date(Date.now() + RETRY_MINUTES * 60_000).toISOString(),
        }).eq("id", r.id);
        result.retry++;
      } else {
        await db.from("reminders").update({ status: "failed", attempts, error: message }).eq("id", r.id);
        result.failed++;
      }
    }
  }

  return json({ mode: live ? "live" : "test", ...result });
});
