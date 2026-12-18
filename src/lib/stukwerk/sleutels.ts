import { supabase } from "@/integrations/supabase/client";

/** Sleutel medewerker|project voor planningsregels die stukwerk zijn (geen uren). */
export const stukwerkSleutel = (medewerkerId: string, projectId: string) => `${medewerkerId}|${projectId}`;

/**
 * Welke medewerker/project-combinaties zijn stukwerk? Gooit bij een fout, zodat
 * overzichten nooit stilzwijgend stukwerkdagen als uren tellen.
 */
export async function laadStukwerkSleutels(client: any = supabase): Promise<Set<string>> {
  const { data, error } = await client.rpc("get_stukwerk_sleutels_v1");
  if (error) throw error;
  return new Set(((data ?? []) as { medewerker_id: string; project_id: string }[]).map((r) => stukwerkSleutel(r.medewerker_id, r.project_id)));
}

/** Laat alleen planningsregels over die op uren werken. */
export function zonderStukwerk<T extends { medewerker_id: string; project_id: string | null }>(regels: T[], sleutels: Set<string>): T[] {
  if (!sleutels.size) return regels;
  return regels.filter((r) => !r.project_id || !sleutels.has(stukwerkSleutel(r.medewerker_id, r.project_id)));
}
