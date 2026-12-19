// Bestekregistratie stukwerk: zuivere regels, zonder IO en zonder bedragen in de code.
// Tarieven komen alleen uit de backend (manager) of uit de smalle, steeds opnieuw gecontroleerde monteurfuncties.
import { format, getISOWeek, getISOWeekYear, parseISO } from "date-fns";
import { nl } from "date-fns/locale";

export type Eenheid = "stuk" | "set" | "meter";
export interface Bestekcode { opdrachtgever_id: string; code: string; omschrijving: string; eenheid: Eenheid; uitleg: string | null; volgorde: number; actief: boolean }

export type MeerwerkStatus = "nvt" | "open" | "goedgekeurd" | "afgewezen";
export type RegelStatus = "gepland" | "ingevuld" | "goedgekeurd" | "afgewezen";
/** Een bestekregel bevat alleen aantallen; een bedrag of tarief hoort hier nooit bij. */
export interface BestekRegel {
  id: string; planning_id: string | null; medewerker_id: string; project_id: string; opdrachtgever_id: string; datum: string; code: string;
  locatie: string | null; specificatie: string; bron: "kantoor" | "monteur";
  /** null: door de monteur toegevoegde extra post. */
  gepland: number | null;
  /** null: nog niet ingevuld. */
  uitgevoerd: number | null;
  reden_minder: string | null; afwijking: string | null; meerwerk_gemeld: boolean | null; meerwerk_gemeld_bij: string | null;
  meerwerk_status: MeerwerkStatus; status: RegelStatus; goedgekeurd_aantal: number | null; correctie_toelichting: string | null; foto_pad: string | null;
}
export const BESTEK_KOLOMMEN = "id, planning_id, medewerker_id, project_id, opdrachtgever_id, datum, code, locatie, specificatie, bron, gepland, uitgevoerd, reden_minder, afwijking, meerwerk_gemeld, meerwerk_gemeld_bij, meerwerk_status, status, goedgekeurd_aantal, correctie_toelichting, foto_pad";

export type WeekstaatStatus = "ingediend" | "goedgekeurd" | "teruggezet";
export interface Weekstaat { id: string; medewerker_id: string; opdrachtgever_id: string; week_start: string; status: WeekstaatStatus; ingediend_op: string; beoordeeld_op: string | null; toelichting: string | null }

const EENHEID_NAAM: Record<Eenheid, [string, string]> = { stuk: ["stuk", "stuks"], set: ["set", "sets"], meter: ["meter", "meter"] };
export const eenheidTekst = (e: Eenheid, n: number) => EENHEID_NAAM[e][n === 1 ? 0 : 1];
export const aantalTekst = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace(".", ","));

/** Hele stuks en sets tot 999; meters met maximaal twee decimalen. Gelijk aan de controle op de server. */
export function aantalOk(eenheid: Eenheid, n: number): boolean {
  if (!Number.isFinite(n) || n < 0) return false;
  if (eenheid === "meter") return n <= 99999 && Math.abs(n * 100 - Math.round(n * 100)) < 1e-6;
  return n <= 999 && Number.isInteger(n);
}

/** Leest wat iemand typt ("12,5"); null bij leeg of ongeldig, zodat leeg nooit stilzwijgend nul wordt. */
export function leesAantal(tekst: string, eenheid: Eenheid): number | null {
  const t = tekst.trim().replace(",", ".");
  if (!/^\d{1,5}(\.\d{1,2})?$/.test(t)) return null;
  const n = Number(t);
  return aantalOk(eenheid, n) ? n : null;
}

export const isMeer = (r: Pick<BestekRegel, "gepland" | "uitgevoerd">) => r.uitgevoerd !== null && r.uitgevoerd > (r.gepland ?? 0);
const isMinder = (r: Pick<BestekRegel, "gepland" | "uitgevoerd">) => r.uitgevoerd !== null && r.gepland !== null && r.uitgevoerd < r.gepland;
export const isBeoordeeld = (r: Pick<BestekRegel, "status">) => r.status === "goedgekeurd" || r.status === "afgewezen";

/** Kantoor heeft iets besloten bij deze klus: de monteur kan niet meer wijzigen. */
export const klusAfgehandeld = (regels: Pick<BestekRegel, "status" | "meerwerk_status">[]) =>
  regels.some((r) => isBeoordeeld(r) || r.meerwerk_status === "goedgekeurd" || r.meerwerk_status === "afgewezen");

export const weekVergrendeld = (w: Pick<Weekstaat, "status"> | null | undefined) => !!w && w.status !== "teruggezet";

