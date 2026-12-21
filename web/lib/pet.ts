import { z } from "zod";

/** Today's date in Beirut as "YYYY-MM-DD" (date inputs use this format). */
export function todayInBeirut(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Beirut" }).format(new Date());
}

const optionalText = (max: number) => z.string().trim().max(max, `Keep it under ${max} characters.`);

/** "" or a date that is not in the future and not before 1990. */
const pastDate = (label: string) =>
  z
    .string()
    .refine((v) => v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v), `Not a valid ${label}.`)
    .refine((v) => v === "" || v >= "1990-01-01", `The ${label} is too far in the past.`)
    .refine((v) => v === "" || v <= todayInBeirut(), `The ${label} cannot be in the future.`);

/**
 * Add / edit pet form. Used by the form in the browser and checked again on the server.
 * The clinic treats cats and dogs only (the database enforces it too).
 */
export const petSchema = z
  .object({
    name: z.string().trim().min(1, "Enter the pet's name.").max(60, "Keep it under 60 characters."),
    species: z.enum(["dog", "cat"], { error: "Choose dog or cat." }),
    sex: z.enum(["male", "female", "unknown"]),
    neutered: z.enum(["yes", "no", "unknown"]),
    birth_date: pastDate("birth date"),
    breed: optionalText(60),
    color: optionalText(60),
    microchip_no: z
      .string()
      .trim()
      .refine((v) => v === "" || /^[A-Za-z0-9]{9,15}$/.test(v), "A microchip number has 9 to 15 letters or digits."),
    allergies: optionalText(500),
    chronic_conditions: optionalText(500),
    notes: optionalText(2000),
    deceased_at: pastDate("date of death"),
  })
  .refine((p) => !p.deceased_at || !p.birth_date || p.deceased_at >= p.birth_date, {
    path: ["deceased_at"],
    message: "The date of death is before the birth date.",
  });

export type PetInput = z.infer<typeof petSchema>;

export const emptyPet: PetInput = {
  name: "",
  species: "dog",
  sex: "unknown",
  neutered: "unknown",
  birth_date: "",
  breed: "",
  color: "",
  microchip_no: "",
  allergies: "",
  chronic_conditions: "",
  notes: "",
  deceased_at: "",
};

/** Database row values for a validated form. */
export function petRow(input: PetInput) {
  return {
    name: input.name,
    species: input.species,
    sex: input.sex,
    neutered: input.neutered === "unknown" ? null : input.neutered === "yes",
    birth_date: input.birth_date || null,
    breed: input.breed || null,
    color: input.color || null,
    microchip_no: input.microchip_no ? input.microchip_no.toUpperCase() : null,
    allergies: input.allergies || null,
    chronic_conditions: input.chronic_conditions || null,
    notes: input.notes || null,
    deceased_at: input.deceased_at || null,
  };
}

/** Form values for a pet loaded from the database. */
export function petToInput(row: {
  name: string;
  species: string;
  sex: string;
  neutered: boolean | null;
  birth_date: string | null;
  breed: string | null;
  color: string | null;
  microchip_no: string | null;
  allergies: string | null;
  chronic_conditions: string | null;
  notes: string | null;
  deceased_at: string | null;
}): PetInput {
  return {
    name: row.name,
    species: row.species === "cat" ? "cat" : "dog",
    sex: row.sex === "male" || row.sex === "female" ? row.sex : "unknown",
    neutered: row.neutered === null ? "unknown" : row.neutered ? "yes" : "no",
    birth_date: row.birth_date ?? "",
    breed: row.breed ?? "",
    color: row.color ?? "",
    microchip_no: row.microchip_no ?? "",
    allergies: row.allergies ?? "",
    chronic_conditions: row.chronic_conditions ?? "",
    notes: row.notes ?? "",
    deceased_at: row.deceased_at ?? "",
  };
}

/** "3 years", "7 months", "2 weeks" from a birth date; "" when unknown. */
export function petAge(birthDate: string | null, today: string): string {
  if (!birthDate) return "";
  const [by, bm, bd] = birthDate.split("-").map(Number);
  const [ty, tm, td] = today.split("-").map(Number);
  let months = (ty - by) * 12 + (tm - bm) - (td < bd ? 1 : 0);
  if (months < 0) months = 0;
  if (months >= 24) return `${Math.floor(months / 12)} years`;
  if (months >= 1) return `${months} month${months === 1 ? "" : "s"}`;
  const days = Math.max(0, Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(by, bm - 1, bd)) / 86_400_000));
  const weeks = Math.floor(days / 7);
  return weeks >= 1 ? `${weeks} week${weeks === 1 ? "" : "s"}` : `${days} day${days === 1 ? "" : "s"}`;
}
