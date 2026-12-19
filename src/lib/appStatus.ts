// Meldt de appversie en een geslaagde planningssync van het eigen account aan de server.
// Alleen de versie en het tijdstip van de server; geen toestelgegevens.
import { supabase } from "@/integrations/supabase/client";

const TUSSENTIJD = 10 * 60 * 1000;
const laatst = new Map<string, number>();

export const appVersie = (): string => String(__APP_VERSION__).replace(/[^0-9A-Za-z._-]/g, "").slice(0, 40);

/** Na een geslaagde eigen planningssync; hooguit eens per tien minuten per account. Mislukt het, dan volgt een nieuwe poging bij de volgende sync. */
export function meldAppStatus(userId: string, nu = Date.now()): void {
  const versie = appVersie();
  if (!userId || !versie) return;
  if (nu - (laatst.get(userId) ?? 0) < TUSSENTIJD) return;
  laatst.set(userId, nu);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  void (supabase.rpc as any)("meld_app_status_v1", { _versie: versie, _planning_gesynct: true })
    .then(({ error }: { error: unknown }) => { if (error) laatst.delete(userId); }, () => { laatst.delete(userId); });
}

/** Alleen voor tests. */
export const wisAppStatusGeheugen = () => laatst.clear();
