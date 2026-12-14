import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { adminProjects } from "@/lib/projectsAdmin";
import { locatieVan } from "@/lib/monteurView";

export interface ManagerRegel {
  id: string; datum: string; starttijd: string; eindtijd: string; medewerker_id: string; medewerker_naam: string; medewerker_tel: string | null;
  project_id: string; project_naam: string; project_nummer: string; activiteit: string | null; locatie: string | null;
  opdrachtgever_id: string | null; opdrachtgever_naam: string | null; opdrachtgever_rang: number | null;
}

/** Gepubliceerde planning (alle medewerkers) in een periode, verrijkt voor de manager-overzichten (alleen managers). */
export function useManagerPlanning(van: string, tot: string, enabled = true) {
  return useQuery<ManagerRegel[]>({
    queryKey: ["manager-planning-overzicht", van, tot],
    enabled,
    queryFn: async () => {
      const [pl, pr, og, pf] = await Promise.all([
        supabase.from("planning").select("id, datum, starttijd, eindtijd, medewerker_id, project_id, activiteit, werklocatie").gte("datum", van).lte("datum", tot).is("external_deleted_at", null).order("starttijd"),
        adminProjects(),
        supabase.from("opdrachtgevers").select("id, naam, created_at").order("created_at").order("id"),
        supabase.from("profiles").select("id, full_name, telefoon"),
      ]);
      if (pl.error) throw pl.error;
      const projecten = new Map(((pr.data ?? []) as any[]).map((p) => [p.id, p]));
      const ogs = (og.data ?? []) as { id: string; naam: string }[];
      const rang = new Map(ogs.map((o, i) => [o.id, i]));
      const ogNaam = new Map(ogs.map((o) => [o.id, o.naam]));
      const mensen = new Map(((pf.data ?? []) as any[]).map((p) => [p.id, p]));
      return (pl.data ?? []).map((r) => {
        const p = projecten.get(r.project_id) ?? {};
        const ogId = p.opdrachtgever_id ?? null;
        return {
          id: r.id, datum: r.datum, starttijd: (r.starttijd ?? "").slice(0, 5), eindtijd: (r.eindtijd ?? "").slice(0, 5),
          medewerker_id: r.medewerker_id, medewerker_naam: mensen.get(r.medewerker_id)?.full_name ?? "Onbekend", medewerker_tel: mensen.get(r.medewerker_id)?.telefoon || null,
          project_id: r.project_id, project_naam: p.naam ?? "Onbekend", project_nummer: p.nummer ?? "", activiteit: r.activiteit,
          locatie: locatieVan({ werklocatie: r.werklocatie, straat: p.straat, postcode: p.postcode, stad: p.stad, adres: p.adres }),
          opdrachtgever_id: ogId, opdrachtgever_naam: ogId ? ogNaam.get(ogId) ?? null : null, opdrachtgever_rang: ogId ? rang.get(ogId) ?? null : null,
        };
      });
    },
  });
}

/** Per medewerker: heeft hij de laatst gepubliceerde wijziging gezien? */
export function useGelezenOverzicht(enabled = true) {
  return useQuery({
    queryKey: ["planning-gelezen-alle"],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.from("planning_gelezen").select("medewerker_id, gelezen_op, laatst_gepubliceerd_op");
      if (error) throw error;
      const m = new Map<string, boolean>();
      (data ?? []).forEach((r) => m.set(r.medewerker_id, !r.laatst_gepubliceerd_op || (!!r.gelezen_op && r.gelezen_op >= r.laatst_gepubliceerd_op)));
      return m;
    },
  });
}

export function groepeerManagerPerLocatie(regels: ManagerRegel[]) {
  const m = new Map<string, { sleutel: string; locatie: string | null; regels: ManagerRegel[] }>();
  [...regels].sort((a, b) => a.starttijd.localeCompare(b.starttijd)).forEach((r) => {
    const k = r.locatie ?? `geen:${r.project_id}`;
    m.set(k, m.get(k) ?? { sleutel: k, locatie: r.locatie, regels: [] });
    m.get(k)!.regels.push(r);
  });
  return [...m.values()];
}

/** Vorige werkdag (ma → vr). */
export function vorigeWerkdag(d: Date): Date {
  const x = new Date(d);
  do { x.setDate(x.getDate() - 1); } while (x.getDay() === 0 || x.getDay() === 6);
  return x;
}
