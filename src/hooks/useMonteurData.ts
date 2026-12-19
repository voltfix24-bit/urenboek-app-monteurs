import { useCallback, useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/hooks/useProfile";
import { useActiveMedewerker } from "@/hooks/useActiveMedewerker";
import type { MijnPlanningRegel, BoekingKort } from "@/lib/monteurView";
import { isMonteurStijl } from "@/lib/monteurStijl";
import { vandaagNL } from "@/lib/datumNL";
import { bewaarGezien, gezienSleutel, leesGezien, type Gezien } from "@/lib/planningGezien";

const DESKTOP_QUERY = "(min-width: 1024px)";

export function useIsDesktop(): boolean {
  const [desktop, setDesktop] = useState(() => typeof window !== "undefined" && window.matchMedia(DESKTOP_QUERY).matches);
  useEffect(() => {
    const mq = window.matchMedia(DESKTOP_QUERY);
    const h = () => setDesktop(mq.matches);
    mq.addEventListener("change", h);
    return () => mq.removeEventListener("change", h);
  }, []);
  return desktop;
}

/** Monteursstijl: iedereen behalve managers en uitvoerders, op elk schermformaat. */
export function useMonteurStijl(): boolean {
  const { isManager, isUitvoerder } = useAuth();
  return isMonteurStijl({ isManager, isUitvoerder });
}

/** De medewerker van wie planning en uren worden getoond: jijzelf, of het gekozen ploeglid van een onderaannemer. */
export function useDoelMedewerker(): { id: string | null; isAnder: boolean; zonderPloeg: boolean } {
  const { profileId } = useProfile();
  const { isOnderaannemer, team, activeProfileId } = useActiveMedewerker();
  if (!isOnderaannemer) return { id: profileId, isAnder: false, zonderPloeg: false };
  if (team.length <= 1) return { id: null, isAnder: false, zonderPloeg: true };
  const id = activeProfileId || profileId;
  return { id, isAnder: !!id && id !== profileId, zonderPloeg: false };
}

const PLOEG_KOLOMMEN = "id, datum, starttijd, eindtijd, project_id, activiteit, collega_ids, werklocatie, contactpersoon, contact_telefoon, updated_at";

/** Planning van een ploeglid, gelezen zoals de bestaande onderaannemersweergave (bestaande rechten, geen opdrachtgever). */
async function laadPloegPlanning(medewerkerId: string, van: string, tot: string): Promise<MijnPlanningRegel[]> {
  const { data, error } = await supabase.from("planning").select(PLOEG_KOLOMMEN)
    .eq("medewerker_id", medewerkerId).gte("datum", van).lte("datum", tot).order("datum").order("starttijd");
  if (error) throw error;
  const rijen = data ?? [];
  const ids = [...new Set(rijen.map((r) => r.project_id))];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const projecten = new Map<string, any>();
  if (ids.length) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: ps, error: pe } = await supabase.from("projects_monteur" as any).select("id, naam, nummer, straat, postcode, stad, adres").in("id", ids);
    if (pe) throw pe;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    ((ps ?? []) as any[]).forEach((p) => projecten.set(p.id, p));
  }
  return rijen.map((r) => {
    const p = projecten.get(r.project_id);
    return {
      id: r.id, datum: r.datum, starttijd: r.starttijd, eindtijd: r.eindtijd, project_id: r.project_id,
      project_naam: p?.naam ?? "Project", project_nummer: p?.nummer ?? "",
      straat: p?.straat ?? null, postcode: p?.postcode ?? null, stad: p?.stad ?? null, adres: p?.adres ?? null,
      werklocatie: r.werklocatie, contactpersoon: r.contactpersoon, contact_telefoon: r.contact_telefoon,
      activiteit: r.activiteit, collega_ids: r.collega_ids, updated_at: r.updated_at,
      opdrachtgever_id: null, opdrachtgever_naam: null, opdrachtgever_rang: null,
    };
  });
}

const CACHE_PREFIX = "tv_mijn_planning_";

export interface MijnPlanningResultaat { regels: MijnPlanningRegel[]; offline: boolean; bijgewerktOp: number | null }

/** Eigen gepubliceerde planning (tabel planning, nooit concepten) met lokale cache voor offline gebruik. */
export function useMijnPlanning(van: string, tot: string) {
  const { user } = useAuth();
  const doel = useDoelMedewerker();
  const ander = doel.isAnder ? doel.id : null;
  const key = `${CACHE_PREFIX}${user?.id}_${ander ?? "zelf"}_${van}_${tot}`;
  return useQuery<MijnPlanningResultaat>({
    queryKey: ["mijn-planning", user?.id, ander, van, tot],
    enabled: !!user && !doel.zonderPloeg,
    networkMode: "always",
    retry: (n) => navigator.onLine && n < 2,
    queryFn: async () => {
      try {
        if (!navigator.onLine) throw new Error("offline");
        let regels: MijnPlanningRegel[];
        if (ander) regels = await laadPloegPlanning(ander, van, tot);
        else {
          const { data, error } = await supabase.rpc("get_mijn_planning_v1", { _van: van, _tot: tot });
          if (error) throw error;
          regels = (data ?? []) as unknown as MijnPlanningRegel[];
        }
        const nu = Date.now();
        try { localStorage.setItem(key, JSON.stringify({ regels, t: nu })); } catch { /* opslag vol */ }
        return { regels, offline: false, bijgewerktOp: nu };
      } catch (e) {
        const raw = localStorage.getItem(key);
        if (raw && !navigator.onLine) {
          const c = JSON.parse(raw);
          return { regels: c.regels, offline: true, bijgewerktOp: c.t };
        }
        throw e;
      }
    },
  });
}

