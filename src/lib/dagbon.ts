/**
 * Mijn dagbon — proef Circet stukwerk, 20 en 21 januari 2027.
 *
 * ALLEEN testgegevens en pure functies: dit bestand leest of schrijft niets
 * (geen backend, geen opslag, geen planning/uren/tarieven/orders).
 * Zie docs/dagbon-proef.md voor wat nodig is vóór een echte koppeling.
 */

export type Spanning = "LS" | "MS";
export type Methode = "koud" | "warm";

/** Eén telbare regel. `id` is de vaste regel-identiteit: indienen en goedkeuren zijn hierop idempotent. */
export interface DagbonRegel {
  id: string;
  /** Post waaronder de regel valt, bv. "TEM-moffen". */
  post: string;
  /** Stukcode uit de bron, bv. "TEM 011"; null als de bron alleen een aantal noemt. */
  code: string | null;
  gepland: number;
}

/** Afhankelijkheid van een verantwoordelijke partij (bv. schakelen). Nooit een toewijzing of bevoegdheid. */
export interface Afhankelijkheid {
  partij: string;
  omschrijving: string;
  bevestigd: boolean;
}

export interface DagbonKaart {
  id: string;
  datum: string;
  opdrachtgever: "Circet";
  locatie: string;
  spanning: Spanning;
  methode: Methode;
  regels: DagbonRegel[];
  /** In de bron genoemd, maar geen telbaar stuk: tonen als "te controleren". */
  teControleren: string[];
  afhankelijkheid?: Afhankelijkheid;
}

/** Blok over meerdere dagen waarvan alleen het totaal bekend is. */
export interface MeerdaagsBlok {
  id: string;
  van: string;
  tot: string;
  locatie: string;
  post: string;
  totaal: number;
}

export const PROEF_DAGEN = ["2027-01-20", "2027-01-21"] as const;
export type ProefDag = (typeof PROEF_DAGEN)[number];

const tem = (code: string): DagbonRegel => ({ id: `2027-01-21:zijde-374:tem-mof:${code}`, post: "TEM-moffen", code: `TEM ${code}`, gepland: 1 });

/** De drie kaarten uit de bron. Geen toewijzingen, geen uren, geen tarieven. */
export const PROEF_KAARTEN: DagbonKaart[] = [
  {
    id: "2027-01-20:zijde-374", datum: "2027-01-20", opdrachtgever: "Circet", locatie: "Zijde 374",
    spanning: "MS", methode: "koud",
    regels: [{ id: "2027-01-20:zijde-374:ms-eindsluiting", post: "MS-eindsluitingen", code: null, gepland: 2 }],
    teControleren: ["Aarding"],
  },
  {
    id: "2027-01-21:zijde-374", datum: "2027-01-21", opdrachtgever: "Circet", locatie: "Zijde 374",
    spanning: "LS", methode: "koud",
    regels: [
      ...["011", "007", "013", "005", "002", "009"].map(tem),
      { id: "2027-01-21:zijde-374:ls-eindsluiting", post: "LS-eindsluitingen", code: null, gepland: 6 },
    ],
    teControleren: [],
  },
  {
    id: "2027-01-21:watertoren", datum: "2027-01-21", opdrachtgever: "Circet", locatie: "Watertoren",
    spanning: "LS", methode: "koud",
    regels: [{ id: "2027-01-21:watertoren:ls-eindmof:EM 026", post: "LS-eindmof", code: "EM 026", gepland: 1 }],
    teControleren: [],
  },
];

/** Fictieve testfixture, los van de drie kaarten: bewijst dat een blok niet over dagen wordt verdeeld. */
export const TEST_MEERDAAGS_BLOK: MeerdaagsBlok = {
  id: "testfixture:meerdaags-blok", van: "2027-01-20", tot: "2027-01-21",
  locatie: "Testlocatie (fictief)", post: "Testpost (fictief)", totaal: 10,
};

export const WERKTYPE_LABEL = (k: Pick<DagbonKaart, "spanning" | "methode">) => `${k.spanning} · ${k.methode}`;

export function kaartenVoorDag(datum: string, kaarten: DagbonKaart[] = PROEF_KAARTEN): DagbonKaart[] {
  return kaarten.filter((k) => k.datum === datum);
}

