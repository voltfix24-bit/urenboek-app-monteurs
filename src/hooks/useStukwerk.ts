import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { adminProjects } from "@/lib/projectsAdmin";
import { locatieVan } from "@/lib/monteurView";
import type { Melding, MeldingRegel, StukwerkRij } from "@/lib/stukwerk/regels";
import type { StukType } from "@/lib/stukwerk/notitie";
import { laadStukwerkSleutels } from "@/lib/stukwerk/sleutels";

const CACHE = "tv_mijn_stukwerk_";
export const MELDING_KOLOMMEN = "id, planning_id, medewerker_id, project_id, datum, activiteit, reden_minder, extra_gemeld, gemeld_bij, doorgegeven_op, updated_at, regels:stukwerk_melding_regels(id, type, gepland_bij_doorgeven, gepland, uitgevoerd, akkoord, akkoord_aantal, meerwerk_status)";

/** Eigen planningsregels die stukwerk zijn (leeg voor iedereen zonder stukwerk). Met lokale kopie voor offline. */
export function useMijnStukwerk(van: string, tot: string) {
  const { user } = useAuth();
  const key = `${CACHE}${user?.id}_${van}_${tot}`;
  return useQuery<StukwerkRij[]>({
    queryKey: ["mijn-stukwerk", user?.id, van, tot],
    enabled: !!user,
    networkMode: "always",
    retry: (n) => navigator.onLine && n < 2,
    queryFn: async () => {
      try {
        if (!navigator.onLine) throw new Error("offline");
        const { data, error } = await supabase.rpc("get_mijn_stukwerk_v1", { _van: van, _tot: tot });
        if (error) throw error;
        const rijen = (data ?? []) as unknown as StukwerkRij[];
        try { localStorage.setItem(key, JSON.stringify(rijen)); } catch { /* opslag vol */ }
        return rijen;
      } catch (e) {
        const raw = localStorage.getItem(key);
        if (raw && !navigator.onLine) return JSON.parse(raw) as StukwerkRij[];
        throw e;
      }
    },
  });
}

/** Eigen meldingen bij de gegeven planningsregels. */
export function useMijnMeldingen(planningIds: string[]) {
  const ids = [...new Set(planningIds)].sort();
  return useQuery<Melding[]>({
    queryKey: ["mijn-stukwerk-meldingen", ids],
    enabled: ids.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase.from("stukwerk_meldingen").select(MELDING_KOLOMMEN).in("planning_id", ids);
      if (error) throw error;
      return (data ?? []) as unknown as Melding[];
    },
  });
}

export interface DoorgeefArgs { planningId: string; regels: { type: StukType; gepland: number; uitgevoerd: number }[]; reden: string; gemeld: boolean | null; bijWie: string }

