// Weekproductie stukwerk: één gedeelde, zuivere telling voor de monteur en voor kantoor.
// Geen IO. Telt alleen wat er is: onbekende aantallen blijven onbekend, nooit nul.
import { addDays, format, getISOWeek, parseISO, startOfISOWeek } from "date-fns";
import { nl } from "date-fns/locale";
import { blokPeriode, leesStukwerkNotitie, type StukType } from "./notitie";
import { akkoordAantal, effectiefPlan, type Melding, type MeldingRegel } from "./regels";

export type StukGroep = "LS" | "MS";
export const GROEPEN: { groep: StukGroep; naam: string }[] = [{ groep: "LS", naam: "Laagspanning (LS)" }, { groep: "MS", naam: "Middenspanning (MS)" }];
/** Volgorde in het weekoverzicht: eerst laagspanning, dan middenspanning. */
export const WEEK_TYPE_VOLGORDE: StukType[] = ["EM", "VM", "AM", "TEM", "TAM", "ESL", "VMM", "ESM"];
export const TYPE_GROEP: Record<StukType, StukGroep> = { EM: "LS", VM: "LS", AM: "LS", TEM: "LS", TAM: "LS", ESL: "LS", VMM: "MS", ESM: "MS" };

const iso = (d: Date) => format(d, "yyyy-MM-dd");
/** Maandag van de werkweek (ma t/m zo) waarin de datum valt. */
export const weekStartVan = (datum: string) => iso(startOfISOWeek(parseISO(datum)));
export const weekEindVan = (weekStart: string) => iso(addDays(parseISO(weekStart), 6));
export const verschuifWeek = (weekStart: string, weken: number) => iso(addDays(parseISO(weekStart), weken * 7));
export const weekNummerVan = (datum: string) => getISOWeek(parseISO(datum));
export { vandaagNL } from "@/lib/datumNL";

/** Eén planningsregel met wat erbij hoort. `planning_id` null: de planning is verwijderd, alleen de melding bestaat nog. */
export interface WeekInvoer {
  planning_id: string | null;
  medewerker_id: string;
  datum: string;
  project_id: string;
  activiteit: string | null;
  notitie: string | null;
  correcties: { type: StukType; aantal: number }[];
  locatie: string | null;
  melding: Melding | null;
}

export interface WeekKlus {
  id: string;
  planning_id: string | null;
  medewerker_id: string;
  /** Werkdatum waarop de klus telt; bij een blok de laatste geplande dag. */
  datum: string;
  dagen: string[];
  blok: boolean;
  locatie: string | null;
  montage: string | null;
  doorgegeven: boolean;
  geplandBekend: boolean;
  planningVerwijderd: boolean;
  /** Gevuld als de melding na het doorgeven nog is bijgewerkt. */
  bijgewerktOp: string | null;
}

export type RegelStatus = "akkoord" | "niet_akkoord" | "melding_open" | "niet_doorgegeven";

export interface TypeKlus {
  klus: WeekKlus;
  type: StukType;
  /** null: het geplande aantal is niet bekend. */
  gepland: number | null;
  /** null: nog niet doorgegeven. */
  uitgevoerd: number | null;
  akkoord: number;
  minder: number;
  extra: number;
  open: number;
  afgewezen: number;
  nietGepland: boolean;
  codes: string[];
  status: RegelStatus;
  reden: string | null;
  gemeld: boolean | null;
  gemeldBij: string | null;
  meerwerk: MeldingRegel["meerwerk_status"];
  /** Wat er gepland stond bij het doorgeven, alleen als dat nu anders is. */
  geplandBijDoorgeven: number | null;
}

export interface TypeRegel {
  type: StukType;
  groep: StukGroep;
  /** Som van de bekende geplande stuks van alle klussen in de week. */
  gepland: number;
  /** null: in deze week is voor dit type nog niets doorgegeven. */
  uitgevoerd: number | null;
  /** Uitgevoerd min gepland, alleen over doorgegeven klussen met een bekend plan. */
  verschil: number | null;
  akkoord: number | null;
  nietDoorgegeven: number;
  minder: number;
  extra: number;
  open: number;
  afgewezen: number;
  /** Aantal doorgegeven klussen waarvan het geplande aantal niet bekend is. */
  geplandOnbekend: number;
  klussen: TypeKlus[];
}

