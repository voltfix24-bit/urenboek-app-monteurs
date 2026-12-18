import { describe, it, expect } from "vitest";
import { berekenWeekproductie, blokBereik, klusWanneer, letOpTekst, regelToelichting, vandaagNL, weekStartVan, type WeekInvoer } from "@/lib/stukwerk/weekproductie";
import type { Melding, MeldingRegel } from "@/lib/stukwerk/regels";
import type { StukType } from "@/lib/stukwerk/notitie";

// Alle gegevens hieronder zijn verzonnen testgegevens.
const WEEK = "2027-01-25"; // maandag, week 4
let nr = 0;
const regel = (type: StukType, gepland: number, uitgevoerd: number, o: Partial<MeldingRegel> = {}): MeldingRegel =>
  ({ id: `r${++nr}`, type, gepland_bij_doorgeven: gepland, gepland, uitgevoerd, akkoord: false, akkoord_aantal: null, meerwerk_status: uitgevoerd > gepland ? "open" : "nvt", ...o });
const melding = (regels: MeldingRegel[], o: Partial<Melding> = {}): Melding =>
  ({ id: `m${++nr}`, planning_id: null, medewerker_id: "k", project_id: "p1", datum: "2027-01-27", activiteit: null, reden_minder: null, extra_gemeld: null, gemeld_bij: null, doorgegeven_op: "2027-01-27T15:00:00Z", updated_at: "2027-01-27T15:00:00Z", regels, ...o });
const rij = (id: string, datum: string, notitie: string, o: Partial<WeekInvoer> = {}): WeekInvoer =>
  ({ planning_id: id, medewerker_id: "k", datum, project_id: "p1", activiteit: "Montage", notitie, correcties: [], locatie: "Zijde 374", melding: null, ...o });
const type = (wp: ReturnType<typeof berekenWeekproductie>, t: StukType) => wp.regels.find((r) => r.type === t)!;
const BLOK = (periode: string) => `Koud werk LS | Bloktotaal (${periode}; dagverdeling niet opgegeven): 7 TEM-moffen en 4 LS-eindmoffen`;

