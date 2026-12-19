// Regels voor stukwerk: effectief gepland, blok, verschil, verplichtingen en wat kantoor mag.
import { blokPeriode, leesStukwerkNotitie, STUK_TYPE_VOLGORDE, typeNaam, type GeplandItem, type StukType, type StukwerkPlan } from "./notitie";

export interface StukwerkRij { planning_id: string; datum: string; project_id: string; /** Alleen gevuld in overzichten met meer dan één medewerker. */ medewerker_id?: string; activiteit: string | null; notitie: string | null; correcties: { type: StukType; aantal: number }[] }

export interface MeldingRegel {
  id: string; type: StukType; gepland_bij_doorgeven: number; gepland: number; uitgevoerd: number;
  akkoord: boolean; akkoord_aantal: number | null; meerwerk_status: "nvt" | "open" | "goedgekeurd" | "afgewezen";
}
export interface Melding {
  id: string; planning_id: string | null; medewerker_id: string; project_id: string; datum: string; activiteit: string | null;
  reden_minder: string | null; extra_gemeld: boolean | null; gemeld_bij: string | null; doorgegeven_op: string; updated_at: string;
  regels: MeldingRegel[];
}

/** Gepland volgens de notitie, of volgens de aanvulling van kantoor als die er is. */
export function effectiefPlan(rij: Pick<StukwerkRij, "notitie" | "correcties">): StukwerkPlan {
  const plan = leesStukwerkNotitie(rij.notitie);
  if (!rij.correcties?.length) return plan;
  const perType = new Map(rij.correcties.map((c) => [c.type, c.aantal]));
  // De aanvulling van kantoor is leidend voor de aantallen; de mofcodes uit de notitie blijven erbij staan.
  const items: GeplandItem[] = STUK_TYPE_VOLGORDE.filter((t) => (perType.get(t) ?? 0) > 0).map((t) => ({ type: t, aantal: perType.get(t)!, codes: plan.codes[t] ?? [] }));
  return { ...plan, items, controleren: false, controleReden: null };
}

export interface BlokStatus { van: string; tot: string; laatsteDag: string; /** De planningsregel van dit blok op de laatste dag: daar geef je door. */ laatsteId: string; isLaatsteDag: boolean; dagen: string[] }

const getrimd = (n: string | null | undefined) => (n ?? "").trim();
/**
 * Hetzelfde blok als bij de server: zelfde medewerker en project en precies dezelfde (getrimde) notitie.
 * Een andere activiteit of een ander blok op hetzelfde adres en dezelfde dag hoort er dus nooit bij.
 */
export const zelfdeBlok = (a: Pick<StukwerkRij, "project_id" | "medewerker_id" | "notitie">, b: Pick<StukwerkRij, "project_id" | "medewerker_id" | "notitie">) =>
  a.project_id === b.project_id && (a.medewerker_id ?? null) === (b.medewerker_id ?? null) && getrimd(a.notitie) === getrimd(b.notitie);

/** Bij een bloktotaal: alle geplande dagen van precies dit blok; doorgeven kan alleen op de laatste, en bij twee regels op die dag op één ervan. De volgorde van `alle` maakt niet uit. */
export function blokStatus(rij: StukwerkRij, alle: StukwerkRij[]): BlokStatus | null {
  const plan = leesStukwerkNotitie(rij.notitie);
  if (!plan.blok) return null;
  const { van, tot } = blokPeriode(plan.blok, rij.datum);
  const groep = [rij, ...alle.filter((r) => r.planning_id !== rij.planning_id && zelfdeBlok(r, rij))];
  const dagen = [...new Set(groep.map((r) => r.datum))].sort();
  const laatsteDag = dagen[dagen.length - 1];
  const laatsteId = groep.filter((r) => r.datum === laatsteDag).map((r) => r.planning_id).sort()[0];
  return { van, tot, laatsteDag, laatsteId, isLaatsteDag: rij.planning_id === laatsteId, dagen };
}

export interface Lijn { type: StukType; gepland: number; uitgevoerd: number; verschil: number; extra: boolean }

/** Gepland naast uitgevoerd per type; typen die niet gepland waren zijn "extra". */
export function maakLijnen(gepland: { type: StukType; aantal: number }[], uitgevoerd: Partial<Record<StukType, number>>): Lijn[] {
  const g = new Map(gepland.map((i) => [i.type, i.aantal]));
  return STUK_TYPE_VOLGORDE.filter((t) => g.has(t) || (uitgevoerd[t] ?? 0) > 0).map((t) => {
    const plan = g.get(t) ?? 0;
    const act = Math.max(0, uitgevoerd[t] ?? plan);
    return { type: t, gepland: plan, uitgevoerd: act, verschil: act - plan, extra: !g.has(t) };
  });
}