export type LetOpSoort = "niet_doorgegeven" | "onbekend" | "blok" | "verwijderd";
export interface LetOp { soort: LetOpSoort; klus: WeekKlus; telWeek?: number }

export interface Weekproductie {
  weekStart: string;
  weekEind: string;
  weekNummer: number;
  klussen: WeekKlus[];
  klussenTotaal: number;
  klussenDoorgegeven: number;
  gepland: number;
  /** null: in deze week is nog niets doorgegeven. */
  uitgevoerd: number | null;
  akkoord: number | null;
  open: number;
  afgewezen: number;
  /** Klussen waarvan het geplande aantal niet bekend is; die zitten niet in `gepland`. */
  onbekendeKlussen: number;
  regels: TypeRegel[];
  letOp: LetOp[];
}

/** Zelfde herkenning als bij het doorgeven (`blokStatus`): een bloktotaal met een leesbare periode. */
export const isBlokNotitie = (notitie: string | null | undefined) => leesStukwerkNotitie(notitie).blok !== null;
const blokSleutel = (r: WeekInvoer) => `${r.medewerker_id}|${r.project_id}|${(r.notitie ?? "").trim()}`;

/**
 * Welke periode moet er geladen zijn om elk blok dat de periode raakt compleet te hebben?
 */
export function blokBereik(rijen: { datum: string; notitie: string | null }[], van: string, tot: string): { van: string; tot: string } {
  let a = van, b = tot;
  for (const r of rijen) {
    const blok = leesStukwerkNotitie(r.notitie).blok;
    if (!blok) continue;
    const p = blokPeriode(blok, r.datum);
    if (p.van < a) a = p.van;
    if (p.tot > b) b = p.tot;
  }
  return { van: a, tot: b };
}

/** Aantal dat echt akkoord is: extra stuks tellen pas mee na goedgekeurd meerwerk én akkoord van kantoor. */
export function geldigAkkoord(r: MeldingRegel): number {
  if (!r.akkoord) return 0;
  let n = r.akkoord_aantal ?? akkoordAantal(r);
  if (r.uitgevoerd > r.gepland && r.meerwerk_status !== "goedgekeurd") n = Math.min(n, r.gepland);
  return Math.max(0, Math.min(n, r.uitgevoerd));
}

interface Samengesteld { klus: WeekKlus; bron: WeekInvoer; melding: Melding | null }

function stelKlussenSamen(invoer: WeekInvoer[]): Samengesteld[] {
  const uit: Samengesteld[] = [];
  const blokken = new Map<string, WeekInvoer[]>();
  const klus = (bron: WeekInvoer, melding: Melding | null, dagen: string[], blok: boolean): Samengesteld => {
    const verwijderd = !bron.planning_id;
    const plan = effectiefPlan(bron);
    const bijgewerkt = melding && Date.parse(melding.updated_at) - Date.parse(melding.doorgegeven_op) > 60_000 ? melding.updated_at : null;
    return {
      bron, melding,
      klus: {
        id: bron.planning_id ?? `melding:${melding?.id ?? bron.datum}`, planning_id: bron.planning_id, medewerker_id: bron.medewerker_id,
        datum: bron.datum, dagen, blok, locatie: bron.locatie, montage: verwijderd ? bron.activiteit : plan.montage ?? bron.activiteit,
        doorgegeven: !!melding, geplandBekend: !verwijderd && !plan.controleren, planningVerwijderd: verwijderd, bijgewerktOp: bijgewerkt,
      },
    };
  };
  for (const r of invoer) {
    if (!r.planning_id) { if (r.melding) uit.push(klus(r, r.melding, [r.datum], false)); continue; }
    if (isBlokNotitie(r.notitie)) blokken.set(blokSleutel(r), [...(blokken.get(blokSleutel(r)) ?? []), r]);
    else uit.push(klus(r, r.melding, [r.datum], false));
  }
  for (const rijen of blokken.values()) {
    const dagen = [...new Set(rijen.map((r) => r.datum))].sort();
    const laatste = rijen.filter((r) => r.datum === dagen[dagen.length - 1]).sort((a, b) => a.planning_id!.localeCompare(b.planning_id!));
    // Eén melding per blok: normaal op de laatste dag; is er later een dag bijgepland, dan telt de bestaande melding.
    const metMelding = rijen.filter((r) => r.melding).sort((a, b) => b.melding!.updated_at.localeCompare(a.melding!.updated_at));
    const bron = laatste.find((r) => r.melding) ?? laatste[0];
    const telt = bron.melding ?? metMelding[0]?.melding ?? null;
    uit.push(klus(bron, telt, dagen, true));
    // Een tweede melding binnen hetzelfde blok mag nooit wegvallen: die blijft als eigen klus zichtbaar.
    rijen.filter((r) => r.melding && r.melding.id !== telt?.id).forEach((r) => uit.push(klus(r, r.melding, [r.datum], false)));
  }
  return uit.sort((a, b) => a.klus.datum.localeCompare(b.klus.datum) || a.klus.id.localeCompare(b.klus.id));
}