export type BestekKlusStatus = "invullen" | "ingevuld" | "melding_open" | "beoordeeld";
export function bestekKlusStatus(regels: BestekRegel[]): BestekKlusStatus {
  if (regels.some((r) => r.uitgevoerd === null)) return "invullen";
  if (regels.some((r) => isMeer(r) && r.meerwerk_gemeld !== true && r.meerwerk_status === "open")) return "melding_open";
  return regels.length > 0 && regels.every(isBeoordeeld) ? "beoordeeld" : "ingevuld";
}

export interface InvoerPost { id: string | null; code: string; eenheid: Eenheid; gepland: number | null; tekst: string; reden: string; afwijking: string; specificatie: string; fotoPad: string | null }
export interface KlusInvoer { posten: InvoerPost[]; gemeld: boolean | null; bijWie: string }

/** Alles wat nog ontbreekt voordat de klus kan worden opgeslagen; gelijk aan de regels op de server. */
export function invoerHints(i: KlusInvoer): string[] {
  const uit: string[] = [];
  const leeg = i.posten.filter((p) => leesAantal(p.tekst, p.eenheid) === null);
  if (leeg.length) uit.push(`Vul bij elke post een geldig aantal in, ook als het nul is (${leeg.map((p) => p.code).join(", ")}).`);
  const gelezen = i.posten.map((p) => ({ p, n: leesAantal(p.tekst, p.eenheid) })).filter((x) => x.n !== null) as { p: InvoerPost; n: number }[];
  if (gelezen.some((x) => x.p.id === null && x.n <= 0)) uit.push("Een extra post heeft een aantal groter dan nul. Haal de post anders weg.");
  const sleutels = i.posten.map((p) => `${p.code}|${p.specificatie.trim()}`);
  if (new Set(sleutels).size !== sleutels.length) uit.push("Een bestekcode staat dubbel. Tel de aantallen op of vul een specificatie in.");
  if (gelezen.some((x) => x.p.gepland !== null && x.n < x.p.gepland && !x.p.reden.trim())) uit.push("Vul bij elke post met minder werk kort de reden in.");
  const meer = gelezen.some((x) => x.n > (x.p.gepland ?? 0));
  if (meer && i.gemeld === null) uit.push("Geef aan of je het extra werk bij de uitvoerder hebt gemeld.");
  if (meer && i.gemeld && !i.bijWie.trim()) uit.push("Vul in bij wie je het extra werk hebt gemeld.");
  return uit;
}

/** De invoer in de vorm die de server verwacht. Roep alleen aan als `invoerHints` leeg is. */
export const naarServerRegels = (posten: InvoerPost[]) => posten.map((p) => ({
  ...(p.id ? { id: p.id } : { code: p.code, specificatie: p.specificatie.trim() }),
  uitgevoerd: String(leesAantal(p.tekst, p.eenheid)), reden_minder: p.reden.trim(), afwijking: p.afwijking.trim(), foto_pad: p.fotoPad ?? "",
}));

const AANSLUITING = ["B411010", "B411020"];
const LOSSE_MOF = ["B410010", "B410020", "B410030"];
const INVOEREN = ["B418010", "B418020"];
/** Waarschuwingen bij de combinatie van posten op één klus. Alleen signalen: ze blokkeren niets en beslissen niets over meerwerk. */
export function bestekSignalen(regels: Pick<BestekRegel, "code">[]): string[] {
  const codes = new Set(regels.map((r) => r.code));
  const heeft = (lijst: string[]) => lijst.some((c) => codes.has(c));
  const uit: string[] = [];
  if (heeft(AANSLUITING) && heeft(LOSSE_MOF)) uit.push("Bij het overzetten van een aansluiting zijn de eindmof en aftakmof inbegrepen. Controleer of de losse mof bij dezelfde aansluiting hoort; die telt dan niet apart.");
  if (codes.has("B418030") && !heeft(INVOEREN)) uit.push("Gat boren in fundering (B418030) is alleen aanvullend op kabel invoeren (B418010 of B418020).");
  if (codes.has("B418040") && heeft(INVOEREN)) uit.push("Ingraven als ring (B418040) is tijdelijk, voor als invoeren nog niet kan. Controleer of beide posten kloppen.");
  return uit;
}