export function useStukwerkDoorgeven() {
  const qc = useQueryClient();
  const ververs = () => ["mijn-stukwerk-meldingen", "stukwerk-kantoor", "mijn-weekproductie", "kantoor-weekproductie"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
  const doorgeven = useMutation({
    retry: false,
    mutationFn: async (a: DoorgeefArgs) => {
      const { error } = await supabase.rpc("stukwerk_doorgeven_v1", { _planning_id: a.planningId, _regels: a.regels, _reden: a.reden, _extra_gemeld: a.gemeld, _gemeld_bij: a.bijWie });
      if (error) throw error;
    },
    onSuccess: ververs,
  });
  const alsnogGemeld = useMutation({
    retry: false,
    mutationFn: async (a: { meldingId: string; bijWie: string }) => {
      const { error } = await supabase.rpc("stukwerk_alsnog_gemeld_v1", { _melding_id: a.meldingId, _gemeld_bij: a.bijWie });
      if (error) throw error;
    },
    onSuccess: ververs,
  });
  return { doorgeven, alsnogGemeld };
}

export interface KantoorKlus {
  sleutel: string; planning_id: string | null; datum: string; medewerker_id: string; medewerker_naam: string;
  project_id: string; project_naam: string; locatie: string | null; activiteit: string | null;
  rij: StukwerkRij | null; melding: Melding | null;
  /** Kantoor heeft bestekposten bij deze klus gepland: hij telt dan niet meer per type. */
  bestek?: boolean;
  opdrachtgever_id?: string | null;
}

/** Leest (alleen voor managers) de stukwerkklussen in de periode met hun melding. Schrijft niets. */
export async function laadStukwerkKantoor(van: string, tot: string): Promise<KantoorKlus[]> {
      const [sm, pr, pf] = await Promise.all([
        supabase.from("stukwerk_medewerkers").select("medewerker_id, opdrachtgever_id").eq("actief", true),
        adminProjects(),
        supabase.from("profiles").select("id, full_name"),
      ]);
      if (sm.error) throw sm.error;
      if (pr.error) throw pr.error;
      const projecten = new Map(((pr.data ?? []) as any[]).map((p) => [p.id, p]));
      const naam = new Map(((pf.data ?? []) as { id: string; full_name: string }[]).map((p) => [p.id, p.full_name]));
      const combi = new Set((sm.data ?? []).map((s) => `${s.medewerker_id}|${s.opdrachtgever_id}`));
      const medewerkers = [...new Set((sm.data ?? []).map((s) => s.medewerker_id))];
      if (!medewerkers.length) return [];
      const isStuk = (m: string, p: string) => combi.has(`${m}|${projecten.get(p)?.opdrachtgever_id}`);

      const [pl, ml] = await Promise.all([
        supabase.from("planning").select("id, datum, medewerker_id, project_id, activiteit, notitie").in("medewerker_id", medewerkers)
          .gte("datum", van).lte("datum", tot).is("external_deleted_at", null).order("datum").order("id"),
        supabase.from("stukwerk_meldingen").select(MELDING_KOLOMMEN).gte("datum", van).lte("datum", tot),
      ]);
      if (pl.error) throw pl.error;
      if (ml.error) throw ml.error;
      const rijen = (pl.data ?? []).filter((r) => isStuk(r.medewerker_id, r.project_id));
      const cor = rijen.length
        ? await supabase.from("stukwerk_gepland_correcties").select("planning_id, type, aantal").in("planning_id", rijen.map((r) => r.id))
        : { data: [], error: null };
      if (cor.error) throw cor.error;
      // Mislukt dit, dan liever een foutmelding dan een klus die twee keer telt.
      const bs = rijen.length ? await (supabase as any).from("stukwerk_bestek_regels").select("planning_id").in("planning_id", rijen.map((r) => r.id)) : { data: [], error: null };
      if (bs.error) throw bs.error;
      const metBestek = new Set<string>(((bs.data ?? []) as { planning_id: string }[]).map((b) => b.planning_id));
      const meldingen = (ml.data ?? []) as unknown as Melding[];
      const perPlanning = new Map(meldingen.filter((m) => m.planning_id).map((m) => [m.planning_id!, m]));
      const info = (projectId: string) => {
        const p = projecten.get(projectId) ?? {};
        return { project_naam: p.naam ?? "Onbekend", opdrachtgever_id: (p.opdrachtgever_id ?? null) as string | null, locatie: locatieVan({ werklocatie: null, straat: p.straat, postcode: p.postcode, stad: p.stad, adres: p.adres }) };
      };
      const klussen: KantoorKlus[] = rijen.map((r) => ({
        sleutel: r.id, planning_id: r.id, datum: r.datum, medewerker_id: r.medewerker_id, medewerker_naam: naam.get(r.medewerker_id) ?? "Onbekend",
        project_id: r.project_id, ...info(r.project_id), activiteit: r.activiteit,
        rij: { planning_id: r.id, datum: r.datum, project_id: r.project_id, medewerker_id: r.medewerker_id, activiteit: r.activiteit, notitie: r.notitie,
          correcties: ((cor.data ?? []) as { planning_id: string; type: StukType; aantal: number }[]).filter((c) => c.planning_id === r.id) },
        melding: perPlanning.get(r.id) ?? null, bestek: metBestek.has(r.id),
      }));
      // Meldingen waarvan de planning inmiddels is verwijderd blijven zichtbaar.
      // Ook als de planning nog wel bestaat maar is ingetrokken; meldingen buiten het stukwerkfilter blijven weg, zoals voorheen.
      const metPlanning = new Set(rijen.map((r) => r.id));
      const los = [...new Set(meldingen.filter((m) => m.planning_id && !metPlanning.has(m.planning_id)).map((m) => m.planning_id!))];
      const bestaat = los.length ? await supabase.from("planning").select("id, external_deleted_at").in("id", los) : { data: [], error: null };
      if (bestaat.error) throw bestaat.error;
      const actief = new Set((bestaat.data ?? []).filter((p) => !p.external_deleted_at).map((p) => p.id));
      meldingen.filter((m) => !m.planning_id || (!metPlanning.has(m.planning_id) && !actief.has(m.planning_id))).forEach((m) => klussen.push({
        sleutel: m.id, planning_id: null, datum: m.datum, medewerker_id: m.medewerker_id, medewerker_naam: naam.get(m.medewerker_id) ?? "Onbekend",
        project_id: m.project_id, ...info(m.project_id), activiteit: m.activiteit, rij: null, melding: m,
      }));
      return klussen.sort((a, b) => a.datum.localeCompare(b.datum) || a.sleutel.localeCompare(b.sleutel));
}

/** Kantooroverzicht (alleen managers): stukwerkklussen in de periode met hun melding. */
export function useStukwerkKantoor(van: string, tot: string) {
  return useQuery<KantoorKlus[]>({ queryKey: ["stukwerk-kantoor", van, tot], queryFn: () => laadStukwerkKantoor(van, tot) });
}

export function useStukwerkKantoorActies() {
  const qc = useQueryClient();
  const klaar = () => { qc.invalidateQueries({ queryKey: ["stukwerk-kantoor"] }); qc.invalidateQueries({ queryKey: ["kantoor-weekproductie"] }); };
  const rpc = async (naam: string, args: Record<string, unknown>) => {
    const { error } = await (supabase.rpc as any)(naam, args);
    if (error) throw error;
  };
  return {
    akkoord: useMutation({ retry: false, mutationFn: (a: { regel: MeldingRegel; akkoord: boolean; geplandNu: number }) => rpc("stukwerk_akkoord_v2", { _regel_id: a.regel.id, _akkoord: a.akkoord, _gepland_nu: a.geplandNu }), onSuccess: klaar }),
    meerwerk: useMutation({ retry: false, mutationFn: (a: { regel: MeldingRegel; status: "goedgekeurd" | "afgewezen" | "open" }) => rpc("stukwerk_meerwerk_v1", { _regel_id: a.regel.id, _status: a.status }), onSuccess: klaar }),
    corrigeer: useMutation({ retry: false, mutationFn: (a: { planningId: string; regels: { type: StukType; aantal: number }[] }) => rpc("stukwerk_gepland_corrigeren_v1", { _planning_id: a.planningId, _regels: a.regels }), onSuccess: klaar }),
    overnemen: useMutation({ retry: false, mutationFn: (a: { meldingId: string; regels: { type: StukType; gepland: number }[] }) => rpc("stukwerk_gepland_overnemen_v1", { _melding_id: a.meldingId, _regels: a.regels }), onSuccess: klaar }),
  };
}

/** Medewerker|project-combinaties die stukwerk zijn; `data` is undefined zolang het niet zeker is. */
export function useStukwerkSleutels(enabled = true) {
  return useQuery<Set<string>>({ queryKey: ["stukwerk-sleutels"], enabled, staleTime: 5 * 60 * 1000, queryFn: () => laadStukwerkSleutels() });
}