function typeKlussen({ klus, bron, melding }: Samengesteld): TypeKlus[] {
  const plan = effectiefPlan(bron);
  const gepland = new Map(klus.geplandBekend ? plan.items.map((i) => [i.type, i] as const) : []);
  const regels = new Map((melding?.regels ?? []).map((r) => [r.type, r] as const));
  const open = !!melding && melding.extra_gemeld !== true;
  const uit: TypeKlus[] = [];
  for (const type of WEEK_TYPE_VOLGORDE) {
    const g = gepland.get(type);
    const r = regels.get(type);
    if (!g && !(r && (r.uitgevoerd > 0 || !klus.geplandBekend))) continue;
    const plannen = klus.geplandBekend ? g?.aantal ?? 0 : null;
    if (!melding) {
      uit.push({ klus, type, gepland: plannen, uitgevoerd: null, akkoord: 0, minder: 0, extra: 0, open: 0, afgewezen: 0, nietGepland: false, codes: g?.codes ?? [], status: "niet_doorgegeven", reden: null, gemeld: null, gemeldBij: null, meerwerk: "nvt", geplandBijDoorgeven: null });
      continue;
    }
    const gedaan = r?.uitgevoerd ?? 0;
    const akkoord = r ? geldigAkkoord(r) : 0;
    const heeftExtra = !!r && r.uitgevoerd > r.gepland;
    const afgewezen = r?.akkoord && heeftExtra && r.meerwerk_status === "afgewezen" ? gedaan - akkoord : 0;
    const extra = plannen === null ? 0 : Math.max(0, gedaan - plannen);
    uit.push({
      klus, type, gepland: plannen, uitgevoerd: gedaan, akkoord,
      minder: plannen === null ? 0 : Math.max(0, plannen - gedaan), extra,
      open: Math.max(0, gedaan - akkoord - afgewezen), afgewezen,
      nietGepland: klus.geplandBekend && !g, codes: g?.codes ?? [],
      status: heeftExtra && open ? "melding_open" : r?.akkoord ? "akkoord" : "niet_akkoord",
      reden: melding.reden_minder, gemeld: melding.extra_gemeld, gemeldBij: melding.gemeld_bij,
      meerwerk: r?.meerwerk_status ?? "nvt",
      geplandBijDoorgeven: plannen !== null && (r?.gepland_bij_doorgeven ?? 0) !== plannen ? r?.gepland_bij_doorgeven ?? 0 : null,
    });
  }
  return uit;
}

const som = <T,>(lijst: T[], f: (x: T) => number) => lijst.reduce((s, x) => s + f(x), 0);

/**
 * Telt de weekproductie van de meegegeven planningsregels (al gefilterd op de juiste monteur).
 * `invoer` moet elk blok dat de week raakt compleet bevatten.
 */
