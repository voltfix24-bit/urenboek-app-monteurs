// Pure helpers voor de mobiele monteursweergave (Vandaag / Planning / Uren).
import { volledigAdres } from "@/lib/utils";

/** Vaste kleurreeks voor opdrachtgevers; bewust niet groen/geel/rood. Alleen hiervoor gebruiken. */
export const OPDRACHTGEVER_KLEUREN = ["#AFA9EC", "#ED93B1", "#85B7EB", "#D6B3F0"] as const;

export function opdrachtgeverKleur(rang: number | null | undefined): string {
  if (rang == null || rang < 0) return "#6F8DB0";
  return OPDRACHTGEVER_KLEUREN[rang % OPDRACHTGEVER_KLEUREN.length];
}

export interface MijnPlanningRegel {
  id: string;
  datum: string;
  starttijd: string;
  eindtijd: string;
  project_id: string;
  project_naam: string;
  project_nummer: string;
  straat: string | null;
  postcode: string | null;
  stad: string | null;
  adres: string | null;
  werklocatie: string | null;
  contactpersoon: string | null;
  contact_telefoon: string | null;
  activiteit: string | null;
  collega_ids: string[] | null;
  updated_at: string;
  opdrachtgever_id: string | null;
  opdrachtgever_naam: string | null;
  opdrachtgever_rang: number | null;
}

/** Werklocatie, anders straat + stad van het project; null als er geen adres is. */
export function locatieVan(r: Pick<MijnPlanningRegel, "werklocatie" | "straat" | "postcode" | "stad" | "adres">): string | null {
  const w = r.werklocatie?.trim();
  if (w) return w;
  if (r.straat && r.stad) return `${r.straat}, ${r.stad}`;
  const v = volledigAdres(r).trim();
  return v || null;
}

export const hhmm = (t: string | null | undefined) => (t ?? "").slice(0, 5);

