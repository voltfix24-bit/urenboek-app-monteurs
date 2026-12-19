import { createContext, useContext, useEffect, useMemo, useRef, useSyncExternalStore, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useDoelMedewerker, useMonteurStijl } from "@/hooks/useMonteurData";
import { LIVE_SLEUTELS, maakSync, type Sync, type SyncReden } from "@/lib/sync/sync";
import { heeftOpenInvoer, opBezigWijziging } from "@/lib/veiligMoment";
import { ruimPlanningVoorraad } from "@/lib/planningCache";

const SyncContext = createContext<Sync | null>(null);

const zichtbaar = () => typeof document === "undefined" || document.visibilityState !== "hidden";
const online = () => typeof navigator === "undefined" || navigator.onLine !== false;

/**
 * Eén synchronisatie voor de hele app: ververst de open schermen bij terugkomen, opnieuw verbinden,
 * een live signaal van de planning en elke minuut zolang de app zichtbaar is. Niet op de achtergrond.
 */
export function SyncProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const { user, loading } = useAuth();
  const monteur = useMonteurStijl();
  const doel = useDoelMedewerker();
  const sync = useMemo(() => maakSync({
    queryClient, nu: () => Date.now(), online, zichtbaar, bezig: () => heeftOpenInvoer(), opBezigWijziging,
    venster: window, document,
    zetInterval: (f, ms) => window.setInterval(f, ms), wisInterval: (id) => window.clearInterval(id),
    zetTimer: (f, ms) => window.setTimeout(f, ms), wisTimer: (id) => window.clearTimeout(id),
  }), [queryClient]);

  useEffect(() => { sync.start(); return () => sync.stop(); }, [sync]);

  // Accountwissel of uitloggen: geen gegevens of offline-planning van het vorige account laten staan.
  const vorige = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (loading) return;
    const nu = user?.id ?? null;
    if (vorige.current !== undefined && vorige.current !== nu) {
      queryClient.removeQueries({ predicate: (q) => LIVE_SLEUTELS.has(String(q.queryKey[0])) });
    }
    vorige.current = nu;
    ruimPlanningVoorraad(nu);
  }, [user?.id, loading, queryClient]);

  // Live signaal: de server meldt per medewerker en dag dát de gepubliceerde planning is gewijzigd (geen inhoud).
  const doelId = user && monteur ? doel.id : null;
  useEffect(() => {
    if (!doelId) return;
    let eerder = false;
    const filter = `medewerker_id=eq.${doelId}`;
    const kanaal = supabase
      .channel(`planning-revisies-${doelId}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "planning_revisies", filter }, () => sync.signaal())
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "planning_revisies", filter }, () => sync.signaal())
      .subscribe((status) => {
        if (status !== "SUBSCRIBED") return;
        // Na een verbroken verbinding worden gemiste signalen niet nagestuurd: dan zelf verversen.
        if (eerder) sync.signaal();
        eerder = true;
      });
    return () => { void supabase.removeChannel(kanaal); };
  }, [doelId, sync]);

  return <SyncContext.Provider value={sync}>{children}</SyncContext.Provider>;
}

/** Handmatig verversen; zonder provider (losse schermtest) ververst het rechtstreeks. */
export function useVerversen(): () => Promise<boolean> {
  const sync = useContext(SyncContext);
  const queryClient = useQueryClient();
  return useMemo(() => () => (sync
    ? sync.ververs("handmatig")
    : queryClient.invalidateQueries({ predicate: (q) => LIVE_SLEUTELS.has(String(q.queryKey[0])) }).then(() => true, () => false)), [sync, queryClient]);
}

/** Voor gegevens die niet in de gedeelde voorraad staan: haalt ze opnieuw op bij elke centrale verversing. */
export function useBijVerversen(fn: (reden: SyncReden) => void) {
  const sync = useContext(SyncContext);
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => (sync ? sync.opVerversen((r) => ref.current(r)) : undefined), [sync]);
}

function volgVenster(typen: string[]) {
  return (l: () => void) => { typen.forEach((t) => window.addEventListener(t, l)); return () => typen.forEach((t) => window.removeEventListener(t, l)); };
}
const volgOnline = volgVenster(["online", "offline"]);
export const useOnline = () => useSyncExternalStore(volgOnline, online, () => true);

const volgZichtbaar = (l: () => void) => { document.addEventListener("visibilitychange", l); return () => document.removeEventListener("visibilitychange", l); };
export const useZichtbaar = () => useSyncExternalStore(volgZichtbaar, zichtbaar, () => true);