describe("weekproductie: tellen", () => {
  it("minder en extra op hetzelfde type blijven beide zichtbaar bij een netto verschil van 0", () => {
    const wp = berekenWeekproductie([
      rij("a", "2027-01-26", "Montage LS (warm) | 3 LS-eindmoffen", { melding: melding([regel("EM", 3, 2)], { reden_minder: "Kabel niet vrij" }) }),
      rij("b", "2027-01-27", "Montage LS (warm) | 3 LS-eindmoffen", { melding: melding([regel("EM", 3, 4)], { extra_gemeld: true, gemeld_bij: "Uitvoerder" }) }),
    ], WEEK);
    const em = type(wp, "EM");
    expect([em.gepland, em.uitgevoerd, em.verschil, em.minder, em.extra]).toEqual([6, 6, 0, 1, 1]);
    expect(regelToelichting(em)).toBe("1 minder · 1 extra · 6 nog niet akkoord");
    expect(em.klussen[0].reden).toBe("Kabel niet vrij");
  });

  it("twee klussen op één dag blijven twee klussen", () => {
    const wp = berekenWeekproductie([
      rij("a", "2027-01-27", "Koud werk LS | 6 TEM-moffen en 6 LS-eindsluitingen", { melding: melding([regel("TEM", 6, 6), regel("ESL", 6, 6)]) }),
      rij("b", "2027-01-27", "Koud werk LS | 1 LS-eindmof", { project_id: "p2", locatie: "Watertoren" }),
    ], WEEK);
    expect([wp.klussenTotaal, wp.klussenDoorgegeven]).toEqual([2, 1]);
    expect(wp.letOp.map((l) => [l.soort, letOpTekst(l)])).toEqual([["niet_doorgegeven", "wo 27 jan · Watertoren · Koud werk LS"]]);
  });

  it("nog niet doorgegeven: gepland staat apart, uitgevoerd en verschil zijn een streepje en geen nul", () => {
    const wp = berekenWeekproductie([
      rij("a", "2027-01-27", "Montage LS (warm) | 3 LS-eindmoffen en 3 LS-verbindingsmoffen", { melding: melding([regel("EM", 3, 3, { akkoord: true, akkoord_aantal: 3 }), regel("VM", 3, 3)]) }),
      rij("b", "2027-01-28", "Montage LS (warm) | 5 LS-eindmoffen en 2 TAM-moffen"),
    ], WEEK);
    const em = type(wp, "EM"), tam = type(wp, "TAM");
    expect([em.gepland, em.uitgevoerd, em.verschil, em.akkoord, em.nietDoorgegeven]).toEqual([8, 3, 0, 3, 5]);
    expect(regelToelichting(em)).toBe("5 nog niet doorgegeven");
    expect([tam.gepland, tam.uitgevoerd, tam.verschil, tam.akkoord]).toEqual([2, null, null, null]);
    expect(regelToelichting(type(wp, "VM"))).toBe("3 nog niet akkoord");
    expect([wp.gepland, wp.uitgevoerd, wp.akkoord, wp.open]).toEqual([13, 6, 3, 3]);
  });

  it("de werkweek volgt de werkdatum, niet de dag van insturen", () => {
    const m = melding([regel("EM", 1, 1)], { doorgegeven_op: "2027-02-02T08:00:00Z", updated_at: "2027-02-02T08:00:00Z" });
    const invoer = [rij("a", "2027-01-31", "Koud werk LS | 1 LS-eindmof", { melding: m })];
    expect(berekenWeekproductie(invoer, WEEK).klussenDoorgegeven).toBe(1);
    expect(berekenWeekproductie(invoer, "2027-02-01").klussenTotaal).toBe(0);
  });

  it("een gewijzigde melding telt één keer en wordt als bijgewerkt getoond", () => {
    const m = melding([regel("VMM", 2, 2)], { doorgegeven_op: "2027-01-26T15:00:00Z", updated_at: "2027-01-27T09:30:00Z" });
    const wp = berekenWeekproductie([rij("a", "2027-01-26", "Montage MS (warm) | 2 MS-verbindingsmoffen", { melding: m })], WEEK);
    expect(type(wp, "VMM").uitgevoerd).toBe(2);
    expect(wp.klussen[0].bijgewerktOp).toBe("2027-01-27T09:30:00Z");
    expect(berekenWeekproductie([rij("a", "2027-01-26", "Montage MS (warm) | 2 MS-verbindingsmoffen", { melding: melding([regel("VMM", 2, 2)]) })], WEEK).klussen[0].bijgewerktOp).toBeNull();
  });
});