export interface MijnBoeking extends BoekingKort { id: string; project_id: string; type: string; beschrijving: string }

export function useMijnBoekingen(van: string, tot: string) {
  const { id: profileId } = useDoelMedewerker();
  return useQuery<MijnBoeking[]>({
    queryKey: ["mijn-boekingen", profileId, van, tot],
    enabled: !!profileId,
    queryFn: async () => {
      const { data, error } = await supabase.from("uren_boekingen")
        .select("id, datum, project_id, uren, status, type, beschrijving, afkeur_reden")
        .eq("medewerker_id", profileId!).gte("datum", van).lte("datum", tot);
      if (error) throw error;
      return (data ?? []).map((b) => ({ ...b, uren: Number(b.uren) }));
    },
  });
}

export function useMijnVerlof(van: string, tot: string) {
  const { id: profileId } = useDoelMedewerker();
  return useQuery({
    queryKey: ["mijn-verlof", profileId, van, tot],
    enabled: !!profileId,
    queryFn: async () => {
      const { data, error } = await supabase.from("beschikbaarheid").select("id, type, datum_van, datum_tot, status")
        .eq("medewerker_id", profileId!).eq("status", "goedgekeurd").lte("datum_van", tot).gte("datum_tot", van);
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useGelezenStatus() {
  const { profileId } = useProfile();
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["planning-gelezen", profileId],
    enabled: !!profileId,
    queryFn: async () => {
      const { data } = await supabase.from("planning_gelezen").select("gelezen_op, laatst_gepubliceerd_op").eq("medewerker_id", profileId!).maybeSingle();
      return data ?? { gelezen_op: null, laatst_gepubliceerd_op: null };
    },
  });
  /**
   * Zet de hele planning op gelezen bij de server (één tijdstip voor het hele account).
   * Alleen aanroepen na een bewuste keuze van de gebruiker, nooit bij het openen van een scherm.
   * `tot` is het publicatietijdstip dat de gebruiker heeft gezien: een latere publicatie blijft daardoor ongelezen.
   */
  const markeerAlles = async (tot: string): Promise<boolean> => {
    if (!profileId || !tot) return false;
    const { error } = await supabase.from("planning_gelezen").upsert({ medewerker_id: profileId, gelezen_op: tot }, { onConflict: "medewerker_id" });
    if (error) return false;
    await qc.invalidateQueries({ queryKey: ["planning-gelezen", profileId] });
    return true;
  };
  return { ...q, markeerAlles };
}

/**
 * Bekeken planningswijzigingen op dit toestel, per account, dag en wijzigingsversie.
 * Schrijft alleen lokaal; de gelezen-status bij de server blijft zoals die is.
 */
export function useGezienWijzigingen() {
  const { user } = useAuth();
  const { profileId } = useProfile();
  const sleutel = user?.id && profileId ? gezienSleutel(user.id, profileId) : null;
  const [stand, setStand] = useState<{ sleutel: string | null; gezien: Gezien }>(() => ({ sleutel, gezien: sleutel ? leesGezien(sleutel) : {} }));
  useEffect(() => {
    setStand((s) => (s.sleutel === sleutel ? s : { sleutel, gezien: sleutel ? leesGezien(sleutel) : {} }));
  }, [sleutel]);
  // Na een accountwissel nooit de markeringen van het vorige account gebruiken.
  const gezien = stand.sleutel === sleutel ? stand.gezien : {};
  const markeer = useCallback((dag: string, versie: string) => {
    if (!sleutel) return;
    const nu = bewaarGezien(sleutel, { ...leesGezien(sleutel), [dag]: versie }, vandaagNL());
    setStand({ sleutel, gezien: nu });
  }, [sleutel]);
  return { gezien, markeer };
}

export function useCollegaNamen(ids: string[]) {
  const sorted = [...new Set(ids)].sort();
  return useQuery({
    queryKey: ["collega-namen", sorted],
    enabled: sorted.length > 0,
    queryFn: async () => {
      const { data } = await supabase.from("profiles_public" as never).select("id, full_name").in("id", sorted);
      return new Map(((data ?? []) as { id: string; full_name: string }[]).map((p) => [p.id, p.full_name]));
    },
  });
}
