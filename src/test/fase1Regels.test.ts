import { describe, it, expect, beforeEach } from "vitest";
import { ziekPeriode, ziekUitleg } from "@/lib/ziekmelding";
import { bewaarGezien, dagVersies, gezienSleutel, leesGezien, ongezienDagen } from "@/lib/planningGezien";
import { berekenWeekproductie, klusAantallen, klusRegels, werkdagenInWeek, type WeekInvoer } from "@/lib/stukwerk/weekproductie";
import type { Melding, MeldingRegel } from "@/lib/stukwerk/regels";
import type { StukType } from "@/lib/stukwerk/notitie";

// Alle gegevens hieronder zijn verzonnen testgegevens.

describe("ziekmelding: de eerste werkdag telt niet meer mee", () => {
  const VANDAAG = "2027-03-10";

  it("leeg betekent alleen vandaag", () => {
    expect(ziekPeriode(VANDAAG, "")).toMatchObject({ ok: true, van: VANDAAG, tot: VANDAAG, terug: null });
    expect(ziekUitleg(ziekPeriode(VANDAAG, ""))).toBe("Je staat alleen vandaag (wo 10 mrt) als ziek in de planning.");
  });

  it("slaat de dag vóór de eerste werkdag op als laatste ziektedag", () => {
    expect(ziekPeriode(VANDAAG, "2027-03-15")).toMatchObject({ ok: true, van: VANDAAG, tot: "2027-03-14", terug: "2027-03-15" });
    expect(ziekUitleg(ziekPeriode(VANDAAG, "2027-03-15"))).toBe("Je staat van wo 10 mrt t/m zo 14 mrt als ziek in de planning. Op ma 15 mrt sta je weer als beschikbaar.");
    // Morgen weer werken: alleen vandaag ziek.
    expect(ziekPeriode(VANDAAG, "2027-03-11")).toMatchObject({ ok: true, tot: VANDAAG });
    // Over de maandgrens en de zomertijdwissel heen.
    expect(ziekPeriode("2027-03-26", "2027-04-01").tot).toBe("2027-03-31");
    expect(ziekPeriode("2027-03-27", "2027-03-29").tot).toBe("2027-03-28");
  });

  it("houdt vandaag, het verleden en een ongeldige datum tegen", () => {
    for (const terug of [VANDAAG, "2027-03-09", "2026-01-01", "2027-02-31", "morgen"]) {
      const p = ziekPeriode(VANDAAG, terug);
      expect(p.ok).toBe(false);
      expect(p.fout).toBeTruthy();
    }
  });
});

describe("bekeken planningswijzigingen", () => {
  const regel = (datum: string, updated_at: string) => ({ datum, updated_at });
  beforeEach(() => localStorage.clear());

  it("alleen de bekeken dag en versie vallen weg", () => {
    const regels = [regel("2027-01-12", "2027-01-10T08:00:00Z"), regel("2027-01-12", "2027-01-10T09:00:00Z"), regel("2027-01-14", "2027-01-10T08:00:00Z")];
    const versies = dagVersies(regels);
    expect(versies.get("2027-01-12")).toBe("2027-01-10T09:00:00Z");
    const gewijzigd = new Set(["2027-01-12", "2027-01-14", "2027-02-03"]);
    expect([...ongezienDagen(gewijzigd, versies, {})]).toEqual(["2027-01-12", "2027-01-14", "2027-02-03"]);
    // 12 januari bekeken: de 14e en de dag in een andere (niet geladen) maand blijven ongezien.
    expect([...ongezienDagen(gewijzigd, versies, { "2027-01-12": "2027-01-10T09:00:00Z" })]).toEqual(["2027-01-14", "2027-02-03"]);
  });

  it("een nieuwere wijziging van een bekeken dag is weer ongezien", () => {
    const gezien = { "2027-01-12": "2027-01-10T09:00:00Z" };
    const nieuwer = dagVersies([regel("2027-01-12", "2027-01-11T07:00:00+00:00")]);
    expect([...ongezienDagen(new Set(["2027-01-12"]), nieuwer, gezien)]).toEqual(["2027-01-12"]);
  });

  it("bewaart per account en ruimt oude dagen op", () => {
    const a = gezienSleutel("u1", "p1"), b = gezienSleutel("u2", "p2");
    expect(a).not.toBe(b);
    bewaarGezien(a, { "2027-01-12": "v1", "2026-09-01": "oud" }, "2027-01-12");
    expect(leesGezien(a)).toEqual({ "2027-01-12": "v1" });
    expect(leesGezien(b)).toEqual({});
    localStorage.setItem(b, "geen json");
    expect(leesGezien(b)).toEqual({});
  });
});

