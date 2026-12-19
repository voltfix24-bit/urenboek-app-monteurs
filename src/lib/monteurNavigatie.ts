// Navigatie tussen Planning, Productie en een stukwerkklus, met behoud van dag, maand en week.
// Alle paden worden hier opgebouwd uit gecontroleerde waarden; er wordt nooit een adres uit de URL overgenomen.
import { geldigeDatum } from "@/lib/datumNL";
import { weekStartVan } from "@/lib/stukwerk/weekproductie";

export interface PlanningContext { dag: string | null; maand: string | null }

type Zoek = Pick<URLSearchParams, "get">;

/** Dag en maand uit de zoekparameters; alles wat geen echte datum is valt weg. */
export function leesPlanningContext(params: Zoek): PlanningContext {
  return { dag: geldigeDatum(params.get("dag")), maand: geldigeDatum(params.get("maand")) };
}

const metZoek = (pad: string, delen: [string, string | null | undefined][]) => {
  const q = new URLSearchParams();
  delen.forEach(([k, v]) => { if (v) q.set(k, v); });
  const s = q.toString();
  return s ? `${pad}?${s}` : pad;
};

export const planningPad = (c: Partial<PlanningContext> = {}) => metZoek("/planning", [["maand", c.maand], ["dag", c.dag]]);

/**
 * De werkweek (maandag) die bij de planning hoort:
 * de week van de gekozen dag; zonder dag de huidige week in de huidige maand, en anders de week van de 1e van de getoonde maand.
 */
export function weekVoorPlanning(c: PlanningContext, vandaag: string): string {
  if (c.dag) return weekStartVan(c.dag);
  if (c.maand && c.maand.slice(0, 7) !== vandaag.slice(0, 7)) return weekStartVan(`${c.maand.slice(0, 7)}-01`);
  return weekStartVan(vandaag);
}

/** De week uit de zoekparameters (altijd een maandag), of de huidige week. */
export const leesWeek = (params: Zoek, vandaag: string) => weekStartVan(geldigeDatum(params.get("week")) ?? vandaag);

export const productiePad = (c: { week?: string | null } & Partial<PlanningContext> = {}) =>
  metZoek("/mijn-weekproductie", [["week", c.week], ["maand", c.maand], ["dag", c.dag]]);

/** `van: "productie"`: je kwam uit Productie (met week); anders uit Planning. */
export interface KlusHerkomst { van?: "productie"; week?: string | null; dag?: string | null; maand?: string | null }

/** Pad naar een stukwerkklus (bestaande monteurroute), met waar je vandaan kwam. */
export function klusPad(planningId: string, datum: string, herkomst: KlusHerkomst = {}): string {
  const basis: [string, string | null | undefined][] = [["datum", datum]];
  if (herkomst.van === "productie") basis.push(["van", "productie"], ["week", herkomst.week], ["dag", herkomst.dag], ["maand", herkomst.maand]);
  // Uit Planning: `dag` is de dag waarop je de klus opende, als dat een andere is dan de klusdatum (blok).
  else basis.push(["maand", herkomst.maand], ["dag", herkomst.dag && herkomst.dag !== datum ? herkomst.dag : null]);
  return metZoek(`/stukwerk/${encodeURIComponent(planningId)}`, basis);
}

/** Waar de terugknop van een klus heen gaat: alleen Planning of Productie, opgebouwd uit gecontroleerde datums. */
export function klusTerugPad(params: Zoek): string {
  const datum = geldigeDatum(params.get("datum"));
  const c = leesPlanningContext(params);
  if (params.get("van") === "productie") {
    const week = geldigeDatum(params.get("week")) ?? datum;
    return productiePad({ week: week ? weekStartVan(week) : null, dag: c.dag, maand: c.maand });
  }
  return planningPad({ dag: c.dag ?? datum, maand: c.maand });
}
