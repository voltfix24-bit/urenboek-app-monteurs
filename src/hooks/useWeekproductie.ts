// Alleen lezen: stelt de invoer voor de gedeelde weektelling samen. Hier staan geen schrijfacties.
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/hooks/useProfile";
import { MELDING_KOLOMMEN, laadStukwerkKantoor, type KantoorKlus } from "@/hooks/useStukwerk";
import { locatieVan, type MijnPlanningRegel } from "@/lib/monteurView";
import type { Melding, StukwerkRij } from "@/lib/stukwerk/regels";
import { zonderBestek } from "@/lib/stukwerk/bestek";
import { berekenWeekproductie, blokBereik, weekEindVan, type WeekInvoer, type Weekproductie } from "@/lib/stukwerk/weekproductie";

/**
 * Eén bron voor de eigen stukwerkinstelling: altijd de lijst met actieve opdrachtgever-id's.
 * Wie alleen ja/nee wil weten leidt dat af met `select`, zodat de cache voor iedereen dezelfde vorm heeft.
 */
export const mijnStukwerkSleutel = (userId: string | null | undefined, profileId: string | null | undefined) =>
  ["mijn-stukwerk-opdrachtgevers", userId ?? null, profileId ?? null] as const;

function useMijnStukwerkBron<T>(select: (ids: string[]) => T) {
  const { user } = useAuth();
  const { profileId } = useProfile();
  return useQuery<string[], Error, T>({
    queryKey: mijnStukwerkSleutel(user?.id, profileId),
    enabled: !!user && !!profileId,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase.from("stukwerk_medewerkers").select("opdrachtgever_id").eq("medewerker_id", profileId!).eq("actief", true);
      if (error) throw error;
      return [...new Set((data ?? []).map((r) => r.opdrachtgever_id as string).filter(Boolean))].sort();
    },
    select,
  });
}

const alsLijst = (ids: string[]) => ids;
const heeftEr = (ids: string[]) => ids.length > 0;

/** Alle opdrachtgevers waarvoor de ingelogde medewerker op stukwerk werkt. */
export const useMijnStukwerkOpdrachtgevers = () => useMijnStukwerkBron(alsLijst);

/** Heeft de ingelogde medewerker zelf een actieve stukwerkinstelling? `undefined` zolang dat niet zeker is. */
export const useMijnStukwerkInstelling = () => useMijnStukwerkBron(heeftEr);

export interface MijnWeekGegevens { invoer: WeekInvoer[]; opdrachtgevers: string[] }

/** Eigen stukwerk van de week, met elk blok dat de week raakt compleet. */
export function useMijnWeekproductie(weekStart: string, enabled = true) {
  const { user } = useAuth();
  const { profileId } = useProfile();
  const query = useQuery<MijnWeekGegevens>({
    queryKey: ["mijn-weekproductie", user?.id, profileId, weekStart],
    enabled: enabled && !!user && !!profileId,
    queryFn: async () => {
      const weekEind = weekEindVan(weekStart);
      const laad = async (van: string, tot: string) => {
        const { data, error } = await supabase.rpc("get_mijn_stukwerk_v1", { _van: van, _tot: tot });
        if (error) throw error;
        return (data ?? []) as unknown as StukwerkRij[];
      };
      let rijen = await laad(weekStart, weekEind);
      const bereik = blokBereik(rijen, weekStart, weekEind);
      if (bereik.van !== weekStart || bereik.tot !== weekEind) rijen = await laad(bereik.van, bereik.tot);

      const ids = new Set(rijen.map((r) => r.planning_id));
      const [planning, eigen, bestek] = await Promise.all([
        supabase.rpc("get_mijn_planning_v1", { _van: bereik.van, _tot: bereik.tot }),
        supabase.from("stukwerk_meldingen").select(MELDING_KOLOMMEN).eq("medewerker_id", profileId!).gte("datum", bereik.van).lte("datum", bereik.tot),
        (supabase as any).from("stukwerk_bestek_regels").select("planning_id").eq("medewerker_id", profileId!).gte("datum", bereik.van).lte("datum", bereik.tot),
      ]);
      if (planning.error) throw planning.error;
      if (eigen.error) throw eigen.error;
      // Mislukt dit, dan liever een foutmelding dan een klus die twee keer telt.
      if (bestek.error) throw bestek.error;
      const metBestek = new Set<string>(((bestek.data ?? []) as { planning_id: string | null }[]).map((b) => b.planning_id).filter((x): x is string => !!x));
      rijen = zonderBestek(rijen.map((r) => ({ ...r, medewerker_id: profileId! })), metBestek);
      const regels = new Map(((planning.data ?? []) as unknown as MijnPlanningRegel[]).map((r) => [r.id, r]));
      const alleMeldingen = (eigen.data ?? []) as unknown as Melding[];
      const meldingen = new Map(alleMeldingen.filter((m) => m.planning_id && ids.has(m.planning_id)).map((m) => [m.planning_id!, m]));
      const invoer: WeekInvoer[] = rijen.map((r) => {
        const p = regels.get(r.planning_id);
        return { ...r, medewerker_id: profileId!, correcties: r.correcties ?? [], locatie: p ? locatieVan(p) ?? p.project_naam : null, melding: meldingen.get(r.planning_id) ?? null };
      });
      // Eigen meldingen waarvan de planning is verwijderd blijven zichtbaar.
      alleMeldingen.filter((m) => !m.planning_id || (!ids.has(m.planning_id) && !regels.has(m.planning_id))).forEach((m) => invoer.push({
        planning_id: null, medewerker_id: m.medewerker_id, datum: m.datum, project_id: m.project_id, activiteit: m.activiteit, notitie: null, correcties: [], locatie: null, melding: m,
      }));
      const opdrachtgevers = [...new Set(rijen.map((r) => regels.get(r.planning_id)?.opdrachtgever_naam).filter((n): n is string => !!n))];
      return { invoer, opdrachtgevers };
    },
  });
  const weekproductie = useMemo<Weekproductie | null>(() => (query.data ? berekenWeekproductie(query.data.invoer, weekStart) : null), [query.data, weekStart]);
  return { ...query, weekproductie };
}

