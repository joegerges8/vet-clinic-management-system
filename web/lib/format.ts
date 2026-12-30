/** Formatting shared by every screen. All times are shown in Beirut time. */

const CLINIC_TIME_ZONE = "Asia/Beirut";

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: CLINIC_TIME_ZONE,
  day: "numeric",
  month: "short",
  year: "numeric",
});

/** "21 Dec 2026", or "" when there is no date. */
export function formatDate(value: string | Date | null | undefined): string {
  if (!value) return "";
  return dateFormat.format(typeof value === "string" ? new Date(value) : value);
}

const timeFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: CLINIC_TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
});

/** "14:05" in Beirut time, or "" when there is no time. */
export function formatTime(value: string | Date | null | undefined): string {
  if (!value) return "";
  return timeFormat.format(typeof value === "string" ? new Date(value) : value);
}

const moneyFormat = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

/** "$12.50". The clinic works in USD only. */
export function formatMoney(value: number | null | undefined): string {
  return moneyFormat.format(value ?? 0);
}

/**
 * Shows a stored E.164 number in a readable way.
 * Lebanese numbers: "+96171123456" → "+961 71 123 456", "+9613123456" → "+961 3 123 456".
 * Other countries are returned as stored.
 */
export function formatPhone(phone: string | null | undefined): string {
  if (!phone) return "";
  const lebanon = /^\+961(\d{1,2})(\d{3})(\d{3})$/.exec(phone);
  if (lebanon) return `+961 ${lebanon[1]} ${lebanon[2]} ${lebanon[3]}`;
  return phone;
}

/**
 * The way it is dialled in Lebanon: "+96171123456" → "71123456", "+9613123456" → "03123456".
 * Other countries are returned as stored.
 */
export function formatLocalPhone(phone: string): string {
  const lebanon = /^\+961(\d{7,8})$/.exec(phone);
  return lebanon ? lebanon[1].padStart(8, "0") : phone;
}

/**
 * Prepares what was typed in the search box for search_owners.
 * Phones are stored as +961…, but staff type them the local way ("03 123 456"),
 * so a phone-looking query loses its leading 0 (local) or 00 (international)
 * and then matches the stored digits. Names and pet names pass through unchanged.
 */
export function normalizeSearch(query: string): string {
  const q = query.trim();
  if (!/^[\d\s()+\-.]+$/.test(q)) return q;

  const digits = q.replace(/\D/g, "");
  if (digits.startsWith("00")) return digits.slice(2);
  if (digits.startsWith("0")) return digits.slice(1);
  return digits;
}
