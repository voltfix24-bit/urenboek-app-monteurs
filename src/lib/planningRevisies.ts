// Wijzigingen in de gepubliceerde planning, per dag en per versie (revisie) zoals de server ze bijhoudt.

export interface PlanningRevisie { revisie: number; soort: "gewijzigd" | "vervallen"; gewijzigd_op: string }
export type Revisies = Record<string, PlanningRevisie>;
/** dag → de revisie die de medewerker zelf heeft geopend. */
export type GezienRevisies = Record<string, number>;

/** Een dag telt als nog te bekijken als de nieuwste revisie niet is geopend. Zonder bekende revisie is er niets te melden. */
export const isOngezien = (dag: string, revisies: Revisies, gezien: GezienRevisies): boolean => {
  const r = revisies[dag];
  return !!r && (gezien[dag] ?? 0) < r.revisie;
};

/** Nog te bekijken dagen vanaf vandaag, oplopend. Dagen in het verleden vragen geen actie meer. */
export function ongezieneDagen(revisies: Revisies, gezien: GezienRevisies, vandaag: string): string[] {
  return Object.keys(revisies).filter((d) => d >= vandaag && isOngezien(d, revisies, gezien)).sort();
}

export const wijzigingLabel = (r: PlanningRevisie | undefined): string => (r?.soort === "vervallen" ? "vervallen" : "planning gewijzigd");