describe("weekproductie: bloktotaal", () => {
  const blok = [rij("a", "2027-01-26", BLOK("26-01 t/m 28-01, 3 geplande dagen")), rij("b", "2027-01-27", BLOK("26-01 t/m 28-01, 3 geplande dagen")), rij("c", "2027-01-28", BLOK("26-01 t/m 28-01, 3 geplande dagen"))];

  it("binnen één week telt het blok één keer, als één klus", () => {
    const wp = berekenWeekproductie(blok, WEEK);
    expect(wp.klussenTotaal).toBe(1);
    expect([type(wp, "TEM").gepland, type(wp, "EM").gepland]).toEqual([7, 4]);
    expect(klusWanneer(wp.klussen[0])).toBe("Blok di 26 jan – do 28 jan (3 dagen)");
    const gemeld = berekenWeekproductie([...blok.slice(0, 2), { ...blok[2], melding: melding([regel("TEM", 7, 7), regel("EM", 4, 4)]) }], WEEK);
    expect([gemeld.klussenDoorgegeven, type(gemeld, "TEM").uitgevoerd]).toEqual([1, 7]);
  });

  it("over twee weken telt het in de week van de laatste dag; de eerdere week verwijst ernaar", () => {
    const tweeWeken = [rij("a", "2027-01-29", BLOK("29-01 t/m 01-02, 2 geplande dagen")), rij("b", "2027-02-01", BLOK("29-01 t/m 01-02, 2 geplande dagen"))];
    const eerder = berekenWeekproductie(tweeWeken, WEEK);
    expect([eerder.klussenTotaal, eerder.gepland, eerder.regels.length]).toEqual([0, 0, 0]);
    expect(eerder.letOp.map((l) => [l.soort, letOpTekst(l)])).toEqual([["blok", "Zijde 374: Blok vr 29 jan – ma 1 feb (2 dagen) telt mee in week 5."]]);
    const later = berekenWeekproductie(tweeWeken, "2027-02-01");
    expect([later.klussenTotaal, type(later, "TEM").gepland, later.letOp.map((l) => l.soort)]).toEqual([1, 7, ["niet_doorgegeven"]]);
  });

  it("twee verschillende blokken in hetzelfde project worden niet samengevoegd", () => {
    const ander = "Montage LS (warm) | Bloktotaal (26-01 t/m 27-01, 2 geplande dagen): 2 LS-aftakmoffen";
    const wp = berekenWeekproductie([...blok, rij("d", "2027-01-26", ander), rij("e", "2027-01-27", ander)], WEEK);
    expect(wp.klussenTotaal).toBe(2);
    expect([type(wp, "TEM").gepland, type(wp, "AM").gepland]).toEqual([7, 2]);
  });

  it("een bloktotaal zonder leesbare periode wordt niet samengevoegd: elke melding blijft tellen", () => {
    const vaag = "Montage LS (warm) | Bloktotaal: 6 LS-eindmoffen";
    const dagRij = (id: string, datum: string) => rij(id, datum, vaag, { correcties: [{ type: "EM", aantal: 3 }], melding: melding([regel("EM", 3, 3)]) });
    const wp = berekenWeekproductie([dagRij("a", "2027-01-26"), dagRij("b", "2027-01-27")], WEEK);
    expect([wp.klussenTotaal, wp.klussenDoorgegeven, wp.uitgevoerd]).toEqual([2, 2, 6]);
  });

  it("twee meldingen binnen één blok vallen nooit weg", () => {
    const wp = berekenWeekproductie([{ ...blok[0], melding: melding([regel("TEM", 7, 2)], { reden_minder: "x" }) }, blok[1], { ...blok[2], melding: melding([regel("TEM", 7, 5)], { reden_minder: "y" }) }], WEEK);
    expect([wp.klussenTotaal, type(wp, "TEM").uitgevoerd]).toEqual([2, 7]);
  });

  it("week zonder meldingen: de totalen zijn een streepje, geen nul", () => {
    const wp = berekenWeekproductie(blok, WEEK);
    expect([wp.uitgevoerd, wp.akkoord, wp.gepland]).toEqual([null, null, 11]);
  });

  it("laadt de hele blokperiode, ook als die buiten de week valt", () => {
    expect(blokBereik([{ datum: "2027-01-29", notitie: BLOK("29-01 t/m 09-02, 8 geplande dagen") }], WEEK, "2027-01-31")).toEqual({ van: WEEK, tot: "2027-02-09" });
    expect(blokBereik([{ datum: "2027-01-29", notitie: "Koud werk LS | 1 LS-eindmof" }], WEEK, "2027-01-31")).toEqual({ van: WEEK, tot: "2027-01-31" });
  });
});

describe("weekproductie: aantal niet bekend", () => {
  const vaag = "Montage LS (warm) | moffen maken volgens tekening";

  it("zonder aanvulling van kantoor: geen nul maar een aandachtspunt", () => {
    const wp = berekenWeekproductie([rij("a", "2027-01-27", vaag)], WEEK);
    expect([wp.klussenTotaal, wp.gepland, wp.onbekendeKlussen, wp.regels.length]).toEqual([1, 0, 1, 0]);
    expect(wp.letOp.map((l) => l.soort)).toEqual(["onbekend"]);
    expect(letOpTekst(wp.letOp[0])).toContain("het plan bevat geen aantal. Kantoor vult het aan.");
  });

  it("met aanvulling van kantoor telt dat aantal", () => {
    const wp = berekenWeekproductie([rij("a", "2027-01-27", vaag, { correcties: [{ type: "EM", aantal: 4 }] })], WEEK);
    expect([type(wp, "EM").gepland, wp.onbekendeKlussen, wp.letOp.map((l) => l.soort)]).toEqual([4, 0, ["niet_doorgegeven"]]);
  });

  it("wel doorgegeven maar plan onbekend: uitgevoerd telt, gepland en verschil blijven onbekend", () => {
    const wp = berekenWeekproductie([rij("a", "2027-01-27", vaag, { melding: melding([regel("EM", 4, 4)]) })], WEEK);
    const em = type(wp, "EM");
    expect([em.gepland, em.uitgevoerd, em.verschil, em.geplandOnbekend, em.klussen[0].gepland]).toEqual([0, 4, null, 1, null]);
    expect(regelToelichting(em)).toBe("4 nog niet akkoord · gepland aantal niet bekend");
  });

  it("verwijderde planning: de melding blijft zichtbaar, gepland wordt geen nul", () => {
    const m = melding([regel("EM", 2, 2, { akkoord: true, akkoord_aantal: 2 })]);
    const wp = berekenWeekproductie([rij("x", "2027-01-27", "", { planning_id: null, melding: m })], WEEK);
    expect([wp.klussenDoorgegeven, type(wp, "EM").uitgevoerd, type(wp, "EM").akkoord, type(wp, "EM").verschil]).toEqual([1, 2, 2, null]);
    expect(wp.letOp.map((l) => l.soort)).toEqual(["verwijderd"]);
  });
});