export interface PostGroep { post: string; gepland: number; regels: DagbonRegel[] }

/** Regels per post, in bronvolgorde, met het geplande aantal per post. */
export function groepeerPerPost(kaart: DagbonKaart): PostGroep[] {
  const groepen: PostGroep[] = [];
  for (const r of kaart.regels) {
    let g = groepen.find((x) => x.post === r.post);
    if (!g) groepen.push((g = { post: r.post, gepland: 0, regels: [] }));
    g.gepland += r.gepland;
    g.regels.push(r);
  }
  return groepen;
}

export const regelLabel = (r: DagbonRegel) => r.code ?? r.post;

/** Alleen een door de verantwoordelijke partij bevestigde afhankelijkheid wordt getoond. */
export function zichtbareAfhankelijkheid(kaart: DagbonKaart): Afhankelijkheid | null {
  return kaart.afhankelijkheid?.bevestigd ? kaart.afhankelijkheid : null;
}

// ── Meerdaagse blokken: nooit verdelen, nooit dubbel tellen ─────────────────

export const blokRaaktDag = (blok: MeerdaagsBlok, datum: string) => blok.van <= datum && datum <= blok.tot;

/** Gepland op één dag: alleen kaartregels. Een blok heeft géén dagaantal en telt hier dus niet mee. */
export function geplandOpDag(datum: string, kaarten: DagbonKaart[] = PROEF_KAARTEN): number {
  return kaartenVoorDag(datum, kaarten).reduce((s, k) => s + k.regels.reduce((t, r) => t + r.gepland, 0), 0);
}

/** Dagaantal van een blok bestaat niet: alleen het bloktotaal is bekend. */
export function blokDagAantal(_blok: MeerdaagsBlok, _datum: string): null {
  return null;
}

/** Totaal over een periode: kaartregels per dag, plus elk geraakt blok precies één keer. */
export function geplandInPeriode(dagen: readonly string[], kaarten: DagbonKaart[], blokken: MeerdaagsBlok[]): number {
  const kaartTotaal = dagen.reduce((s, d) => s + geplandOpDag(d, kaarten), 0);
  const gezien = new Set<string>();
  let blokTotaal = 0;
  for (const b of blokken) {
    if (gezien.has(b.id) || !dagen.some((d) => blokRaaktDag(b, d))) continue;
    gezien.add(b.id);
    blokTotaal += b.totaal;
  }
  return kaartTotaal + blokTotaal;
}

// ── Invoer, indienen en goedkeuren (alleen in het geheugen) ─────────────────

export interface DagbonState {
  /** Wat er in het veld staat, per regel-id. Ontbreekt of "" = nog niet ingevuld. */
  invoer: Record<string, string>;
  /** Afwijkingsnotitie in het veld, per kaart-id. */
  notitie: Record<string, string>;
  /** Ingediend aantal per regel-id (één waarde per regel, nooit een lijst). */
  ingediend: Record<string, number>;
  ingediendeNotitie: Record<string, string>;
  /** Door kantoor goedgekeurd aantal per regel-id. */
  goedgekeurd: Record<string, number>;
}

export const LEGE_STATE: DagbonState = { invoer: {}, notitie: {}, ingediend: {}, ingediendeNotitie: {}, goedgekeurd: {} };

/** null = leeg (niet ingevuld), getal = geldig (0 mag), "ongeldig" = geen heel getal van 0 t/m 999. */
export function parseAantal(tekst: string | undefined): number | null | "ongeldig" {
  const t = (tekst ?? "").trim();
  if (t === "") return null;
  return /^\d{1,3}$/.test(t) ? Number(t) : "ongeldig";
}

export const zetInvoer = (s: DagbonState, regelId: string, tekst: string): DagbonState => ({ ...s, invoer: { ...s.invoer, [regelId]: tekst } });
export const zetNotitie = (s: DagbonState, kaartId: string, tekst: string): DagbonState => ({ ...s, notitie: { ...s.notitie, [kaartId]: tekst } });

export interface ActieResultaat { state: DagbonState; fout: string | null; gewijzigd: number }

