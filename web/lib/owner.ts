import { z } from "zod";

/**
 * Turns a phone number typed by staff into the stored E.164 form, or null if it is not valid.
 * Without a country code, the number is taken as Lebanese:
 *   "03 123 456" → "+9613123456", "71123456" → "+96171123456",
 *   "00961 71 123 456" and "+961 71 123 456" → "+96171123456", "+33 6 12 34 56 78" → "+33612345678".
 */
export function toE164(input: string | null | undefined): string | null {
  const s = (input ?? "").trim();
  if (!s || !/^[\d\s()+\-.]+$/.test(s)) return null;

  let digits = s.replace(/\D/g, "");
  if (s.startsWith("+")) {
    // already international
  } else if (digits.startsWith("00")) {
    digits = digits.slice(2);
  } else if (digits.startsWith("961") && digits.length >= 10) {
    // typed with the country code but without "+"
  } else {
    digits = "961" + digits.replace(/^0/, "");
  }

  if (digits.startsWith("961")) {
    // Lebanese numbers have 7 digits (03, landlines) or 8 digits (70, 71, 76, 78, 79, 81…).
    if (!/^961[1-9]\d{6,7}$/.test(digits)) return null;
  } else if (!/^[1-9]\d{6,14}$/.test(digits)) {
    return null;
  }
  return "+" + digits;
}

const optionalText = (max: number) => z.string().trim().max(max, `Keep it under ${max} characters.`);

/**
 * New / edit customer form. Used by the form in the browser and checked again on the server.
 * Values stay as typed; phones are converted with toE164 when saving.
 */
export const ownerSchema = z.object({
  first_name: z.string().trim().min(1, "Enter the first name.").max(60, "Keep it under 60 characters."),
  last_name: z.string().trim().min(1, "Enter the last name.").max(60, "Keep it under 60 characters."),
  phone: z
    .string()
    .trim()
    .min(1, "Enter a phone number.")
    .refine((v) => toE164(v) !== null, "Not a valid phone number. Example: 71 123 456 or 03 123 456."),
  phone_alt: z
    .string()
    .trim()
    .refine((v) => v === "" || toE164(v) !== null, "Not a valid phone number."),
  email: z.union([z.literal(""), z.email("Not a valid email address.")]),
  address: optionalText(300),
  notes: optionalText(2000),
});

export type OwnerInput = z.infer<typeof ownerSchema>;

export const emptyOwner: OwnerInput = {
  first_name: "",
  last_name: "",
  phone: "",
  phone_alt: "",
  email: "",
  address: "",
  notes: "",
};

/**
 * Database row values for a validated form.
 * WhatsApp is not on the form: every customer gets reminders (database default).
 */
export function ownerRow(input: OwnerInput) {
  return {
    first_name: input.first_name,
    last_name: input.last_name,
    phone: toE164(input.phone)!,
    phone_alt: input.phone_alt ? toE164(input.phone_alt) : null,
    email: input.email || null,
    address: input.address || null,
    notes: input.notes || null,
  };
}

/** True for a database id; anything else in a /owners/[id] URL is a "not found". */
export function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

/**
 * Pre-fills the new customer form from what was typed in the search box:
 * a phone-looking query fills the phone, anything else fills first and last name.
 */
export function ownerFromSearch(q: string | undefined): OwnerInput {
  const text = (q ?? "").trim().slice(0, 120);
  if (!text) return emptyOwner;
  if (/^[\d\s()+\-.]+$/.test(text)) return { ...emptyOwner, phone: text };

  const [first, ...rest] = text.split(/\s+/);
  const cap = (w: string) => w.charAt(0).toUpperCase() + w.slice(1);
  return { ...emptyOwner, first_name: cap(first), last_name: rest.map(cap).join(" ") };
}