export function berekenWeekproductie(invoer: WeekInvoer[], weekStart: string): Weekproductie {
  const weekEind = weekEindVan(weekStart);
  const inWeek = (d: string) => d >= weekStart && d <= weekEind;
  const alle = stelKlussenSamen(invoer);
  const week = alle.filter((s) => inWeek(s.klus.datum));

  const perType = new Map<StukType, TypeKlus[]>();
  week.flatMap(typeKlussen).forEach((t) => perType.set(t.type, [...(perType.get(t.type) ?? []), t]));
  const regels: TypeRegel[] = WEEK_TYPE_VOLGORDE.filter((t) => perType.has(t)).map((type) => {
    const klussen = perType.get(type)!;
    const gemeld = klussen.filter((k) => k.uitgevoerd !== null);
    const vergelijkbaar = gemeld.filter((k) => k.gepland !== null);
    return {
      type, groep: TYPE_GROEP[type], klussen,
      gepland: som(klussen, (k) => k.gepland ?? 0),
      uitgevoerd: gemeld.length ? som(gemeld, (k) => k.uitgevoerd!) : null,
      verschil: vergelijkbaar.length ? som(vergelijkbaar, (k) => k.uitgevoerd! - k.gepland!) : null,
      akkoord: gemeld.length ? som(gemeld, (k) => k.akkoord) : null,
      nietDoorgegeven: som(klussen.filter((k) => k.uitgevoerd === null), (k) => k.gepland ?? 0),
      minder: som(klussen, (k) => k.minder), extra: som(klussen, (k) => k.extra),
      open: som(klussen, (k) => k.open), afgewezen: som(klussen, (k) => k.afgewezen),
      geplandOnbekend: gemeld.filter((k) => k.gepland === null).length,
    };
  });

  const letOp: LetOp[] = [];
  week.forEach(({ klus }) => {
    if (klus.planningVerwijderd) letOp.push({ soort: "verwijderd", klus });
    else if (!klus.geplandBekend) letOp.push({ soort: "onbekend", klus });
    else if (!klus.doorgegeven) letOp.push({ soort: "niet_doorgegeven", klus });
  });
  // Een blok dat in deze week loopt maar later eindigt, telt in de week van zijn laatste dag.
  alle.filter((s) => s.klus.blok && s.klus.datum > weekEind && s.klus.dagen.some(inWeek))
    .forEach(({ klus }) => letOp.push({ soort: "blok", klus, telWeek: weekNummerVan(klus.datum) }));

  const doorgegeven = week.filter((s) => s.klus.doorgegeven).length;
  return {
    weekStart, weekEind, weekNummer: weekNummerVan(weekStart),
    klussen: week.map((s) => s.klus), klussenTotaal: week.length, klussenDoorgegeven: doorgegeven,
    gepland: som(regels, (r) => r.gepland),
    uitgevoerd: doorgegeven ? som(regels, (r) => r.uitgevoerd ?? 0) : null, akkoord: doorgegeven ? som(regels, (r) => r.akkoord ?? 0) : null,
    open: som(regels, (r) => r.open), afgewezen: som(regels, (r) => r.afgewezen),
    onbekendeKlussen: week.filter((s) => !s.klus.geplandBekend).length,
    regels, letOp,
  };
}

// ---- Per klus, afgeleid van dezelfde telling ----

export type KlusStand = RegelStatus | "onbekend" | "verwijderd";
export interface KlusRegel {
  klus: WeekKlus;
  stand: KlusStand;
  /** null: het geplande aantal is niet bekend. */
  gepland: number | null;
  /** null: nog niet doorgegeven. */
  uitgevoerd: number | null;
  akkoord: number | null;
}

/**
 * Eén regel per klus van de week, in dezelfde volgorde en met dezelfde aantallen als de telling:
 * een blok is één klus op zijn laatste dag, twee klussen op hetzelfde adres blijven twee regels.
 */