/**
 * Dient de ingevulde regels van één kaart in. Lege regels blijven open.
 * Idempotent: dezelfde waarden nog eens indienen geeft exact dezelfde state terug.
 * Een gewijzigd aantal vervangt het vorige en laat een eerdere goedkeuring van die regel vervallen.
 */
export function dienIn(s: DagbonState, kaart: DagbonKaart): ActieResultaat {
  const nieuw: Record<string, number> = {};
  for (const r of kaart.regels) {
    const a = parseAantal(s.invoer[r.id]);
    if (a === "ongeldig") return { state: s, fout: `Vul bij ${regelLabel(r)} een heel getal van 0 t/m 999 in.`, gewijzigd: 0 };
    if (a !== null) nieuw[r.id] = a;
  }
  if (Object.keys(nieuw).length === 0) return { state: s, fout: "Vul minstens één aantal in (0 mag ook).", gewijzigd: 0 };

  const notitie = (s.notitie[kaart.id] ?? "").trim();
  const gewijzigdeIds = Object.keys(nieuw).filter((id) => s.ingediend[id] !== nieuw[id]);
  const notitieGewijzigd = (s.ingediendeNotitie[kaart.id] ?? "") !== notitie;
  if (gewijzigdeIds.length === 0 && !notitieGewijzigd) return { state: s, fout: null, gewijzigd: 0 };

  const goedgekeurd = { ...s.goedgekeurd };
  for (const id of gewijzigdeIds) delete goedgekeurd[id];
  return {
    state: { ...s, ingediend: { ...s.ingediend, ...nieuw }, ingediendeNotitie: { ...s.ingediendeNotitie, [kaart.id]: notitie }, goedgekeurd },
    fout: null,
    gewijzigd: gewijzigdeIds.length,
  };
}

/** Kantoor keurt de ingediende aantallen van één kaart goed. Idempotent; keurt nooit iets goed dat niet is ingediend. */
export function keurGoed(s: DagbonState, kaart: DagbonKaart): ActieResultaat {
  const ids = kaart.regels.map((r) => r.id).filter((id) => id in s.ingediend && s.goedgekeurd[id] !== s.ingediend[id]);
  if (ids.length === 0) {
    const ietsIngediend = kaart.regels.some((r) => r.id in s.ingediend);
    return { state: s, fout: ietsIngediend ? null : "Er is nog niets ingediend.", gewijzigd: 0 };
  }
  const goedgekeurd = { ...s.goedgekeurd };
  for (const id of ids) goedgekeurd[id] = s.ingediend[id];
  return { state: { ...s, goedgekeurd }, fout: null, gewijzigd: ids.length };
}

export type RegelStatus = "gepland" | "ingediend" | "goedgekeurd";

export function regelStatus(s: DagbonState, regelId: string): RegelStatus {
  if (regelId in s.goedgekeurd) return "goedgekeurd";
  if (regelId in s.ingediend) return "ingediend";
  return "gepland";
}

export interface Telling { gepland: number; ingediend: number; goedgekeurd: number; regelsIngediend: number; regelsGoedgekeurd: number }

export function telling(s: DagbonState, kaart: DagbonKaart): Telling {
  const t: Telling = { gepland: 0, ingediend: 0, goedgekeurd: 0, regelsIngediend: 0, regelsGoedgekeurd: 0 };
  for (const r of kaart.regels) {
    t.gepland += r.gepland;
    if (r.id in s.ingediend) { t.ingediend += s.ingediend[r.id]; t.regelsIngediend++; }
    if (r.id in s.goedgekeurd) { t.goedgekeurd += s.goedgekeurd[r.id]; t.regelsGoedgekeurd++; }
  }
  return t;
}

/**
 * Er is in deze proef géén afgesproken inkooptarief. Een stuk is pas orderklaar als het
 * goedgekeurd is én een afgesproken tarief heeft; er wordt hier nooit een prijs berekend of geraden.
 */
export const AFGESPROKEN_TARIEF: number | null = null;

export function isOrderklaar(status: RegelStatus, tarief: number | null = AFGESPROKEN_TARIEF): boolean {
  return status === "goedgekeurd" && tarief !== null;
}
