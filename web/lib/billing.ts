import { z } from "zod";

import type { Database } from "@/lib/supabase/database.types";

export type PaymentMethod = Database["public"]["Enums"]["payment_method"];
export type ItemType = Database["public"]["Enums"]["item_type"];

export const PAYMENT_METHODS: PaymentMethod[] = ["cash", "card", "transfer", "other"];

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  cash: "Cash",
  card: "Card",
  transfer: "Whish",
  other: "Other",
};

/** Money as staff type it ("12.5", "12,50"): at most 2 decimals. */
const money = (label: string) =>
  z
    .string()
    .trim()
    .transform((v) => v.replace(",", "."))
    .refine((v) => /^\d+(\.\d{1,2})?$/.test(v), `${label} must be an amount like 12 or 12.50.`)
    .transform(Number);

/** Rounds to cents, so sums of prices do not drift (0.1 + 0.2). */
export function cents(value: number): number {
  return Math.round(value * 100) / 100;
}

// ---------------------------------------------------------------------------
// Checkout
// ---------------------------------------------------------------------------

export const paymentSchema = z.object({
  amount: money("The amount").refine((v) => v > 0, "The amount must be more than 0.").refine((v) => v <= 100_000, "The amount is too large."),
  method: z.enum(["cash", "card", "transfer", "other"], { error: "Choose how the customer paid." }),
  reference: z.string().trim().max(100, "Keep the reference under 100 characters."),
});
export type PaymentInput = z.input<typeof paymentSchema>;

/** A bill line typed by reception, for something that is not on the price list. */
export const customLineSchema = z.object({
  description: z.string().trim().min(1, "Enter what the item is.").max(100, "Keep the name under 100 characters."),
  price: money("The price").refine((v) => v > 0, "The price must be more than 0.").refine((v) => v <= 100_000, "The price is too large."),
  qty: z.number().positive("Quantity must be more than 0.").max(1000, "Quantity is too large."),
  /** Made by the browser, which shows the line before it is saved and then recognises the saved one. */
  lineId: z.uuid().optional(),
});
export type CustomLineInput = z.input<typeof customLineSchema>;

/** Changing a bill line: quantity and discount (an amount in USD off the line). */
export const lineEditSchema = z.object({
  qty: z.number().positive("Quantity must be more than 0.").max(1000, "Quantity is too large."),
  discount: z.number().min(0, "The discount cannot be negative.").max(100_000, "The discount is too large."),
});
export type LineEditInput = z.input<typeof lineEditSchema>;

// ---------------------------------------------------------------------------
// Price list (admin)
// ---------------------------------------------------------------------------

/** An optional weight in kg as typed: "" or a number like 10 or 12.5 (comma allowed). */
const kg = (label: string) =>
  z
    .string()
    .trim()
    .transform((v) => v.replace(",", "."))
    .refine((v) => v === "" || (/^\d+(\.\d{1,2})?$/.test(v) && Number(v) <= 150), `${label} must be a weight in kg, like 10 or 12.5.`);

export const catalogItemSchema = z
  .object({
    name: z.string().trim().min(1, "Enter the name.").max(100, "Keep the name under 100 characters."),
    /** Scanned or typed; "" for none. Each barcode belongs to one item (the database enforces it). */
    barcode: z.string().trim().max(50, "Keep the barcode under 50 characters.").regex(/^\S*$/, "A barcode has no spaces."),
    type: z.enum(["service", "vaccine", "medication", "product"], { error: "Choose the type." }),
    price: money("The price").refine((v) => v <= 100_000, "The price is too large."),
    /** What the clinic pays for one unit (for profit). Empty: no cost entered. */
    cost: z
      .string()
      .trim()
      .transform((v) => v.replace(",", "."))
      .refine((v) => v === "" || /^\d+(\.\d{1,2})?$/.test(v), "The cost must be an amount like 12 or 12.50.")
      .refine((v) => v === "" || Number(v) <= 100_000, "The cost is too large."),
    unit: z.string().trim().max(30, "Keep the unit under 30 characters."),
    /** Which animal the item is for; "" means both. */
    species: z.enum(["", "dog", "cat"]),
    /** Shown in the price list as the type "Deworming, ticks & fleas", instead of `type`. */
    parasiteControl: z.boolean(),
    validDays: z
      .string()
      .trim()
      .refine((v) => v === "" || (/^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= 3650), "Valid days must be between 1 and 3650."),
    /** Priced by weight: the service this item is a weight band of ("Neutering"); "" for a normal item. */
    priceGroup: z.string().trim().max(60, "Keep the service name under 60 characters."),
    /** The band is for weights over minKg and up to maxKg; either may be empty. */
    minKg: kg("The weight from"),
    maxKg: kg("The weight up to"),
    /** Dosed by weight: one unit per this many kg (rounded up); "" for one unit at any weight. */
    kgPerUnit: kg("The kg per unit").refine((v) => v === "" || Number(v) > 0, "The kg per unit must be more than 0."),
  })
  .refine((v) => v.priceGroup !== "" || (v.minKg === "" && v.maxKg === ""), {
    path: ["priceGroup"],
    message: "Enter the service the weight band belongs to (e.g. Neutering).",
  })
  .refine((v) => v.minKg === "" || v.maxKg === "" || Number(v.minKg) < Number(v.maxKg), {
    path: ["maxKg"],
    message: "The weight up to must be more than the weight from.",
  })
  .refine((v) => v.type === "vaccine" || v.validDays === "", {
    path: ["validDays"],
    message: "Only vaccines have valid days.",
  });
export type CatalogItemInput = z.input<typeof catalogItemSchema>;

/** Database values for a validated price-list item. */
export function catalogRow(input: z.output<typeof catalogItemSchema>) {
  return {
    name: input.name,
    barcode: input.barcode || null,
    type: input.type,
    price: input.price,
    unit: input.unit || null,
    species: input.species || null,
    parasite_control: input.parasiteControl,
    vaccine_valid_days: input.type === "vaccine" && input.validDays ? Number(input.validDays) : null,
    price_group: input.priceGroup || null,
    min_kg: input.priceGroup && input.minKg ? Number(input.minKg) : null,
    max_kg: input.priceGroup && input.maxKg ? Number(input.maxKg) : null,
    kg_per_unit: input.kgPerUnit ? Number(input.kgPerUnit) : null,
  };
}

// ---------------------------------------------------------------------------
// Clinic details on printouts (admin)
// ---------------------------------------------------------------------------

export const clinicSettingsSchema = z.object({
  name: z.string().trim().min(1, "Enter the clinic's name.").max(80, "Keep it under 80 characters."),
  address: z.string().trim().max(200, "Keep it under 200 characters."),
  phone: z.string().trim().max(60, "Keep it under 60 characters."),
  receipt_footer: z.string().trim().max(200, "Keep it under 200 characters."),
});
export type ClinicSettingsInput = z.input<typeof clinicSettingsSchema>;

// ---------------------------------------------------------------------------
// Printing
// ---------------------------------------------------------------------------

export type PrintDoc = "receipt" | "summary";
export type PaperSize = "80mm" | "a4";

/**
 * Address of a printout. Without a size, the page uses the paper size last chosen on this computer.
 * `autoPrint` opens the browser's print dialog as soon as the page is ready.
 */
export function printHref(visitId: string, doc: PrintDoc, opts: { size?: PaperSize; autoPrint?: boolean } = {}): string {
  const q = new URLSearchParams({ doc });
  if (opts.size) q.set("size", opts.size);
  if (opts.autoPrint) q.set("print", "1");
  return `/print/visits/${visitId}?${q}`;
}
