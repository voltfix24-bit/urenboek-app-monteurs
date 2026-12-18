// Leest geplande stuks, mofcodes en overig werk uit de notitie van een Planner-cel.
// Zuivere functies: geen IO. Verzint nooit aantallen; bij twijfel gaat de klus naar "controleren".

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

export const typeNaam = (t: StukType, n = 1) => (n === 1 ? STUK_TYPES[t].enkel : STUK_TYPES[t].meer);
export const aantalMetNaam = (t: StukType, n: number) => `${n} ${typeNaam(t, n)}`;

export interface GeplandItem { type: StukType; aantal: number; codes: string[] }
export interface BlokInfo { van: string; tot: string; dagen: number | null } // van/tot als "dd-mm"
export interface StukwerkPlan {
  montage: string | null;
  items: GeplandItem[];
  overig: string[];
  controleren: boolean;
  controleReden: string | null;
  blok: BlokInfo | null;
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
const STUK_RE = new RegExp(`(?<![\\w+])(\\d{1,3})\\s*(?:x\\s*)?(${TYPE_PATROON.map(([, p]) => p).join("|")})(?![\\w-])`, "gi");
const CODE_PREFIX: Record<string, StukType> = { TEM: "TEM", TAM: "TAM", EM: "EM", VM: "VM", AM: "AM" };
const TWIJFEL: [RegExp, string][] = [
  [/niet\s+nogmaals\s+optellen/i, "niet nogmaals optellen"],
  [/richting\s+niet\s+bevestigd/i, "richting niet bevestigd"],
];

function typeVan(tekst: string): StukType {
  const t = tekst.toLowerCase();
  return TYPE_PATROON.find(([, p]) => new RegExp(`^${p}$`, "i").test(t))![0];
}

function leesCodes(notitie: string): Map<StukType, string[]> {
  const uit = new Map<StukType, string[]>();
  const m = notitie.match(/Mofcodes:\s*([^\n|]*)/i);
  if (!m) return uit;
  for (const deel of m[1].split(/\s+-\s+|[,;]/)) {
    const c = deel.trim().match(/^(TEM|TAM|EM|VM|AM)\s*0*(\d{1,4})$/i);
    if (!c) continue;
    const type = CODE_PREFIX[c[1].toUpperCase()];
    const code = `${c[1].toUpperCase()} ${c[2].padStart(3, "0")}`;
    uit.set(type, [...(uit.get(type) ?? []), code]);
  }
  return uit;
}

export function leesStukwerkNotitie(notitie: string | null | undefined): StukwerkPlan {
  const leeg: StukwerkPlan = { montage: null, items: [], overig: [], controleren: true, controleReden: "Geen aantal in de notitie", blok: null };
  const regels = (notitie ?? "").split(/\r?\n/).map((r) => r.trim()).filter(Boolean);
  if (!regels.length) return leeg;

  const eerste = regels[0];
  const streep = eerste.indexOf("|");
  const montage = streep >= 0 ? eerste.slice(0, streep).trim() || null : null;
  let rest = (streep >= 0 ? eerste.slice(streep + 1) : eerste).trim();

  let blok: BlokInfo | null = null;
  const b = rest.match(/^Bloktotaal\s*\(([^)]*)\)\s*:?\s*(.*)$/i);
  if (b) {
    const periode = b[1].match(/(\d{2}-\d{2})\s*t\/m\s*(\d{2}-\d{2})/i);
    const dagen = b[1].match(/(\d+)\s+geplande\s+dagen/i);
    if (periode) blok = { van: periode[1], tot: periode[2], dagen: dagen ? Number(dagen[1]) : null };
    rest = b[2].trim();
  }

  const telling = new Map<StukType, number>();
  const zonderStuks = rest.replace(STUK_RE, (_m, n: string, naam: string) => {
    const type = typeVan(naam);
    telling.set(type, (telling.get(type) ?? 0) + Number(n));
    return " ; ";
  });

  // Wat overblijft is overig werk (telt niet) of iets dat we niet zeker kunnen lezen.
  const overig: string[] = [];
  let reden: string | null = null;
  for (const [re, uitleg] of TWIJFEL) if (re.test(rest)) reden = reden ?? `Notitie zegt: ${uitleg}`;
  for (const stuk of zonderStuks.split(/;|\/|,|\s\+\s|\s+en\s+/i)) {
    const t = stuk.replace(/^\s*(ook|en|plus|incl\.?|inclusief)\b[:\s]*/i, "").replace(/[.:\s]+$/, "").trim();
    if (!t) continue;
    if (/\d/.test(t) || /mof|sluiting/i.test(t) || /^\+/.test(t)) reden = reden ?? `Niet zeker te lezen: "${t}"`;
    else overig.push(t.charAt(0).toUpperCase() + t.slice(1));
  }
  if (b && !blok) reden = reden ?? "Periode van het bloktotaal ontbreekt";
  if (!telling.size) reden = reden ?? "Geen aantal in de notitie";

  if (reden) return { montage, items: [], overig, controleren: true, controleReden: reden, blok };

  const codes = leesCodes(regels.join("\n"));
  const items = STUK_TYPE_VOLGORDE.filter((t) => telling.has(t)).map((t) => ({ type: t, aantal: telling.get(t)!, codes: codes.get(t) ?? [] }));
  return { montage, items, overig, controleren: false, controleReden: null, blok };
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