/** Twee keuzes: de geplande aantallen bevestigen, of ze aanpassen (minder, meer en een ander type kunnen samen). */
export type Uitkomst = "plan" | "aanpassen";
export interface DoorgeefInvoer { uitkomst: Uitkomst | null; lijnen: Lijn[]; reden: string; gemeld: boolean | null; bijWie: string }

/** Alles wat nog ontbreekt voordat doorgeven kan; minder en meer kunnen allebei iets vragen. */
export function doorgeefHints(i: DoorgeefInvoer): string[] {
  if (!i.uitkomst) return ["Kies eerst: volgens planning, of aantallen aanpassen."];
  if (i.uitkomst === "plan") return [];
  const minder = i.lijnen.some((l) => l.verschil < 0);
  const meer = i.lijnen.some((l) => l.verschil > 0);
  if (!minder && !meer) return ["Pas een aantal aan of voeg een ander type toe. Was alles volgens planning, kies dan Volgens planning."];
  const uit: string[] = [];
  if (minder && !i.reden.trim()) uit.push("Vul kort in waarom er werk is blijven liggen.");
  if (meer && i.gemeld === null) uit.push("Geef aan of je het extra werk bij de uitvoerder hebt gemeld.");
  if (meer && i.gemeld && !i.bijWie.trim()) uit.push("Vul in bij wie je het extra werk hebt gemeld.");
  return uit;
}

/** Het eerste dat nog ontbreekt; null als alles is ingevuld. */
export const doorgeefHint = (i: DoorgeefInvoer): string | null => doorgeefHints(i)[0] ?? null;

/** "TEM-mof: 5 in plaats van 6 (1 minder)" of "LS-eindmof: 1, niet gepland (1 extra)". */
export function verschilTekst(l: Lijn): string | null {
  if (l.verschil === 0) return null;
  if (l.extra) return `${typeNaam(l.type)}: ${l.uitgevoerd}, niet gepland (${l.uitgevoerd} extra)`;
  return `${typeNaam(l.type)}: ${l.uitgevoerd} in plaats van ${l.gepland} (${Math.abs(l.verschil)} ${l.verschil < 0 ? "minder" : "extra"})`;
}

export const heeftExtra = (r: Pick<MeldingRegel, "gepland" | "uitgevoerd">) => r.uitgevoerd > r.gepland;

/** Extra werk is doorgegeven maar nog niet gemeld bij de uitvoerder. */
export function meldingOpen(m: Pick<Melding, "extra_gemeld" | "regels">): boolean {
  return m.extra_gemeld !== true && m.regels.some(heeftExtra);
}

/** Kantoor heeft iets besloten: de monteur kan niet meer wijzigen. */
export function afgehandeld(m: Pick<Melding, "regels">): boolean {
  return m.regels.some((r) => r.akkoord || r.meerwerk_status === "goedgekeurd" || r.meerwerk_status === "afgewezen");
}

export type KlusStatus = "controleren" | "nog_doorgeven" | "melding_open" | "doorgegeven" | "afgehandeld";
export function klusStatus(plan: StukwerkPlan, m: Melding | null | undefined): KlusStatus {
  if (!m) return plan.controleren ? "controleren" : "nog_doorgeven";
  if (meldingOpen(m)) return "melding_open";
  return afgehandeld(m) ? "afgehandeld" : "doorgegeven";
}

/** Meerwerk beoordelen kan pas als de melding bij de uitvoerder is ingevuld. */
export function magMeerwerkBeoordelen(r: MeldingRegel, m: Pick<Melding, "extra_gemeld">): boolean {
  return heeftExtra(r) && m.extra_gemeld === true;
}

/** Akkoord kan altijd zonder extra stuks; met extra stuks pas na melding én meerwerkbesluit. */
export function magAkkoord(r: MeldingRegel, m: Pick<Melding, "extra_gemeld">): boolean {
  if (!heeftExtra(r)) return true;
  return m.extra_gemeld === true && (r.meerwerk_status === "goedgekeurd" || r.meerwerk_status === "afgewezen");
}

/** Aantal dat meetelt voor de afrekening: afgewezen meerwerk telt niet mee. */
export function akkoordAantal(r: Pick<MeldingRegel, "gepland" | "uitgevoerd" | "meerwerk_status">): number {
  return heeftExtra(r) && r.meerwerk_status === "afgewezen" ? r.gepland : r.uitgevoerd;
}

/** Verschil tussen wat er nu gepland staat en wat in de melding is vastgelegd; leeg als het gelijk is. */
export function planningVerschoven(nu: { type: StukType; aantal: number }[], regels: Pick<MeldingRegel, "type" | "gepland">[]): { type: StukType; was: number; nu: number }[] {
  const n = new Map(nu.map((i) => [i.type, i.aantal]));
  const w = new Map(regels.map((r) => [r.type, r.gepland]));
  return STUK_TYPE_VOLGORDE.filter((t) => (n.get(t) ?? 0) !== (w.get(t) ?? 0)).map((t) => ({ type: t, was: w.get(t) ?? 0, nu: n.get(t) ?? 0 }));
}