/** Het aantal dat kantoor standaard goedkeurt: afgewezen meerwerk telt niet mee. */
export function standaardAkkoord(r: Pick<BestekRegel, "gepland" | "uitgevoerd" | "meerwerk_status">): number {
  if (r.uitgevoerd === null) return 0;
  return isMeer(r) && r.meerwerk_status === "afgewezen" ? r.gepland ?? 0 : r.uitgevoerd;
}
/** Goedkeuren kan pas na het meerwerkbesluit. */
export const magGoedkeuren = (r: BestekRegel) => r.uitgevoerd !== null && (!isMeer(r) || r.meerwerk_status === "goedgekeurd" || r.meerwerk_status === "afgewezen");
export const magMeerwerk = (r: BestekRegel) => isMeer(r) && r.meerwerk_gemeld === true && !isBeoordeeld(r);

export interface WeekVoortgang { posten: number; ingevuld: number; beoordeeld: number; klussen: number; klussenKlaar: number; kanIndienen: boolean; reden: string | null }
/** Voortgang van de weekstaat (ISO-week, ma t/m zo). Indienen kan pas als elke post een aantal heeft. */
export function weekVoortgang(regels: BestekRegel[], weekstaat: Pick<Weekstaat, "status"> | null | undefined): WeekVoortgang {
  const perKlus = new Map<string, BestekRegel[]>();
  regels.forEach((r) => { const k = r.planning_id ?? r.id; perKlus.set(k, [...(perKlus.get(k) ?? []), r]); });
  const ingevuld = regels.filter((r) => r.uitgevoerd !== null).length;
  const basis = { posten: regels.length, ingevuld, beoordeeld: regels.filter(isBeoordeeld).length, klussen: perKlus.size, klussenKlaar: [...perKlus.values()].filter((l) => l.every((r) => r.uitgevoerd !== null)).length };
  const reden = weekVergrendeld(weekstaat) ? (weekstaat!.status === "goedgekeurd" ? "Deze weekstaat is goedgekeurd." : "Deze weekstaat is ingediend.")
    : !regels.length ? "Er staan deze week geen bestekposten."
    : ingevuld < regels.length ? "Vul eerst alle geplande posten van deze week in."
    : regels.some((r) => isMeer(r) && r.meerwerk_gemeld !== true) ? "Meld eerst het extra werk bij de uitvoerder en vul bij de klus in bij wie." : null;
  return { ...basis, kanIndienen: reden === null, reden };
}

export const weekLabel = (weekStart: string) => `Week ${getISOWeek(parseISO(weekStart))} ${getISOWeekYear(parseISO(weekStart))}`;
const dagTekst = (d: string) => format(parseISO(d), "EEE d MMM yyyy", { locale: nl });

export interface TariefRij { regel_id: string; tarief: number | null; bedrag: number | null }
export interface ExportBron { regel: BestekRegel; project: string; omschrijving: string; eenheid: Eenheid }
export interface ExportDocument { titel: string; regels: string[]; kolommen: string[]; rijen: (string | number)[][]; totaal: (string | number)[] | null; metBedragen: boolean }

const KOLOMMEN = ["Datum", "Project / referentie", "Locatie", "Bestekcode", "Omschrijving", "Hoeveelheid", "Eenheid"];
/**
 * Bouwt een productie-overzicht. Zonder `bedragen` komen er geen tarief- of bedragkolommen in het document:
 * er is dan niets om te verbergen. Met `bedragen` wordt precies die ene prijssoort getoond.
 */
