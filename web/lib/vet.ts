import { z } from "zod";

/** "YYYY-MM-DD" plus a number of days, as "YYYY-MM-DD". */
export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** "YYYY-MM-DD" plus months then days; 31 Jan + 1 month = 28/29 Feb (like Postgres). */
export function addMonthsDays(date: string, months: number, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  const lastDay = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  const base = new Date(Date.UTC(y, m - 1 + months, Math.min(d, lastDay)));
  return addDays(base.toISOString().slice(0, 10), days);
}

/** WhatsApp reminders go out 3 days before the due date at 10:00, so the first due date that still gets one is in 4 days. */
export const FIRST_REMINDER_DAYS = 4;

/** One "remind after" choice for a vaccine (from vaccine_schedules). */
export type ReminderOption = {
  id: string;
  months: number;
  days: number;
  /** The vaccine the reminder is for; null = the same one again. */
  nextItemId: string | null;
  nextName: string | null;
};

/** "15 days", "1 month", "1 year", "3 months". */
export function reminderPeriod(o: { months: number; days: number }): string {
  const parts: string[] = [];
  if (o.months && o.months % 12 === 0) parts.push(o.months === 12 ? "1 year" : `${o.months / 12} years`);
  else if (o.months) parts.push(o.months === 1 ? "1 month" : `${o.months} months`);
  if (o.days) parts.push(o.days === 1 ? "1 day" : `${o.days} days`);
  return parts.join(" ");
}

const text = (max: number) => z.string().trim().max(max, `Keep it under ${max} characters.`);
const isoDate = /^\d{4}-\d{2}-\d{2}$/;

/** A decimal typed by staff ("4,5" or "4.5"), checked against a range; "" means not measured. */
const decimal = (label: string, min: number, max: number) =>
  z
    .string()
    .trim()
    .transform((v) => v.replace(",", "."))
    .refine((v) => v === "" || (/^\d+(\.\d+)?$/.test(v) && Number(v) >= min && Number(v) <= max), {
      message: `${label} must be a number between ${min} and ${max}.`,
    });

// ---------------------------------------------------------------------------
// Consultation (exam + follow-up tabs), saved automatically while the vet types
// ---------------------------------------------------------------------------

export const consultationSchema = z.object({
  weight_kg: decimal("Weight", 0.05, 150),
  temperature_c: decimal("Temperature", 30, 45),
  diagnosis: text(4000),
  treatment_done: text(4000),
  notes: text(4000),
  follow_up_days: z
    .string()
    .trim()
    .refine((v) => v === "" || (/^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= 365), {
      message: "Follow-up must be between 1 and 365 days.",
    }),
  reception_message: text(500),
  owner_advice: text(2000),
});

export type ConsultationInput = z.input<typeof consultationSchema>;

export const emptyConsultation: ConsultationInput = {
  weight_kg: "",
  temperature_c: "",
  diagnosis: "",
  treatment_done: "",
  notes: "",
  follow_up_days: "",
  reception_message: "",
  owner_advice: "",
};

/** Database values for a validated consultation. */
export function consultationRow(input: z.output<typeof consultationSchema>) {
  return {
    weight_kg: input.weight_kg ? Number(input.weight_kg) : null,
    temperature_c: input.temperature_c ? Number(input.temperature_c) : null,
    diagnosis: input.diagnosis || null,
    treatment_done: input.treatment_done || null,
    notes: input.notes || null,
    follow_up_days: input.follow_up_days ? Number(input.follow_up_days) : null,
    reception_message: input.reception_message || null,
    owner_advice: input.owner_advice || null,
  };
}

/** Form values for a consultation loaded from the database. */
export function consultationToInput(
  row: {
    weight_kg: number | null;
    temperature_c: number | null;
    diagnosis: string | null;
    treatment_done: string | null;
    notes: string | null;
    follow_up_days: number | null;
    reception_message: string | null;
    owner_advice: string | null;
  } | null,
): ConsultationInput {
  if (!row) return emptyConsultation;
  return {
    weight_kg: row.weight_kg?.toString() ?? "",
    temperature_c: row.temperature_c?.toString() ?? "",
    diagnosis: row.diagnosis ?? "",
    treatment_done: row.treatment_done ?? "",
    notes: row.notes ?? "",
    follow_up_days: row.follow_up_days?.toString() ?? "",
    reception_message: row.reception_message ?? "",
    owner_advice: row.owner_advice ?? "",
  };
}

// ---------------------------------------------------------------------------
// Vaccines, prescriptions, billing
// ---------------------------------------------------------------------------

const uuid = z.string().regex(/^[0-9a-f-]{36}$/i, "Unknown item.");

/** A date that is not in the future (checked against `today`, Beirut). */
const dateUpTo = (label: string) =>
  z.string().regex(isoDate, `Enter the ${label}.`).refine((v) => v >= "1990-01-01", `The ${label} is too far in the past.`);

const optionalDate = z.string().refine((v) => v === "" || isoDate.test(v), "Not a valid date.");

/** A vaccine given today, during the visit. */
export const vaccinationSchema = z
  .object({
    catalogItemId: uuid,
    dateGiven: dateUpTo("date given"),
    nextDueDate: optionalDate,
    /** The "remind after" choice; required when the item has a schedule (checked on the server). */
    scheduleId: z.string().refine((v) => v === "" || uuid.safeParse(v).success, "Unknown reminder choice."),
    batchNo: text(60),
    addToBill: z.boolean(),
    /** How many units to bill (pills by weight); 1 when not given. */
    billQty: z.number().positive("The quantity must be more than 0.").max(1000, "The quantity is too large.").optional(),
  })
  .refine((v) => !v.nextDueDate || v.nextDueDate > v.dateGiven, {
    path: ["nextDueDate"],
    message: "The next due date must be after the date given.",
  });