export function minuten(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function fmtDuur(min: number): string {
  const neg = min < 0;
  const a = Math.abs(Math.round(min));
  return `${neg ? "-" : ""}${Math.floor(a / 60)}:${String(a % 60).padStart(2, "0")}`;
}

export function fmtTijd(min: number): string {
  const m = ((min % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/** Netto minuten: eind − begin − pauze, nooit negatief. */
export function nettoMinuten(begin: number, eind: number, pauze: number): number {
  return Math.max(0, eind - begin - pauze);
}

export interface LocatieGroep { sleutel: string; locatie: string | null; regels: MijnPlanningRegel[]; start: string }

/** Groepeer de regels van één dag per locatie, op volgorde van starttijd. */
export function groepeerPerLocatie(regels: MijnPlanningRegel[]): LocatieGroep[] {
  const map = new Map<string, LocatieGroep>();
  [...regels].sort((a, b) => a.starttijd.localeCompare(b.starttijd)).forEach((r) => {
    const loc = locatieVan(r);
    const key = loc ?? `geen:${r.project_id}`;
    const g = map.get(key);
    if (g) g.regels.push(r);
    else map.set(key, { sleutel: key, locatie: loc, regels: [r], start: hhmm(r.starttijd) });
  });
  return [...map.values()];
}

/** Groepeer uren per project: meerdere klussen op één dag moeten afzonderlijk boekbaar blijven. */
export function groepeerPerProject(regels: MijnPlanningRegel[]): LocatieGroep[] {
  const map = new Map<string, LocatieGroep>();
  [...regels].sort((a, b) => a.starttijd.localeCompare(b.starttijd)).forEach((r) => {
    const g = map.get(r.project_id);
    if (g) g.regels.push(r);
    else map.set(r.project_id, { sleutel: r.project_id, locatie: locatieVan(r), regels: [r], start: hhmm(r.starttijd) });
  });
  return [...map.values()];
}

export function kaartenUrl(adres: string, ua: string = typeof navigator !== "undefined" ? navigator.userAgent : ""): string {
  const q = encodeURIComponent(adres);
  return /iPad|iPhone|iPod/.test(ua) ? `https://maps.apple.com/?daddr=${q}` : `https://www.google.com/maps/dir/?api=1&destination=${q}`;
}

export type DagStatus = "vandaag" | "niet_ingepland" | "gepland" | "niet_geboekt" | "concept" | "ingediend" | "goedgekeurd" | "afgekeurd" | "verlof";

export interface BoekingKort { datum: string; uren: number; status: string; afkeur_reden?: string | null; project_id?: string }

/** True zolang een gepland project geen geldige boeking heeft; afgekeurde uren tellen niet als geboekt. */
export function heeftNogTeBoekenKlussen(regels: Pick<MijnPlanningRegel, "project_id">[], boekingen: BoekingKort[]): boolean {
  const geboekt = new Set(boekingen.filter((b) => b.status !== "afgekeurd").map((b) => b.project_id));
  return [...new Set(regels.map((r) => r.project_id))].some((id) => !geboekt.has(id));
}

/** Status van één werkdag voor het Uren-overzicht. */
export function dagStatus(datum: string, vandaag: string, gepland: boolean, boekingen: BoekingKort[], verlof = false): DagStatus {
  const eigen = boekingen.filter((b) => b.datum === datum);
  if (eigen.some((b) => b.status === "afgekeurd") && !eigen.some((b) => b.status !== "afgekeurd")) return "afgekeurd";
  if (eigen.some((b) => b.status === "afgekeurd")) return "afgekeurd";
  if (eigen.length && eigen.every((b) => b.status === "goedgekeurd")) return "goedgekeurd";
  if (eigen.some((b) => b.status === "ingediend")) return "ingediend";
  if (eigen.some((b) => b.status === "concept")) return "concept";
  if (verlof) return "verlof";
  if (!gepland) return "niet_ingepland";
  if (datum > vandaag) return "gepland";
  if (datum === vandaag) return "vandaag";
  return "niet_geboekt";
}

/** Oudste dag in het verleden (voor vandaag) die gepland was maar niet volledig (geldig) geboekt. */
export function oudsteNietGeboekt(
  geplandeDagen: string[],
  vandaag: string,
  boekingen: BoekingKort[],
  regels: Pick<MijnPlanningRegel, "datum" | "project_id">[] = [],
): string | null {
  const geboekt = new Set(boekingen.filter((b) => b.status !== "afgekeurd").map((b) => b.datum));
  return [...new Set(geplandeDagen)].filter((d) => d < vandaag && (
    !geboekt.has(d)
    || heeftNogTeBoekenKlussen(regels.filter((r) => r.datum === d), boekingen.filter((b) => b.datum === d))
  )).sort()[0] ?? null;
}

/** Dagen met een planningsregel die na de laatste keer lezen is gewijzigd. */
export function gewijzigdeDagen(regels: Pick<MijnPlanningRegel, "datum" | "updated_at">[], gelezenOp: string | null, laatstGepubliceerdOp: string | null): Set<string> {
  if (!laatstGepubliceerdOp) return new Set();
  if (gelezenOp && gelezenOp >= laatstGepubliceerdOp) return new Set();
  return new Set(regels.filter((r) => !gelezenOp || r.updated_at > gelezenOp).map((r) => r.datum));
}

/** ISO-weeknummer van een datum (yyyy-MM-dd), zonder tijdzoneverschuiving. */
function isoWeek(datum: string): number {
  const d = new Date(datum + "T00:00:00Z");
  const dag = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dag);
  const jaarStart = Date.UTC(d.getUTCFullYear(), 0, 1);
  return Math.ceil(((d.getTime() - jaarStart) / 86400000 + 1) / 7);
}
function maandagVan(datum: string): string {
  const d = new Date(datum + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() || 7) - 1));
  return d.toISOString().slice(0, 10);
}

/**
 * Kop boven een week in Uren: alleen "Deze week" of "Vorige week" als dat ten opzichte van vandaag
 * echt zo is, anders alleen het weeknummer. Zo klopt de kop ook na bladeren.
 */
export function weekKop(weekStart: string, vandaag: string): string {
  const nu = new Date(maandagVan(vandaag) + "T12:00:00Z").getTime();
  const start = new Date(maandagVan(weekStart) + "T12:00:00Z").getTime();
  const weken = Math.round((nu - start) / (7 * 86400000));
  const nr = `week ${isoWeek(weekStart)}`;
  return weken === 0 ? `Deze week · ${nr}` : weken === 1 ? `Vorige week · ${nr}` : `Week ${isoWeek(weekStart)}`;
}

/** Status van "Uren vandaag": een concept is nog niet ingediend en mag dus nooit als ingediend tonen. Alleen weergave. */
export function urenVandaagStatus(boekingen: BoekingKort[]): "afgekeurd" | "goedgekeurd" | "concept" | "ingediend" | null {
  const geldig = boekingen.filter((b) => b.status !== "afgekeurd");
  if (!geldig.length) return boekingen.length ? "afgekeurd" : null;
  if (geldig.every((b) => b.status === "goedgekeurd")) return "goedgekeurd";
  if (geldig.some((b) => b.status === "concept")) return "concept";
  return "ingediend";
}

/** Tweede regel bij "uren nog boeken": bij één klus de plek, bij meer klussen geen adres van een willekeurige klus. */
export function vergetenRegel(regels: MijnPlanningRegel[]): string {
  const klussen = groepeerPerProject(regels);
  if (klussen.length > 1) return "Controleer je klussen";
  const r = klussen[0]?.regels[0];
  return r ? (locatieVan(r) ?? r.project_naam) : "";
}

/** Tweede regel van een dag in Uren. De afkeurreden gaat voor; daarna de aanwijzing dat er nog een klus open staat. */
export function dagMeta(o: { status: DagStatus; reden?: string | null; plek?: string; ookStukwerk: boolean; klusOpen: boolean }): string | undefined {
  if (o.status === "afgekeurd") return `${o.reden || "Geen reden opgegeven"} · tik om opnieuw in te dienen`;
  if (o.klusOpen && (o.status === "ingediend" || o.status === "goedgekeurd" || o.status === "concept")) return "Klus open · tik om uren te boeken";
  return o.plek && o.ookStukwerk ? `${o.plek} · ook stukwerk` : o.plek;
}