export function maakExport(kop: { titel: string; regels: string[] }, bron: ExportBron[], bedragen: TariefRij[] | null): ExportDocument {
  const perRegel = new Map((bedragen ?? []).map((b) => [b.regel_id, b]));
  // Productie komt nooit uit de planning. Een expliciete nul is wel ingevuld; null is nog open.
  const open = bron.filter(({ regel }) => regel.uitgevoerd === null).length;
  const aantal = (r: BestekRegel) => r.goedgekeurd_aantal ?? r.uitgevoerd ?? 0;
  const gesorteerd = bron.filter(({ regel }) => regel.uitgevoerd !== null).sort((a, b) => a.regel.datum.localeCompare(b.regel.datum) || a.regel.code.localeCompare(b.regel.code) || a.regel.id.localeCompare(b.regel.id));
  const rijen = gesorteerd.map(({ regel: r, project, omschrijving, eenheid }) => {
    const basis: (string | number)[] = [dagTekst(r.datum), project, r.locatie ?? "", r.code, r.specificatie ? `${omschrijving} (${r.specificatie})` : omschrijving, aantal(r), eenheidTekst(eenheid, aantal(r))];
    if (!bedragen) return basis;
    const b = perRegel.get(r.id);
    return [...basis, b?.tarief ?? "", b?.bedrag ?? ""];
  });
  const som = bedragen ? gesorteerd.reduce((s, x) => s + (perRegel.get(x.regel.id)?.bedrag ?? 0), 0) : 0;
  // Een post zonder tarief wordt nooit stilzwijgend nul: het document zegt hoeveel posten buiten het totaal vallen.
  const zonder = bedragen ? gesorteerd.filter((x) => perRegel.get(x.regel.id)?.bedrag == null).length : 0;
  const openTekst = open === 0 ? null : open === bron.length
    ? open === 1
      ? "Let op: de enige post is nog niet ingevuld. Deze export bevat geen productieregels of totalen."
      : `Let op: alle ${open} posten zijn nog niet ingevuld. Deze export bevat geen productieregels of totalen.`
    : `${open} van ${bron.length} posten ${open === 1 ? "is" : "zijn"} nog niet ingevuld. Alleen ingevulde posten staan in deze export en tellen mee in de totalen.`;
  const kopRegels = ["TerreVolt", ...kop.regels, ...(openTekst ? [openTekst] : [])];
  return {
    titel: kop.titel, regels: zonder ? [...kopRegels, `${zonder} ${zonder === 1 ? "post heeft" : "posten hebben"} nog geen tarief en ${zonder === 1 ? "telt" : "tellen"} niet mee in het totaal.`] : kopRegels, kolommen: bedragen ? [...KOLOMMEN, "Tarief", "Regeltotaal"] : KOLOMMEN, rijen, metBedragen: !!bedragen,
    totaal: bedragen && gesorteerd.length > 0 ? ["Totaal", "", "", "", "", "", "", "", Math.round(som * 100) / 100] : null,
  };
}

export interface BedragRij { regel_id: string; inkoop_tarief: number; verkoop_tarief: number }
export interface MargeRij { sleutel: string; naam: string; omzet: number; inkoop: number; marge: number; margePct: number | null; posten: number }
const rond = (n: number) => Math.round(n * 100) / 100;
/** Omzet, inkoop en brutomarge uit goedgekeurde regels met een bevroren tarief. Alleen voor management. */
export function margeOverzicht(regels: BestekRegel[], bedragen: BedragRij[], groep: (r: BestekRegel) => { sleutel: string; naam: string }): { rijen: MargeRij[]; totaal: MargeRij; zonderTarief: number } {
  const perRegel = new Map(bedragen.map((b) => [b.regel_id, b]));
  const goed = regels.filter((r) => r.status === "goedgekeurd" && (r.goedgekeurd_aantal ?? 0) > 0);
  const groepen = new Map<string, MargeRij>();
  const totaal: MargeRij = { sleutel: "totaal", naam: "Totaal", omzet: 0, inkoop: 0, marge: 0, margePct: null, posten: 0 };
  let zonderTarief = 0;
  goed.forEach((r) => {
    const b = perRegel.get(r.id);
    // Een ontbrekend tarief wordt nooit als nul meegeteld: de post valt buiten de som en wordt apart gemeld.
    if (!b) { zonderTarief++; return; }
    const g = groep(r);
    const rij = groepen.get(g.sleutel) ?? { ...g, omzet: 0, inkoop: 0, marge: 0, margePct: null, posten: 0 };
    [rij, totaal].forEach((x) => { x.omzet += r.goedgekeurd_aantal! * b.verkoop_tarief; x.inkoop += r.goedgekeurd_aantal! * b.inkoop_tarief; x.posten++; });
    groepen.set(g.sleutel, rij);
  });
  const af = (x: MargeRij): MargeRij => ({ ...x, omzet: rond(x.omzet), inkoop: rond(x.inkoop), marge: rond(x.omzet - x.inkoop), margePct: x.omzet > 0 ? Math.round(((x.omzet - x.inkoop) / x.omzet) * 1000) / 10 : null });
  return { rijen: [...groepen.values()].map(af).sort((a, b) => a.naam.localeCompare(b.naam, "nl")), totaal: af(totaal), zonderTarief };
}

export type OrderStatus = "concept" | "verzonden" | "akkoord" | "afgewezen" | "inkooporder_ontvangen" | "gefactureerd";
export interface StukwerkOrder {
  id: string; soort: "inkoop" | "productiestaat"; nummer: string; weekstaat_id: string; medewerker_id: string; opdrachtgever_id: string; week_start: string; status: OrderStatus;
  vrijgegeven_op: string | null; verzonden_op: string | null; besluit_op: string | null; afwijs_reden: string | null; inkoopordernummer_opdrachtgever: string | null; inkooporder_ontvangen_op?: string | null; factuur_referentie: string | null; gefactureerd_op: string | null; aangemaakt_op: string;
}
export interface OrderRegel { order_id?: string; datum: string; project_nummer: string | null; project_naam: string | null; locatie: string | null; code: string; omschrijving: string; specificatie: string; eenheid: Eenheid; aantal: number; tarief: number; bedrag: number }