describe("klussen in de weekproductie", () => {
  const WEEK = "2027-01-25";
  let nr = 0;
  const regel = (type: StukType, gepland: number, uitgevoerd: number, o: Partial<MeldingRegel> = {}): MeldingRegel =>
    ({ id: `r${++nr}`, type, gepland_bij_doorgeven: gepland, gepland, uitgevoerd, akkoord: false, akkoord_aantal: null, meerwerk_status: uitgevoerd > gepland ? "open" : "nvt", ...o });
  const melding = (regels: MeldingRegel[], o: Partial<Melding> = {}): Melding =>
    ({ id: `m${++nr}`, planning_id: null, medewerker_id: "k", project_id: "p1", datum: "2027-01-27", activiteit: null, reden_minder: null, extra_gemeld: null, gemeld_bij: null, doorgegeven_op: "2027-01-27T15:00:00Z", updated_at: "2027-01-27T15:00:00Z", regels, ...o });
  const rij = (id: string, datum: string, notitie: string, o: Partial<WeekInvoer> = {}): WeekInvoer =>
    ({ planning_id: id, medewerker_id: "k", datum, project_id: "p1", activiteit: "Montage", notitie, correcties: [], locatie: "Zijde 374", melding: null, ...o });
  const BLOK = "Koud werk LS | Bloktotaal (26-01 t/m 28-01, 3 geplande dagen; dagverdeling niet opgegeven): 7 TEM-moffen en 4 LS-eindmoffen";

  it("een blok is één klus die naar de laatste dag wijst en telt niet dubbel", () => {
    const wp = berekenWeekproductie([rij("a", "2027-01-26", BLOK), rij("b", "2027-01-27", BLOK), rij("c", "2027-01-28", BLOK)], WEEK);
    const regels = klusRegels(wp);
    expect(regels).toHaveLength(1);
    expect([regels[0].klus.planning_id, regels[0].klus.datum, regels[0].gepland, regels[0].stand]).toEqual(["c", "2027-01-28", 11, "niet_doorgegeven"]);
    expect(regels[0].gepland).toBe(wp.gepland);
    expect(werkdagenInWeek(wp)).toBe(3);
  });

  it("hetzelfde adres met verschillende activiteiten blijft twee klussen met eigen status", () => {
    const wp = berekenWeekproductie([
      rij("a", "2027-01-27", "Koud werk LS | 2 TEM-moffen", { melding: melding([regel("TEM", 2, 2, { akkoord: true, akkoord_aantal: 2 })]) }),
      rij("b", "2027-01-27", "Montage MS (warm) | 1 MS-verbindingsmof"),
    ], WEEK);
    const regels = klusRegels(wp);
    expect(regels.map((r) => [r.klus.planning_id, r.klus.locatie, r.stand])).toEqual([["a", "Zijde 374", "akkoord"], ["b", "Zijde 374", "niet_doorgegeven"]]);
    expect(regels[0].klus.montage).not.toBe(regels[1].klus.montage);
    expect(regels.map(klusAantallen)).toEqual(["Gepland 2 · uitgevoerd 2 · akkoord 2", "Gepland 1 · nog niet doorgegeven"]);
    // De som per klus is dezelfde als de weektelling.
    expect(regels.reduce((s, r) => s + (r.gepland ?? 0), 0)).toBe(wp.gepland);
    expect(regels.reduce((s, r) => s + (r.uitgevoerd ?? 0), 0)).toBe(wp.uitgevoerd);
    expect(werkdagenInWeek(wp)).toBe(1);
  });

  it("open melding en onbekend aantal krijgen hun eigen status", () => {
    const wp = berekenWeekproductie([
      rij("a", "2027-01-26", "Koud werk LS | 2 TEM-moffen", { melding: melding([regel("TEM", 2, 3)]) }),
      rij("b", "2027-01-27", "Koud werk LS | moffen maken"),
    ], WEEK);
    expect(klusRegels(wp).map((r) => r.stand)).toEqual(["melding_open", "onbekend"]);
  });
});
