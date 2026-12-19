// Leest geplande stuks, mofcodes en overige werkzaamheden uit de notitie van een Planner-cel.
// Zuivere functies: geen IO. Verzint nooit aantallen en leidt geen stuks af uit codes; bij twijfel gaat de klus naar "controleren".
// De notitie zelf wordt nooit aangepast: alles hier is alleen lezen.

export type StukType = "TEM" | "EM" | "VM" | "AM" | "TAM" | "ESL" | "ESM" | "VMM";

export const STUK_TYPES: Record<StukType, { enkel: string; meer: string }> = {
  TEM: { enkel: "TEM-mof", meer: "TEM-moffen" },
  EM: { enkel: "LS-eindmof", meer: "LS-eindmoffen" },
  VM: { enkel: "LS-verbindingsmof", meer: "LS-verbindingsmoffen" },
  AM: { enkel: "LS-aftakmof", meer: "LS-aftakmoffen" },
  TAM: { enkel: "TAM-mof", meer: "TAM-moffen" },
  ESL: { enkel: "LS-eindsluiting", meer: "LS-eindsluitingen" },
  ESM: { enkel: "MS-eindsluiting", meer: "MS-eindsluitingen" },
  VMM: { enkel: "MS-verbindingsmof", meer: "MS-verbindingsmoffen" },
};
export const STUK_TYPE_VOLGORDE = Object.keys(STUK_TYPES) as StukType[];
/** Typen waarbij een mofcode hoort (voorvoegsel van de code is het type). */
export const CODE_TYPES: StukType[] = ["EM", "VM", "AM", "TAM", "TEM"];

export const typeNaam = (t: StukType, n = 1) => (n === 1 ? STUK_TYPES[t].enkel : STUK_TYPES[t].meer);
export const aantalMetNaam = (t: StukType, n: number) => `${n} ${typeNaam(t, n)}`;

export interface GeplandItem { type: StukType; aantal: number; codes: string[]; /** Kabelreferenties die in de notitie bij dit type staan. */ referenties?: string[] }
export interface BlokInfo { van: string; tot: string; dagen: number | null } // van/tot als "dd-mm"
export interface StukwerkPlan {
  montage: string | null;
  items: GeplandItem[];
  /** Overige werkzaamheden voor de monteur (geen van de acht typen), zonder interne opmerkingen. */
  overig: string[];
  controleren: boolean;
  controleReden: string | null;
  blok: BlokInfo | null;
  /** Alle mofcodes uit de notitie per type, ook als het aantal niet zeker is of het type niet gepland staat. */
  codes: Partial<Record<StukType, string[]>>;
  /** Opmerkingen die alleen voor kantoor bedoeld zijn (bron, tellen, dubbele registratie). */
  intern: string[];
}

const TYPE_PATROON: [StukType, string][] = [
  ["TEM", "TEM-mof(?:fen)?"],
  ["TAM", "TAM-mof(?:fen)?"],
  ["ESL", "LS-eindsluiting(?:en)?"],
  ["ESM", "MS-eindsluiting(?:en)?"],
  ["VM", "LS-verbindingsmof(?:fen)?"],
  ["VMM", "MS-verbindingsmof(?:fen)?"],
  ["AM", "LS-aftakmof(?:fen)?"],
  ["EM", "LS-eindmof(?:fen)?"],
];
const TYPES = TYPE_PATROON.map(([, p]) => p).join("|");
/** Precies één stuk: "2 LS-eindmoffen", eventueel met één mofcode of kabelreferentie tussen haakjes. */
const STUK_PRECIES = new RegExp(`^(\\d{1,3})\\s*(?:x\\s*)?(${TYPES})(?:\\s*\\(([^()]*)\\))?$`, "i");
/** Een stuk midden in vrije tekst (zoals voorheen): wat overblijft moet daarna nog leesbaar zijn. */
const STUK_IN_TEKST = new RegExp(`(?<![\\w+])(\\d{1,3})\\s*(?:x\\s*)?(${TYPES})(?![\\w-])`, "gi");
const CODE_RE = /^(TEM|TAM|EM|VM|AM)\s*0*(\d{1,4})$/i;
/** Kabelreferentie: hoofdletters en cijfers door elkaar, zoals 00AQB383. Zegt niets over het aantal. */
const REFERENTIE_RE = /^(?=[0-9A-Z]*[A-Z])(?=[0-9A-Z]*\d)[0-9A-Z]{6,12}$/;
const BLOK_RE = /^Bloktotaal\s*\(([^)]*)\)\s*:?\s*(.*)$/i;

