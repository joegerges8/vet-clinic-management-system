import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/supabase/database.types";
import { OPEN_STATUSES, type VisitStatus } from "@/lib/visit";

/** One card on the waiting board. */
export type BoardVisit = {
  id: string;
  status: VisitStatus;
  reason: string;
  arrivedAt: string;
  startedAt: string | null;
  readyAt: string | null;
  petId: string;
  ownerId: string;
  ownerName: string;
  phone: string;
  petName: string;
  species: string;
  allergies: string | null;
  birthDate: string | null;
  vetId: string | null;
  vetName: string | null;
};

/**
 * All visits still in progress (waiting, with the vet, ready to pay), oldest first.
 * Works with the server or the browser Supabase client; the database's role rules apply.
 */
export async function loadBoard(supabase: SupabaseClient<Database>): Promise<BoardVisit[]> {
  const { data, error } = await supabase
    .from("visits")
    .select(
      "id, status, reason, arrived_at, consultation_started_at, ready_at, pet_id, owner_id, vet_id, pet:pets(name, species, allergies, birth_date), owner:owners(first_name, last_name, phone), vet:profiles!visits_vet_id_fkey(full_name)",
    )
    .in("status", OPEN_STATUSES)
    .order("arrived_at");
  if (error) throw error;

  return (data ?? []).map((v) => ({
    id: v.id,
    status: v.status,
    reason: v.reason,
    arrivedAt: v.arrived_at,
    startedAt: v.consultation_started_at,
    readyAt: v.ready_at,
    petId: v.pet_id,
    ownerId: v.owner_id,
    ownerName: v.owner ? `${v.owner.first_name} ${v.owner.last_name}` : "",
    phone: v.owner?.phone ?? "",
    petName: v.pet?.name ?? "",
    species: v.pet?.species ?? "",
    allergies: v.pet?.allergies ?? null,
    birthDate: v.pet?.birth_date ?? null,
    vetId: v.vet_id,
    vetName: v.vet?.full_name || null,
  }));
}