export function klusRegels(wp: Weekproductie): KlusRegel[] {
  const perKlus = new Map<string, TypeKlus[]>();
  wp.regels.forEach((r) => r.klussen.forEach((t) => perKlus.set(t.klus.id, [...(perKlus.get(t.klus.id) ?? []), t])));
  return wp.klussen.map((klus) => {
    const types = perKlus.get(klus.id) ?? [];
    const stand: KlusStand = klus.planningVerwijderd ? "verwijderd"
      : !klus.doorgegeven ? (klus.geplandBekend ? "niet_doorgegeven" : "onbekend")
      : types.some((t) => t.status === "melding_open") ? "melding_open"
      : types.length > 0 && types.every((t) => t.status === "akkoord") ? "akkoord" : "niet_akkoord";
    return {
      klus, stand,
      gepland: klus.geplandBekend ? som(types, (t) => t.gepland ?? 0) : null,
      uitgevoerd: klus.doorgegeven ? som(types, (t) => t.uitgevoerd ?? 0) : null,
      akkoord: klus.doorgegeven ? som(types, (t) => t.akkoord) : null,
    };
  });
}

/** Aantal dagen in deze week waarop stukwerk is gepland, ook van een blok dat in een latere week meetelt. */
export function werkdagenInWeek(wp: Weekproductie): number {
  const dagen = new Set<string>();
  [...wp.klussen, ...wp.letOp.filter((l) => l.soort === "blok").map((l) => l.klus)]
    .forEach((k) => k.dagen.filter((d) => d >= wp.weekStart && d <= wp.weekEind).forEach((d) => dagen.add(d)));
  return dagen.size;
}

/** "Gepland 6 · uitgevoerd 5 · akkoord 0" */
export function klusAantallen(r: KlusRegel): string {
  const plan = r.gepland === null ? "Gepland aantal niet bekend" : `Gepland ${r.gepland}`;
  return r.uitgevoerd === null ? `${plan} · nog niet doorgegeven` : `${plan} · uitgevoerd ${r.uitgevoerd} · akkoord ${r.akkoord ?? 0}`;
}

// ---- Teksten die beide schermen delen ----

const dagKort = (d: string) => format(parseISO(d), "EEEEEE d MMM", { locale: nl }).replace(/\./g, "");

/** "wo 27 jan" of "Blok wo 24 feb – vr 26 feb (3 dagen)". */
export function klusWanneer(k: Pick<WeekKlus, "datum" | "dagen" | "blok">): string {
  if (!k.blok || k.dagen.length < 2) return dagKort(k.datum);
  return `Blok ${dagKort(k.dagen[0])} – ${dagKort(k.dagen[k.dagen.length - 1])} (${k.dagen.length} dagen)`;
}

export const fmtVerschil = (n: number | null) => (n === null ? "–" : n === 0 ? "0" : `${n > 0 ? "+" : "−"}${Math.abs(n)}`);
export const fmtAantal = (n: number | null) => (n === null ? "–" : String(n));

/** "6 nog niet doorgegeven · 1 minder · 1 extra · 4 nog niet akkoord" */
export function regelToelichting(r: TypeRegel): string {
  const delen = [
    r.nietDoorgegeven ? `${r.nietDoorgegeven} nog niet doorgegeven` : "",
    r.minder ? `${r.minder} minder` : "",
    r.extra ? `${r.extra} extra` : "",
    r.open ? `${r.open} nog niet akkoord` : "",
    r.afgewezen ? `${r.afgewezen} extra afgewezen` : "",
    r.geplandOnbekend ? "gepland aantal niet bekend" : "",
  ].filter(Boolean);
  if (delen.length) return delen.join(" · ");
  return r.uitgevoerd !== null ? "Volgens planning, akkoord" : "";
}

export function letOpTekst(l: LetOp): string {
  const k = l.klus;
  const waar = [klusWanneer(k), k.locatie, k.montage].filter(Boolean).join(" · ");
  if (l.soort === "blok") return `${k.locatie ?? k.montage ?? "Blok"}: ${klusWanneer(k)} telt mee in week ${l.telWeek}.`;
  if (l.soort === "onbekend") return `${waar}: het plan bevat geen aantal. Kantoor vult het aan.`;
  if (l.soort === "verwijderd") return `${waar}: de planning is verwijderd, het geplande aantal is niet meer bekend.`;
  return waar;
}

/** Het eerste type waar iets mee is (afwijking of nog niet akkoord), anders het eerste type. */
export function eersteAandachtType(wp: Weekproductie): StukType | null {
  return (wp.regels.find((r) => r.minder || r.extra || r.open) ?? wp.regels[0])?.type ?? null;
}
