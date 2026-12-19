// Eigen offline-voorraad van de planning: per account (en per ploeglid) en per dag, alleen op dit toestel.
// Geen gedeelde cache van de service worker: antwoorden van de server horen nooit in een cache die een ander account kan lezen.
import { plusDagen } from "@/lib/datumNL";
import type { MijnPlanningRegel } from "@/lib/monteurView";
import type { GezienRevisies, PlanningRevisie, Revisies } from "@/lib/planningRevisies";

const PREFIX = "tv_planning_v2_";
const OUD_PREFIX = "tv_mijn_planning_";

interface DagVoorraad { r: MijnPlanningRegel[]; v: PlanningRevisie | null; z: number | null; t: number }
interface Voorraad { dagen: Record<string, DagVoorraad> }

export const cacheSleutel = (userId: string, ander: string | null) => `${PREFIX}${userId}_${ander ?? "zelf"}`;

function dagenTussen(van: string, tot: string): string[] {
  const uit: string[] = [];
  for (let d = van, n = 0; d <= tot && n < 400; d = plusDagen(d, 1), n++) uit.push(d);
  return uit;
}

function lees(sleutel: string): Voorraad {
  try {
    const ruw = JSON.parse(localStorage.getItem(sleutel) ?? "null");
    if (ruw && typeof ruw === "object" && ruw.dagen && typeof ruw.dagen === "object") return ruw as Voorraad;
  } catch { /* onleesbaar: beginnen we opnieuw */ }
  return { dagen: {} };
}

/** Bewaart een geslaagd antwoord van de server per dag, ook lege dagen (zo blijft een vervallen dag offline leeg). */
export function bewaarPlanning(sleutel: string, van: string, tot: string, regels: MijnPlanningRegel[], revisies: Revisies, gezien: GezienRevisies, nu: number, vandaag: string): void {
  const voorraad = lees(sleutel);
  dagenTussen(van, tot).forEach((d) => { voorraad.dagen[d] = { r: [], v: revisies[d] ?? null, z: gezien[d] ?? null, t: nu }; });
  regels.forEach((r) => voorraad.dagen[r.datum]?.r.push(r));
  const vanaf = plusDagen(vandaag, -62), tm = plusDagen(vandaag, 200);
  Object.keys(voorraad.dagen).forEach((d) => { if (d < vanaf || d > tm) delete voorraad.dagen[d]; });
  try { localStorage.setItem(sleutel, JSON.stringify(voorraad)); } catch { /* opslag vol: dan alleen geen offline-voorraad */ }
}

export interface PlanningUitVoorraad { regels: MijnPlanningRegel[]; revisies: Revisies; gezien: GezienRevisies; bijgewerktOp: number }

/** Leest de periode uit de voorraad; alleen als elke dag eerder is opgehaald. Het tijdstip is dat van de oudste dag. */
export function leesPlanning(sleutel: string, van: string, tot: string): PlanningUitVoorraad | null {
  const voorraad = lees(sleutel);
  const dagen = dagenTussen(van, tot);
  if (!dagen.length || dagen.some((d) => !voorraad.dagen[d])) return null;
  const uit: PlanningUitVoorraad = { regels: [], revisies: {}, gezien: {}, bijgewerktOp: Infinity };
  dagen.forEach((d) => {
    const dag = voorraad.dagen[d];
    uit.regels.push(...dag.r);
    if (dag.v) uit.revisies[d] = dag.v;
    if (dag.z != null) uit.gezien[d] = dag.z;
    uit.bijgewerktOp = Math.min(uit.bijgewerktOp, dag.t);
  });
  return uit;
}

/**
 * Ruimt de offline-voorraad op: altijd de oude vorm, en alles van andere accounts dan `houdUserId`
 * (bij uitloggen: alles). Zo blijft op een gedeeld toestel geen planning van een vorig account achter.
 */
export function ruimPlanningVoorraad(houdUserId: string | null): void {
  try {
    const weg: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k) continue;
      if (k.startsWith(OUD_PREFIX)) weg.push(k);
      else if (k.startsWith(PREFIX) && !(houdUserId && k.startsWith(`${PREFIX}${houdUserId}_`))) weg.push(k);
    }
    weg.forEach((k) => localStorage.removeItem(k));
  } catch { /* geen opslag beschikbaar */ }
}