export type VaccinationInput = z.input<typeof vaccinationSchema>;

/** A vaccine from the pet's old paper records (no visit). Either a price-list vaccine or a typed name. */
export const pastVaccinationSchema = z
  .object({
    catalogItemId: z.string(),
    vaccineName: text(100),
    dateGiven: dateUpTo("date given"),
    nextDueDate: optionalDate,
    batchNo: text(60),
  })
  .refine((v) => v.catalogItemId !== "" || v.vaccineName !== "", {
    path: ["vaccineName"],
    message: "Choose the vaccine or type its name.",
  })
  .refine((v) => v.catalogItemId === "" || uuid.safeParse(v.catalogItemId).success, {
    path: ["catalogItemId"],
    message: "Unknown vaccine.",
  })
  .refine((v) => !v.nextDueDate || v.nextDueDate > v.dateGiven, {
    path: ["nextDueDate"],
    message: "The next due date must be after the date given.",
  });
export type PastVaccinationInput = z.input<typeof pastVaccinationSchema>;

export const ROUTES = ["Oral", "Topical", "Injection", "Eye drops", "Ear drops", "Other"] as const;

export const prescriptionSchema = z.object({
  medication: z.string().trim().min(1, "Enter the medication.").max(120, "Keep it under 120 characters."),
  catalogItemId: z.string().refine((v) => v === "" || uuid.safeParse(v).success, "Unknown medication."),
  dose: text(60),
  frequency: text(60),
  duration: text(60),
  route: text(30),
  instructions: text(500),
  /** Quantity to bill; 0 = do not bill. Only used when the medication is on the price list. */
  billQty: z.number().min(0).max(1000),
});
export type PrescriptionInput = z.input<typeof prescriptionSchema>;

export const invoiceItemSchema = z.object({
  catalogItemId: uuid,
  /** Made by the browser, which shows the line before it is saved and then recognises the saved one. */
  lineId: uuid.optional(),
  qty: z.number().positive("Quantity must be more than 0.").max(1000, "Quantity is too large."),
});
export type InvoiceItemInput = z.input<typeof invoiceItemSchema>;

/** Price-list row as the vet's forms need it. */
export type CatalogOption = {
  id: string;
  name: string;
  type: "service" | "vaccine" | "medication" | "product";
  price: number;
  unit: string | null;
  validDays: number | null;
  /** "Remind after" choices; an item with some is shown in the Vaccines tab even if it is not a vaccine. */
  reminderOptions?: ReminderOption[];
  /** In the price list's "Deworming, ticks & fleas" tab: given in that section of the Vaccines tab. */
  parasiteControl?: boolean;
  /** From the old POS; a scan or a typed code finds the item. */
  barcode?: string | null;
  /** "dog" or "cat" when the item is for one animal only; null or missing: both. */
  species?: string | null;
  /** Set on the weight bands of one service priced by weight ("Neutering"); see lib/weight-pricing. */
  priceGroup?: string | null;
  minKg?: number | null;
  maxKg?: number | null;
  /** Dosed by weight: one unit per this many kg, rounded up (deworming dog pill: 10). */
  kgPerUnit?: number | null;
};

/** Whether an item may be offered for a pet of this species (items for both always are). */
export function fitsSpecies(item: { species?: string | null }, petSpecies: string | null | undefined): boolean {
  return !item.species || !petSpecies || item.species === petSpecies.toLowerCase();
}

/** Grooming services sold without a visit: by the service of their weight bands (Shower, Cut) or by name (nails). */
const COUNTER_SERVICES = ["shower", "cut", "nails"];

/**
 * Whether an item may be sold on a counter bill, without a visit: products, anything in the price list's
 * "Deworming, ticks & fleas" tab, and grooming (COUNTER_SERVICES).
 * Vaccines, other services and other medications need a visit.
 */
function soldAtCounter(item: Pick<CatalogOption, "name" | "type" | "parasiteControl" | "priceGroup">): boolean {
  if (item.type === "product" || item.parasiteControl) return true;
  return item.type === "service" && COUNTER_SERVICES.includes((item.priceGroup || item.name).trim().toLowerCase());
}

export const COUNTER_ITEMS_ONLY = "Only products, shower, cut, nails, and deworming, tick and flea items can be sold without a visit.";

/**
 * Why an item cannot go on a counter bill for this pet, or null when it can. Grooming must be for the pet's
 * animal ("Cut - cat" only for a cat); goods may be for the other one, as the owner of a dog may buy cat food.
 */
export function counterRefusal(
  item: Pick<CatalogOption, "name" | "type" | "parasiteControl" | "priceGroup" | "species">,
  petSpecies: string | null | undefined,
): string | null {
  if (!soldAtCounter(item)) return COUNTER_ITEMS_ONLY;
  if (item.type === "service" && !fitsSpecies(item, petSpecies)) return `This is only for ${item.species}s.`;
  return null;
}

export const ITEM_TYPE_LABEL: Record<CatalogOption["type"], string> = {
  service: "Services",
  vaccine: "Vaccines",
  medication: "Medications",
  product: "Products",
};
