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
//   WA_API_VERSION    Graph API version, default "v25.0"
//   WA_TEMPLATE_VACCINE_DUE / WA_TEMPLATE_DEWORMING_DUE
//                     template names, if different from the defaults below
//
// Templates (WhatsApp Manager, category Utility, language English). The clinic's name and
// phone are written in the template text itself. Each body has the English sentence, then
// the same sentence in Arabic with its own variables (WhatsApp does not allow one twice):
//   vaccine_due     English {{1}} first name {{2}} pet {{3}} vaccine {{4}} due date
//                   Arabic  {{5}} first name {{6}} pet {{7}} vaccine {{8}} due date (in Arabic)
//   deworming_due   English {{1}} first name {{2}} pet {{3}} due date
//                   Arabic  {{4}} first name {{5}} pet {{6}} due date (in Arabic)
import { createClient } from "npm:@supabase/supabase-js@2";

const env = (name: string) => Deno.env.get(name)?.trim() ?? "";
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
  is_vaccine: boolean;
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
  const apiVersion = env("WA_API_VERSION") || "v25.0";
  const vaccineTemplate = env("WA_TEMPLATE_VACCINE_DUE") || "vaccine_due";
  const dewormingTemplate = env("WA_TEMPLATE_DEWORMING_DUE") || "deworming_due";

  const { data: rows, error } = await db.rpc("claim_due_reminders", {
    p_limit: 50,
    p_only_phones: live ? null : testNumbers,
  });
  if (error) return json({ error: error.message }, 500);

  // A date with no time: format it as UTC so it does not shift by a day.
  const fmtDate = (iso: string, locale: string) =>
    new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })
      .format(new Date(iso));

  const result = { sent: 0, retry: 0, failed: 0 };

  for (const r of (rows ?? []) as Reminder[]) {
    const firstName = r.first_name || "there";
    const pet = r.pet_name || "your pet";
    const firstNameAr = r.first_name || "عزيزنا";
    const petAr = r.pet_name || "حيوانك الأليف";
    let template: string;
    let params: string[];
    if (r.type === "vaccine_due" && r.next_due_date) {
      const due = fmtDate(r.next_due_date, "en-GB");                      // Saturday 9 January
      const dueAr = fmtDate(r.next_due_date, "ar-LB-u-nu-latn");          // السبت 9 كانون الثاني
      if (r.is_vaccine) {
        const vaccine = r.vaccine_name || "";
        template = vaccineTemplate;
        params = [firstName, pet, vaccine, due, firstNameAr, petAr, vaccine, dueAr];
      } else {
        template = dewormingTemplate;
        params = [firstName, pet, due, firstNameAr, petAr, dueAr];
      }
    } else {
      // Appointment messages are turned off (only vaccine and deworming reminders are sent).
      await db.from("reminders")
        .update({ status: "cancelled", error: `Not sent: ${r.type} messages are turned off` })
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
            name: template,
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
      if (!res.ok) {
        // Keep Meta's codes: they say why (e.g. 131030 number not allowed, 132001 template missing).
        const err = data?.error ?? {};
        throw new Error(`${err.message ?? "Error"} (code ${err.code ?? "?"}${err.error_subcode ? `/${err.error_subcode}` : ""}${err.type ? `, ${err.type}` : ""})${err.error_data?.details ? ` ${err.error_data.details}` : ""}`);
      }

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