export interface StukwerkMonteur { id: string; naam: string }

/** Iedereen met een actieve stukwerkinstelling (alleen managers zien de hele lijst). */
export function useStukwerkMonteurs() {
  return useQuery<StukwerkMonteur[]>({
    queryKey: ["stukwerk-monteurs"],
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const sm = await supabase.from("stukwerk_medewerkers").select("medewerker_id").eq("actief", true);
      if (sm.error) throw sm.error;
      const ids = [...new Set((sm.data ?? []).map((s) => s.medewerker_id))];
      if (!ids.length) return [];
      const pf = await supabase.from("profiles").select("id, full_name").in("id", ids);
      if (pf.error) throw pf.error;
      return (pf.data ?? []).map((p) => ({ id: p.id, naam: p.full_name ?? "Onbekend" })).sort((a, b) => a.naam.localeCompare(b.naam, "nl"));
    },
  });
}

export const naarWeekInvoer = (k: KantoorKlus): WeekInvoer => ({
  planning_id: k.rij ? k.planning_id : null, medewerker_id: k.medewerker_id, datum: k.datum, project_id: k.project_id, activiteit: k.activiteit,
  notitie: k.rij?.notitie ?? null, correcties: k.rij?.correcties ?? [], locatie: k.locatie ?? k.project_naam, melding: k.melding,
});

/** Kantoor: het stukwerk van één monteur in de week, met elk blok dat de week raakt compleet. */
export function useKantoorWeekproductie(weekStart: string, medewerkerId: string | null) {
  const query = useQuery<KantoorKlus[]>({
    queryKey: ["kantoor-weekproductie", weekStart],
    queryFn: async () => {
      const weekEind = weekEindVan(weekStart);
      const eerste = await laadStukwerkKantoor(weekStart, weekEind);
      const bereik = blokBereik(eerste.filter((k) => k.rij).map((k) => ({ datum: k.datum, notitie: k.rij!.notitie })), weekStart, weekEind);
      return bereik.van === weekStart && bereik.tot === weekEind ? eerste : laadStukwerkKantoor(bereik.van, bereik.tot);
    },
  });
  const weekproductie = useMemo<Weekproductie | null>(
    () => (query.data && medewerkerId ? berekenWeekproductie(zonderBestek(query.data.filter((k) => k.medewerker_id === medewerkerId).map(naarWeekInvoer), new Set(query.data.filter((k) => k.bestek && k.planning_id).map((k) => k.planning_id!))), weekStart) : null),
    [query.data, medewerkerId, weekStart],
  );
  return { ...query, weekproductie };
}