export interface OrderStap { status: OrderStatus; knop: string; vraagt: "referentie" | "toelichting" | null; veld: string | null }
/** De stappen die na deze status mogen, in de vaste volgorde: verzonden, akkoord of afgewezen, inkooporder ontvangen, gefactureerd.
 * Akkoord vraagt geen ordernummer: de opdrachtgever stuurt dat later. Factureren kan pas als het nummer is vastgelegd. */
export function volgendeStappen(status: OrderStatus): OrderStap[] {
  switch (status) {
    case "concept": return [{ status: "verzonden", knop: "Als verzonden registreren", vraagt: null, veld: null }];
    case "verzonden": return [
      { status: "akkoord", knop: "Akkoord registreren", vraagt: null, veld: null },
      { status: "afgewezen", knop: "Afwijzing registreren", vraagt: "toelichting", veld: "Reden van de afwijzing" }];
    case "afgewezen": return [{ status: "verzonden", knop: "Opnieuw als verzonden registreren", vraagt: null, veld: null }];
    case "akkoord": return [{ status: "inkooporder_ontvangen", knop: "Inkooporder ontvangen", vraagt: "referentie", veld: "Ontvangen inkoopordernummer" }];
    case "inkooporder_ontvangen": return [{ status: "gefactureerd", knop: "Facturatie registreren", vraagt: "referentie", veld: "Factuurreferentie" }];
    default: return [];
  }
}
export const ORDER_STATUS_NAAM: Record<OrderStatus, string> = { concept: "Nog niet verzonden", verzonden: "Verzonden", akkoord: "Akkoord opdrachtgever", afgewezen: "Afgewezen door opdrachtgever", inkooporder_ontvangen: "Inkooporder ontvangen", gefactureerd: "Gefactureerd" };

/** Een orderdocument (inkooporder of productiestaat) uit de vastgelegde orderregels. */
export function orderExport(kop: { titel: string; regels: string[] }, regels: OrderRegel[]): ExportDocument {
  const rijen = [...regels].sort((a, b) => a.datum.localeCompare(b.datum) || a.code.localeCompare(b.code)).map((r) => [
    dagTekst(r.datum), [r.project_nummer, r.project_naam].filter(Boolean).join(" "), r.locatie ?? "", r.code, r.specificatie ? `${r.omschrijving} (${r.specificatie})` : r.omschrijving,
    r.aantal, eenheidTekst(r.eenheid, r.aantal), r.tarief, r.bedrag,
  ] as (string | number)[]);
  return { ...kop, regels: ["TerreVolt", ...kop.regels], kolommen: [...KOLOMMEN, "Tarief", "Regeltotaal"], rijen, metBedragen: true, totaal: ["Totaal", "", "", "", "", "", "", "", rond(regels.reduce((s, r) => s + r.bedrag, 0))] };
}

type BlokRij = { planning_id: string | null; project_id: string; notitie: string | null; medewerker_id?: string };
const blokSleutel = (r: BlokRij) => `${r.medewerker_id ?? ""}|${r.project_id}|${(r.notitie ?? "").trim()}`;
/**
 * Planningsregels met bestekposten horen niet meer in de telling per type. Bij een bloktotaal valt het hele blok weg
 * (zelfde medewerker, project en notitie), ook de eerdere dagen: anders zou het blok per post én per type tellen.
 */
export function zonderBestek<T extends BlokRij>(rijen: T[], metBestek: Set<string>): T[] {
  const blokken = new Set(rijen.filter((r) => r.planning_id && metBestek.has(r.planning_id) && /bloktotaal/i.test(r.notitie ?? "")).map(blokSleutel));
  return rijen.filter((r) => !(r.planning_id && metBestek.has(r.planning_id)) && !(/bloktotaal/i.test(r.notitie ?? "") && blokken.has(blokSleutel(r))));
}

/** Eén regel van de eigen prijslijst van de monteur: de eigen stukprijs die vandaag geldt; null als er voor deze post nog geen prijs is. */
export interface PrijslijstRij { opdrachtgever_id: string; code: string; omschrijving: string; eenheid: Eenheid; volgorde: number; tarief: number | null; geldig_vanaf: string | null }
