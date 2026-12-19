import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/hooks/useProfile";
import { useActiveMedewerker } from "@/hooks/useActiveMedewerker";
import type { MijnPlanningRegel, BoekingKort } from "@/lib/monteurView";
import { isMonteurStijl } from "@/lib/monteurStijl";
import { vandaagNL } from "@/lib/datumNL";
import type { GezienRevisies, Revisies } from "@/lib/planningRevisies";
import { bewaarPlanning, cacheSleutel, leesPlanning } from "@/lib/planningCache";
import { meldAppStatus } from "@/lib/appStatus";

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

export interface MijnPlanningResultaat {
  regels: MijnPlanningRegel[];
  /** Per dag de laatste wijziging van de gepubliceerde planning (alleen dát en wanneer). */
  revisies: Revisies;
  /** Per dag de revisie die je zelf hebt geopend; leeg bij de planning van een ploeglid. */
  gezien: GezienRevisies;
  /** Geen verbinding: dit is de laatst opgehaalde planning van dit toestel. */
  offline: boolean;
  /** Ophalen is mislukt terwijl er wel verbinding is: dit is de laatst opgehaalde planning. */
  fout: boolean;
  /** Tijdstip van de laatste geslaagde keer ophalen; nooit het moment van tonen uit de voorraad. */
  bijgewerktOp: number | null;
}

/** Revisies eerst, daarna pas de planning: zo is de getoonde planning nooit ouder dan een revisie die als bekeken wordt gemeld. */
async function laadRevisies(medewerkerId: string, van: string, tot: string, metGezien: boolean): Promise<{ revisies: Revisies; gezien: GezienRevisies }> {
  const [rev, gez] = await Promise.all([
    supabase.from("planning_revisies").select("datum, revisie, soort, gewijzigd_op").eq("medewerker_id", medewerkerId).gte("datum", van).lte("datum", tot),
    metGezien ? supabase.from("planning_gezien").select("datum, revisie").eq("medewerker_id", medewerkerId).gte("datum", van).lte("datum", tot) : Promise.resolve({ data: [], error: null }),
  ]);
  if (rev.error) throw rev.error;
  if (gez.error) throw gez.error;
  const revisies: Revisies = {};
  (rev.data ?? []).forEach((r) => { revisies[r.datum] = { revisie: Number(r.revisie), soort: r.soort === "vervallen" ? "vervallen" : "gewijzigd", gewijzigd_op: r.gewijzigd_op }; });
  const gezien: GezienRevisies = {};
  ((gez.data ?? []) as { datum: string; revisie: number }[]).forEach((g) => { gezien[g.datum] = Number(g.revisie); });
  return { revisies, gezien };
}

/**
 * Eigen gepubliceerde planning (tabel planning, nooit concepten), altijd eerst van de server.
 * Lukt dat niet, dan de eigen offline-voorraad van dit account, duidelijk gemarkeerd als offline of mislukt.
 */
export function useMijnPlanning(van: string, tot: string) {
  const { user } = useAuth();
  const { profileId } = useProfile();
  const doel = useDoelMedewerker();
  const ander = doel.isAnder ? doel.id : null;
  const medewerker = ander ?? profileId ?? null;
  return useQuery<MijnPlanningResultaat>({
    queryKey: ["mijn-planning", user?.id, ander, van, tot, medewerker],
    enabled: !!user && !doel.zonderPloeg,
    networkMode: "always",
    retry: (n) => navigator.onLine && n < 2,
    queryFn: async () => {
      const sleutel = cacheSleutel(user!.id, ander);
      try {
        if (!navigator.onLine) throw new Error("offline");
        const { revisies, gezien } = medewerker ? await laadRevisies(medewerker, van, tot, !ander) : { revisies: {}, gezien: {} };
        let regels: MijnPlanningRegel[];
        if (ander) regels = await laadPloegPlanning(ander, van, tot);
        else {
          const { data, error } = await supabase.rpc("get_mijn_planning_v1", { _van: van, _tot: tot });
          if (error) throw error;
          regels = (data ?? []) as unknown as MijnPlanningRegel[];
        }
        const nu = Date.now();
        bewaarPlanning(sleutel, van, tot, regels, revisies, gezien, nu, vandaagNL());
        // Alleen een geslaagde sync van de eigen planning telt voor het overzicht van kantoor.
        if (!ander) meldAppStatus(user!.id, nu);
        return { regels, revisies, gezien, offline: false, fout: false, bijgewerktOp: nu };
      } catch (e) {
        const voorraad = leesPlanning(sleutel, van, tot);
        if (voorraad) return { ...voorraad, offline: !navigator.onLine, fout: navigator.onLine };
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

export type GezienUitkomst = "ok" | "nieuwer" | "fout";

/**
 * Meldt bij de server dat je een eigen dag hebt geopend, voor precies de versie die je zag.
 * Alleen aanroepen na het openen van de dag door de gebruiker, nooit bij ophalen op de achtergrond.
 */
export function usePlanningGezien() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const actueel = useRef<string | null>(null);
  actueel.current = user?.id ?? null;

  const markeerDag = useCallback(async (dag: string, revisie: number): Promise<GezienUitkomst> => {
    const uid = user?.id;
    if (!uid || !navigator.onLine) return "fout";
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data, error } = await (supabase.rpc as any)("planning_dag_gezien_v1", { _datum: dag, _revisie: revisie });
      // Intussen een ander account: niets van dit antwoord gebruiken.
      if (actueel.current !== uid) return "fout";
      if (error) return "fout";
      if (data?.ok !== true) {
        // Er is een nieuwere versie: de dag blijft ongezien en de planning wordt opnieuw opgehaald.
        void qc.invalidateQueries({ queryKey: ["mijn-planning", uid, null] });
        return "nieuwer";
      }
      qc.setQueriesData<MijnPlanningResultaat>({ queryKey: ["mijn-planning", uid, null] }, (oud) =>
        (oud && (oud.gezien[dag] ?? 0) < revisie ? { ...oud, gezien: { ...oud.gezien, [dag]: revisie } } : oud));
      void qc.invalidateQueries({ queryKey: ["planning-gelezen"] });
      return "ok";
    } catch { return "fout"; }
  }, [user?.id, qc]);

  /** Hoogste revisie van je hele planning op dit moment: wat daarna wijzigt blijft ongelezen. */
  const hoogsteRevisie = useCallback(async (medewerkerId: string): Promise<number | null> => {
    const { data, error } = await supabase.from("planning_revisies").select("revisie").eq("medewerker_id", medewerkerId).order("revisie", { ascending: false }).limit(1);
    if (error) throw error;
    return data?.[0] ? Number(data[0].revisie) : null;
  }, []);

  /** Bewuste keuze "alles gelezen", begrensd op de versie die bij het vragen bekend was. */
  const markeerAlles = useCallback(async (totRevisie: number): Promise<{ ok: boolean; open: number }> => {
    const uid = user?.id;
    if (!uid || !navigator.onLine) return { ok: false, open: 0 };
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data, error } = await (supabase.rpc as any)("planning_alles_gezien_v1", { _tot_revisie: totRevisie });
      if (error || actueel.current !== uid || data?.ok !== true) return { ok: false, open: 0 };
      await qc.invalidateQueries({ queryKey: ["mijn-planning", uid, null] });
      void qc.invalidateQueries({ queryKey: ["planning-gelezen"] });
      return { ok: true, open: Number(data.open ?? 0) };
    } catch { return { ok: false, open: 0 }; }
  }, [user?.id, qc]);

  return { markeerDag, markeerAlles, hoogsteRevisie };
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