describe("weekproductie: meerwerk en akkoord", () => {
  const plan = "Koud werk LS | 6 TEM-moffen";
  const met = (r: Partial<MeldingRegel>, m: Partial<Melding> = { extra_gemeld: true, gemeld_bij: "Uitvoerder" }) =>
    type(berekenWeekproductie([rij("a", "2027-01-27", plan, { melding: melding([regel("TEM", 6, 7, r)], m) })], WEEK), "TEM");

  it("meerwerk open: extra telt bij uitgevoerd, niets is akkoord", () => {
    const tem = met({});
    expect([tem.uitgevoerd, tem.verschil, tem.akkoord, tem.open, tem.klussen[0].status]).toEqual([7, 1, 0, 7, "niet_akkoord"]);
  });

  it("niet gemeld bij de uitvoerder: de melding staat open", () => {
    expect(met({}, { extra_gemeld: false }).klussen[0].status).toBe("melding_open");
  });

  it("goedgekeurd meerwerk zonder akkoord van kantoor telt nog niet als akkoord", () => {
    expect(met({ meerwerk_status: "goedgekeurd" }).akkoord).toBe(0);
  });

  it("goedgekeurd meerwerk met akkoord: ook de extra stuks zijn akkoord", () => {
    const tem = met({ meerwerk_status: "goedgekeurd", akkoord: true, akkoord_aantal: 7 });
    expect([tem.akkoord, tem.open, tem.klussen[0].status]).toEqual([7, 0, "akkoord"]);
  });

  it("afgewezen meerwerk: het geplande deel is akkoord, de extra stuks niet", () => {
    const tem = met({ meerwerk_status: "afgewezen", akkoord: true, akkoord_aantal: 6 });
    expect([tem.uitgevoerd, tem.akkoord, tem.open, tem.afgewezen]).toEqual([7, 6, 0, 1]);
    expect(regelToelichting(tem)).toBe("1 extra · 1 extra afgewezen");
  });

  it("een extra type dat niet gepland was staat als eigen regel", () => {
    const wp = berekenWeekproductie([rij("a", "2027-01-27", plan, { melding: melding([regel("TEM", 6, 6), regel("EM", 0, 1)], { extra_gemeld: true, gemeld_bij: "U" }) })], WEEK);
    const em = type(wp, "EM");
    expect([em.gepland, em.uitgevoerd, em.verschil, em.extra, em.klussen[0].nietGepland]).toEqual([0, 1, 1, 1, true]);
  });

  it("planning gewijzigd na doorgeven: de huidige planning telt, het oude aantal blijft zichtbaar", () => {
    const tem = type(berekenWeekproductie([rij("a", "2027-01-27", "Koud werk LS | 8 TEM-moffen", { melding: melding([regel("TEM", 6, 6)]) })], WEEK), "TEM");
    expect([tem.gepland, tem.verschil, tem.minder, tem.klussen[0].geplandBijDoorgeven]).toEqual([8, -2, 2, 6]);
  });
});

describe("weekproductie: weken", () => {
  it("lege week en jaargrens", () => {
    expect(berekenWeekproductie([], WEEK)).toMatchObject({ klussenTotaal: 0, weekNummer: 4, weekEind: "2027-01-31", regels: [], letOp: [] });
    expect(weekStartVan("2027-01-01")).toBe("2026-12-28");
    expect(berekenWeekproductie([rij("a", "2027-01-01", "Koud werk LS | 1 LS-eindmof")], "2026-12-28")).toMatchObject({ weekNummer: 53, klussenTotaal: 1 });
  });

  it("vandaag volgt de datum in Nederland", () => {
    expect(vandaagNL(new Date("2027-01-24T23:30:00Z"))).toBe("2027-01-25");
  });
});