/** Uitdrukkelijke twijfel in de notitie of de bronnotitie: altijd naar controleren. */
const TWIJFEL: [RegExp, string][] = [
  [/niet\s+nogmaals\s+optellen/i, "niet nogmaals optellen"],
  [/richting\s+niet\s+bevestigd/i, "richting niet bevestigd"],
  [/aantal\s+niet\s+expliciet/i, "aantal niet expliciet"],
  [/\+\s*\d+[’'"‘]?\s+zonder\s+type/i, "een aantal zonder type"],
  [/bron(?:blok|regel|notitie)?\s+noemt\s+ook\s+\d/i, "de bron noemt nog een aantal dat niet is meegeteld"],
];
/** Deze ene, gecontroleerde vorm gaat over een demontagenummer dat ook elders staat: alleen voor kantoor, geen twijfel over stuks. */
const DUPLICAAT: RegExp[] = [
  /^code\s+\d{4,8}\s+staat\s+ook\s+bij\s+[^:;]+:\s*niet\s+dubbel\s+tellen$/i,
  /^gedeelde\s+referentie\s+met\s+.+\s+niet\s+dubbel\s+registreren$/i,
];
const TEL_TWIJFEL = /niet\s+dubbel|niet\s+meegeteld|niet\s+(?:nogmaals\s+)?(?:op|mee)?tellen/i;
/** Een vraagteken of een woord van twijfel bij de aantallen: nooit doorlaten. */
const ONZEKER = /\?|\bonzeker|\bonduidelijk|\btwijfel/i;
const INTERN = /\bbron(?:regel|blok|notitie)?\b|dagverdeling|\b(?:op|mee)?tellen\b|meegeteld|dubbel/i;

type TaakSoort = "kabel" | "demontage" | "kast" | "aarding" | "inschakelen" | "oplaadpaal" | "vrij";
interface Taak { soort: TaakSoort; tekst: string }

const hoofdletter = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const EEN = /^(?:een|één|eén)$/i;

/** Bekende overige werkzaamheden, elk met een eigen precies patroon. Geeft de tekst voor de monteur terug. */
function leesTaak(t: string): Taak | null {
  let m: RegExpMatchArray | null;
  if ((m = t.match(/^(?:gepland\s+)?(kabel\s+omklappen(?:\s+over\s+[a-zé\d\s]+?\s+meter|\s*\(\s*\d{1,4}\s*m\s*\))?)$/i))) return { soort: "kabel", tekst: hoofdletter(m[1]) };
  if (/^(?:(?:\d{1,3}|een|één|eén|twee|drie|vier|vijf|zes)\s+)?(?:bestaande\s+)?(?:(?:LS|MS)-)?(?:eindsluiting(?:en)?|kabelafwerking(?:en)?)(?:\s+\d{4,8})?\s+demonteren$/i.test(t)) return { soort: "demontage", tekst: hoofdletter(t) };
  if (/^(?:(?:LS|MS)-)?kast\s+verwijderen$/i.test(t)) return { soort: "kast", tekst: hoofdletter(t) };
  if (/^aarding\s+slaan$/i.test(t)) return { soort: "aarding", tekst: "Aarding slaan" };
  if (/^(?:inschakelen(?:\s+(?:volgens|in)\s+bron(?:blok)?)?|bron(?:blok)?\s+noemt\s+ook\s+inschakelen)$/i.test(t)) return { soort: "inschakelen", tekst: "Inschakelen" };
  if ((m = t.match(/^(\d{1,3}|een|één|eén)\s+oplaadpa(?:al|len)(?:\s+volgens\s+bron)?$/i))) {
    const n = EEN.test(m[1]) ? 1 : Number(m[1]);
    return { soort: "oplaadpaal", tekst: `${n} ${n === 1 ? "oplaadpaal" : "oplaadpalen"}` };
  }
  return null;
}

/** Splitst op een scheidingsteken, maar nooit binnen haakjes. `re` moet de y-vlag hebben. */
function splits(tekst: string, re: RegExp): string[] {
  const uit: string[] = [];
  let diepte = 0, start = 0;
  for (let i = 0; i < tekst.length; i++) {
    const c = tekst[i];
    if (c === "(") { diepte++; continue; }
    if (c === ")") { diepte = Math.max(0, diepte - 1); continue; }
    if (diepte > 0) continue;
    re.lastIndex = i;
    const m = re.exec(tekst);
    if (m && m[0].length) { uit.push(tekst.slice(start, i)); start = i + m[0].length; i = start - 1; }
  }
  uit.push(tekst.slice(start));
  return uit;
}
const DEEL = /\s*\/\s*/y;
const ZIN = /(?:;|\.\s+(?=[A-ZÀ-Ý]))\s*/y;
const FRAGMENT = /(?:,\s*|\s+en\s+|\s\+\s)/y;
const schoon = (t: string) => t.replace(/^\s*(ook|en|plus|incl\.?|inclusief)\b[:\s]*/i, "").replace(/[.:\s]+$/, "").trim();

function typeVan(tekst: string): StukType {
  return TYPE_PATROON.find(([, p]) => new RegExp(`^${p}$`, "i").test(tekst))![0];
}
const codeTekst = (m: RegExpMatchArray) => `${m[1].toUpperCase()} ${m[2].padStart(3, "0")}`;
const voegToe = <K,>(map: Map<K, string[]>, k: K, v: string) => { const l = map.get(k) ?? []; if (!l.includes(v)) map.set(k, [...l, v]); };

function leesPeriode(tekst: string): BlokInfo | null {
  const periode = tekst.match(/(\d{2}-\d{2})\s*t\/m\s*(\d{2}-\d{2})/i);
  const dagen = tekst.match(/(\d+)\s+geplande\s+dagen/i);
  return periode ? { van: periode[1], tot: periode[2], dagen: dagen ? Number(dagen[1]) : null } : null;
}
const zelfdePeriode = (a: BlokInfo | null, b: BlokInfo | null) => !!a && !!b && a.van === b.van && a.tot === b.tot && a.dagen === b.dagen;

interface Gelezen {
  telling: Map<StukType, number>; taken: Taak[]; intern: string[];
  codes: Map<StukType, string[]>; referenties: Map<StukType, string[]>;
  blok: BlokInfo | null; dubbelBlok: boolean; duplicaat: boolean; reden: string | null;
}

/** Leest één regel tekst (de notitie zelf of de bronnotitie). */
function leesRegel(tekst: string): Gelezen {
  const g: Gelezen = { telling: new Map(), taken: [], intern: [], codes: new Map(), referenties: new Map(), blok: null, dubbelBlok: false, duplicaat: false, reden: null };
  const twijfel = (r: string) => { g.reden = g.reden ?? r; };
  const tel = (type: StukType, n: number) => g.telling.set(type, (g.telling.get(type) ?? 0) + n);
  const taak = (t: Taak) => { if (!g.taken.some((x) => x.tekst === t.tekst)) g.taken.push(t); };

  /** Vrije tekst: interne opmerking, overige werkzaamheid, of niet zeker te lezen. */
  const vrij = (ruw: string, naStuk = false) => {
    const t = schoon(ruw);
    if (!t) return;
    const alleenKantoor = () => { if (!g.intern.includes(hoofdletter(t))) g.intern.push(hoofdletter(t)); };
    if (DUPLICAAT.some((re) => re.test(t))) { g.duplicaat = true; return alleenKantoor(); }
    // Twijfel en alles wat niet zeker te lezen is, gaat naar kantoor en nooit als taak naar de monteur.
    if (TEL_TWIJFEL.test(t) || ONZEKER.test(t) || TWIJFEL.some(([re]) => re.test(t))) { alleenKantoor(); return twijfel(`Notitie zegt: "${t}"`); }
    if (/\d/.test(t) || /mof|sluiting/i.test(t) || /^\+/.test(t) || (naStuk && /[()]/.test(t))) { alleenKantoor(); return twijfel(`Niet zeker te lezen: "${t}"`); }
    if (INTERN.test(t)) return alleenKantoor();
    taak({ soort: "vrij", tekst: hoofdletter(t) });
  };

  /** Eén fragment dat precies een stuk, een bekende werkzaamheid of de duplicaatnotitie is; anders false. */
  const bekend = (t: string, pasToe: boolean): boolean => {
    const s = t.match(STUK_PRECIES);
    if (s) {
      if (!pasToe) return true;
      const type = typeVan(s[2]);
      tel(type, Number(s[1]));
      const haak = s[3]?.trim();
      if (haak !== undefined) {
        const code = haak.match(CODE_RE);
        if (code && code[1].toUpperCase() === type) voegToe(g.codes, type, codeTekst(code));
        else if (REFERENTIE_RE.test(haak)) voegToe(g.referenties, type, haak);
        else twijfel(`Niet zeker te lezen: "${t}"`);
      }
      return true;
    }
    const werk = leesTaak(t);
    if (werk) { if (pasToe) taak(werk); return true; }
    if (DUPLICAAT.some((re) => re.test(t))) { if (pasToe) vrij(t); return true; }
    return false;
  };

  /** Zoals voorheen: stuks midden in een stuk tekst tellen mee als de rest leesbaar is. */
  const los = (t: string) => {
    let gevonden = false;
    const rest = t.replace(STUK_IN_TEKST, (_m, n: string, naam: string) => { gevonden = true; tel(typeVan(naam), Number(n)); return " , "; });
    if (!gevonden) return vrij(t);
    splits(rest, FRAGMENT).forEach((f) => vrij(f, true));
  };

  const delen = splits(tekst, DEEL).map((d) => d.trim()).filter(Boolean).map((d) => {
    const b = d.match(BLOK_RE);
    return b ? { heeftBlok: true, blok: leesPeriode(b[1]), tekst: b[2].trim() } : { heeftBlok: false, blok: null as BlokInfo | null, tekst: d };
  });
  const metBlok = delen.filter((d) => d.heeftBlok);
  if (metBlok.length === 1) {
    if (!delen[0].heeftBlok) twijfel("Het bloktotaal staat niet vooraan in de notitie");
    else if (!delen[0].blok) twijfel("Periode van het bloktotaal ontbreekt");
    g.blok = metBlok[0].blok;
  } else if (metBlok.length > 1) {
    // Twee aparte opdrachten binnen één periode: alleen bij precies twee regels, dezelfde periode en verschillende inhoud.
    g.dubbelBlok = true;
    g.blok = metBlok[0].blok;
    const norm = (t: string) => t.toLowerCase().replace(/\s+/g, " ");
    if (delen.length !== 2 || metBlok.length !== 2) twijfel("Meer dan twee regels bij een dubbel bloktotaal");
    else if (!metBlok[0].blok || !metBlok[1].blok) twijfel("Periode van het bloktotaal ontbreekt");
    else if (!zelfdePeriode(metBlok[0].blok, metBlok[1].blok)) twijfel("Twee bloktotalen met een verschillende periode");
    else if (norm(metBlok[0].tekst) === norm(metBlok[1].tekst)) twijfel("Twee keer dezelfde regel in het bloktotaal");
  }

  for (const deel of delen) {
    const voor = [...g.telling.values()].reduce((s, n) => s + n, 0);
    for (const zin of splits(deel.tekst, ZIN)) {
      const fragmenten = splits(zin, FRAGMENT).map(schoon).filter(Boolean);
      if (fragmenten.some((f) => bekend(f, false))) fragmenten.forEach((f) => { if (!bekend(f, true)) los(f); });
      else los(zin);
    }
    const na = [...g.telling.values()].reduce((s, n) => s + n, 0);
    if (g.dubbelBlok && na === voor) twijfel("Een regel van het dubbele bloktotaal heeft geen aantal");
  }
  return g;
}

function leesCodes(regels: string[]): Map<StukType, string[]> {
  const uit = new Map<StukType, string[]>();
  for (const regel of regels) {
    const m = regel.match(/Mofcodes:\s*([^|]*)/i);
    if (!m) continue;
    for (const deel of m[1].split(/\s+-\s+|[,;]/)) {
      const c = deel.trim().match(CODE_RE);
      if (c) voegToe(uit, c[1].toUpperCase() as StukType, codeTekst(c));
    }
  }
  return uit;
}

const zelfdeTelling = (a: Map<StukType, number>, b: Map<StukType, number>) => STUK_TYPE_VOLGORDE.every((t) => (a.get(t) ?? 0) === (b.get(t) ?? 0));

/** Overige werkzaamheden uit de notitie en de bronnotitie: één keer per soort, met de meest precieze tekst. */
function voegTakenSamen(hoofd: Taak[], bron: Taak[]): string[] {
  const uit = hoofd.map((t) => ({ ...t }));
  for (const b of bron) {
    if (b.soort === "vrij") { if (!uit.some((t) => t.tekst === b.tekst)) uit.push({ ...b }); continue; }
    const zelfde = uit.filter((t) => t.soort === b.soort);
    if (!zelfde.length) uit.push({ ...b });
    else if (!zelfde.some((t) => t.tekst === b.tekst) && /\d/.test(b.tekst)) {
      const vaag = zelfde.find((t) => !/\d/.test(t.tekst));
      if (vaag) vaag.tekst = b.tekst; else uit.push({ ...b });
    }
  }
  return uit.map((t) => t.tekst);
}

export function leesStukwerkNotitie(notitie: string | null | undefined): StukwerkPlan {
  const leeg: StukwerkPlan = { montage: null, items: [], overig: [], controleren: true, controleReden: "Geen aantal in de notitie", blok: null, codes: {}, intern: [] };
  const regels = (notitie ?? "").split(/\r?\n/).map((r) => r.trim()).filter(Boolean);
  if (!regels.length) return leeg;

  const eerste = regels[0];
  const streep = eerste.indexOf("|");
  const montage = streep >= 0 ? eerste.slice(0, streep).trim() || null : null;
  const hoofdTekst = (streep >= 0 ? eerste.slice(streep + 1) : eerste).trim();
  // Vervolgregels: mofcodes, de bronnotitie (het origineel) of iets anders (alleen voor kantoor).
  const vervolg = regels.slice(1).map((r) => r.replace(/^(?:…|\.\.\.)\s*\|\s*/, "").trim());
  const bronTekst = vervolg.filter((r) => /^Bronnotitie:/i.test(r)).map((r) => r.replace(/^Bronnotitie:\s*/i, "")).join(" ; ");
  const anders = vervolg.filter((r) => !/^Bronnotitie:/i.test(r) && !/^Mofcodes:/i.test(r));

  const hoofd = leesRegel(hoofdTekst);
  const bron = bronTekst ? leesRegel(bronTekst) : null;
  const alles = [hoofdTekst, bronTekst, ...anders].join("\n");

  const codeMap = leesCodes(regels);
  for (const g of [hoofd, bron]) g?.codes.forEach((lijst, type) => lijst.forEach((c) => voegToe(codeMap, type, c)));
  const codes: StukwerkPlan["codes"] = {};
  STUK_TYPE_VOLGORDE.forEach((t) => { if (codeMap.get(t)?.length) codes[t] = codeMap.get(t)!; });
  const blok = hoofd.blok ?? bron?.blok ?? null;
  const overig = voegTakenSamen(hoofd.taken, bron?.taken ?? []);
  const intern = [...new Set([...hoofd.intern, ...(bron?.intern ?? []), ...anders])];

  let reden: string | null = null;
  const twijfel = (r: string | null | undefined) => { if (r) reden = reden ?? r; };
  for (const [re, uitleg] of TWIJFEL) if (re.test(alles)) twijfel(`Notitie zegt: ${uitleg}`);
  twijfel(hoofd.reden);
  twijfel(bron?.reden);
  if (/bloktotaal/i.test(alles) && !blok) twijfel("Periode van het bloktotaal ontbreekt");
  if (hoofd.blok && bron?.blok && !zelfdePeriode(hoofd.blok, bron.blok)) twijfel("De notitie en de bronnotitie noemen een verschillende periode");
  // Een losse regel die zelf ook stuks noemt, kan het aantal veranderen: niet stil negeren.
  if (anders.some((r) => new RegExp(STUK_IN_TEKST.source, "i").test(r))) twijfel("Een extra regel in de notitie noemt ook aantallen");
  if (!hoofd.telling.size) twijfel("Geen aantal in de notitie");
  if (bron && bron.telling.size && !zelfdeTelling(hoofd.telling, bron.telling)) twijfel("De notitie en de bronnotitie noemen verschillende aantallen");
  // De duplicaatnotitie mag alleen blijven staan als ze bij een demontage hoort.
  if ((hoofd.duplicaat || bron?.duplicaat) && ![...hoofd.taken, ...(bron?.taken ?? [])].some((t) => t.soort === "demontage")) twijfel("Niet zeker te lezen: opmerking over dubbel tellen zonder demontage");
  // Twee bloktotalen tellen alleen op als de unieke mofcodes per type precies aansluiten op de som.
  if ((hoofd.dubbelBlok || bron?.dubbelBlok) && !CODE_TYPES.every((t) => (hoofd.telling.get(t) ?? 0) === (codes[t]?.length ?? 0))) twijfel("Dubbel bloktotaal: de mofcodes sluiten niet aan op de aantallen");

  if (reden) return { montage, items: [], overig, controleren: true, controleReden: reden, blok, codes, intern };

  const items = STUK_TYPE_VOLGORDE.filter((t) => hoofd.telling.has(t)).map((t) => {
    const referenties = [...new Set([...(hoofd.referenties.get(t) ?? []), ...(bron?.referenties.get(t) ?? [])])];
    return { type: t, aantal: hoofd.telling.get(t)!, codes: codes[t] ?? [], ...(referenties.length ? { referenties } : {}) };
  });
  return { montage, items, overig, controleren: false, controleReden: null, blok, codes, intern };
}

/** Zet de dd-mm-periode van een bloktotaal om naar datums rond de geplande dag. */
export function blokPeriode(blok: BlokInfo, datum: string): { van: string; tot: string } {
  const jaar = Number(datum.slice(0, 4));
  const iso = (j: number, ddmm: string) => `${j}-${ddmm.slice(3, 5)}-${ddmm.slice(0, 2)}`;
  for (const j of [jaar, jaar - 1, jaar + 1]) {
    const van = iso(j, blok.van);
    const tot = iso(blok.tot.slice(3) < blok.van.slice(3) ? j + 1 : j, blok.tot);
    if (datum >= van && datum <= tot) return { van, tot };
  }
  return { van: iso(jaar, blok.van), tot: iso(jaar, blok.tot) };
}

export interface MofcodeSignaal { type: StukType; gepland: number; codes: string[]; tekst: string }

/**
 * Controlesignaal voor kantoor: waar het aantal mofcodes niet aansluit op het geplande aantal.
 * Alleen een signaal: het blokkeert niets, telt niets en verplaatst geen codes naar een ander type.
 */
export function mofcodeSignalen(plan: Pick<StukwerkPlan, "items" | "codes" | "controleren">): MofcodeSignaal[] {
  if (plan.controleren) return [];
  const gepland = new Map(plan.items.map((i) => [i.type, i.aantal]));
  const uit: MofcodeSignaal[] = [];
  for (const type of CODE_TYPES) {
    const n = gepland.get(type) ?? 0;
    const codes = plan.codes[type] ?? [];
    if (n === codes.length) continue;
    const tekst = n === 0 ? `${codes.length} ${type}-${codes.length === 1 ? "code" : "codes"} zonder geplande ${typeNaam(type)}`
      : codes.length === 0 ? `${aantalMetNaam(type, n)} zonder mofcode`
      : `${aantalMetNaam(type, n)} gepland, ${codes.length} ${type}-${codes.length === 1 ? "code" : "codes"}`;
    uit.push({ type, gepland: n, codes, tekst });
  }
  return uit;
}
