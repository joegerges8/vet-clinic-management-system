/**
 * Services priced by the animal's weight (neutering, spaying, scaling, shower, cut...).
 * Each weight band is its own price-list item with a price group, a species and a weight range:
 * it fits when weight > minKg (when set) and weight <= maxKg (when set). A band with no range
 * fits every weight (e.g. "Neutering - cat").
 */

export type WeightBand = {
  id: string;
  name: string;
  price: number;
  priceGroup?: string | null;
  species?: string | null;
  minKg?: number | null;
  maxKg?: number | null;
};

/** The patient as weight pricing needs it. */
export type PricingPatient = {
  species: string;
  /** Latest weight: today's exam, or the last visit that recorded one. */
  weightKg: number | null;
  /** When that weight was taken ("YYYY-MM-DD"); null when there is none. */
  weighedOn: string | null;
};

export type WeightPrice =
  | { group: string; item: WeightBand }
  /** The service has bands for this species, but they need a weight and none is recorded. */
  | { group: string; item: null; reason: "no-weight" }
  /** There is a weight, but no band covers it (e.g. a 45 kg dog when the last band ends at 40 kg). */
  | { group: string; item: null; reason: "no-band" };

function fits(band: WeightBand, kg: number): boolean {
  return (band.minKg == null || kg > band.minKg) && (band.maxKg == null || kg <= band.maxKg);
}

/** Whether a band has a weight range (as opposed to one price for every weight). */
export function hasRange(band: WeightBand): boolean {
  return band.minKg != null || band.maxKg != null;
}

/**
 * For each price group with bands for the patient's species, the band to bill, or why there is none.
 * Groups come in name order.
 */
export function weightPrices(items: WeightBand[], patient: PricingPatient): WeightPrice[] {
  const groups = new Map<string, WeightBand[]>();
  for (const i of items) {
    if (!i.priceGroup) continue;
    if (i.species && i.species !== patient.species) continue;
    const list = groups.get(i.priceGroup) ?? [];
    list.push(i);
    groups.set(i.priceGroup, list);
  }

  const result: WeightPrice[] = [];
  for (const [group, bands] of [...groups].sort(([a], [b]) => a.localeCompare(b))) {
    // One price for every weight (cats): no weight needed.
    const flat = bands.find((b) => !hasRange(b));
    if (flat) {
      result.push({ group, item: flat });
      continue;
    }
    if (patient.weightKg == null) {
      result.push({ group, item: null, reason: "no-weight" });
      continue;
    }
    const kg = patient.weightKg;
    // Bands should not overlap; if two do, the cheaper one is billed (the admin can fix the list).
    const match = bands.filter((b) => fits(b, kg)).sort((a, b) => a.price - b.price)[0];
    result.push(match ? { group, item: match } : { group, item: null, reason: "no-band" });
  }
  return result;
}

/** "12.4 kg" without trailing zeros. */
export function formatKg(kg: number): string {
  return `${Number(kg.toFixed(2))} kg`;
}

/** The weight range of a band for lists and the admin: "up to 10 kg", "10-20 kg", "over 30 kg", "any weight". */
export function bandRange(band: Pick<WeightBand, "minKg" | "maxKg">): string {
  const { minKg, maxKg } = band;
  if (minKg == null && maxKg == null) return "any weight";
  if (minKg == null) return `up to ${formatKg(maxKg!)}`;
  if (maxKg == null) return `over ${formatKg(minKg)}`;
  return `${Number(minKg.toFixed(2))}-${formatKg(maxKg)}`;
}

/**
 * Units of an item dosed by weight: one per kgPerUnit kg, rounded up to whole units, at least one
 * (1 pill per 10 kg: 9 kg = 1, 10 kg = 1, 14 kg = 2, 21 kg = 3).
 */
export function unitsForWeight(kgPerUnit: number, kg: number): number {
  // The small margin keeps 20 kg at 2 pills when the division lands a hair above 2.
  return Math.max(1, Math.ceil(kg / kgPerUnit - 1e-9));
}
