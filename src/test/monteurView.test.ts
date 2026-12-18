import { describe, it, expect } from "vitest";
import { dagStatus, oudsteNietGeboekt, gewijzigdeDagen, heeftNogTeBoekenKlussen, locatieVan, nettoMinuten, opdrachtgeverKleur, groepeerPerLocatie } from "@/lib/monteurView";

describe("monteurView", () => {
  it("toekomstige geplande dag is niet te boeken (status gepland)", () => {
    expect(dagStatus("2026-12-20", "2026-12-15", true, [])).toBe("gepland");
    expect(dagStatus("2026-12-15", "2026-12-15", true, [])).toBe("vandaag");
    expect(dagStatus("2026-12-14", "2026-12-15", true, [])).toBe("niet_geboekt");
    expect(dagStatus("2026-12-14", "2026-12-15", false, [])).toBe("niet_ingepland");
  });
  it("afgekeurd gaat voor, goedgekeurd alleen als alles goedgekeurd is", () => {
    expect(dagStatus("2026-12-14", "2026-12-15", true, [{ datum: "2026-12-14", uren: 8, status: "afgekeurd" }])).toBe("afgekeurd");
    expect(dagStatus("2026-12-14", "2026-12-15", true, [{ datum: "2026-12-14", uren: 8, status: "goedgekeurd" }])).toBe("goedgekeurd");
  });
  it("oudste niet-geboekte dag negeert afgekeurde boekingen en vandaag", () => {
    expect(oudsteNietGeboekt(["2026-12-10", "2026-12-11", "2026-12-15"], "2026-12-15", [
      { datum: "2026-12-10", uren: 8, status: "afgekeurd" }, { datum: "2026-12-11", uren: 8, status: "ingediend" },
    ])).toBe("2026-12-10");
    expect(oudsteNietGeboekt(["2026-12-15"], "2026-12-15", [])).toBeNull();
  });
  it("een dag met twee projecten is pas volledig geboekt als beide een geldige boeking hebben", () => {
    const regels = [{ datum: "2026-12-10", project_id: "a" }, { datum: "2026-12-10", project_id: "b" }];
    const eerste = [{ datum: "2026-12-10", project_id: "a", uren: 4, status: "goedgekeurd" }];
    expect(heeftNogTeBoekenKlussen(regels, eerste)).toBe(true);
    expect(oudsteNietGeboekt(["2026-12-10"], "2026-12-15", eerste, regels)).toBe("2026-12-10");
    const beide = [...eerste, { datum: "2026-12-10", project_id: "b", uren: 4, status: "ingediend" }];
    expect(heeftNogTeBoekenKlussen(regels, beide)).toBe(false);
    expect(oudsteNietGeboekt(["2026-12-10"], "2026-12-15", beide, regels)).toBeNull();
  });
  it("gewijzigd alleen bij publicatie na lezen", () => {
    const r = [{ datum: "2026-12-17", updated_at: "2026-12-14T10:00:00Z" }, { datum: "2026-12-16", updated_at: "2026-12-10T10:00:00Z" }];
    expect([...gewijzigdeDagen(r, "2026-12-12T00:00:00Z", "2026-12-14T11:00:00Z")]).toEqual(["2026-12-17"]);
    expect(gewijzigdeDagen(r, "2026-12-15T00:00:00Z", "2026-12-14T11:00:00Z").size).toBe(0);
  });
  it("locatie: werklocatie, anders straat + stad, anders null", () => {
    expect(locatieVan({ werklocatie: "Zwaag", straat: "A", postcode: null, stad: "B", adres: null })).toBe("Zwaag");
    expect(locatieVan({ werklocatie: null, straat: "Jasmijnstraat 3", postcode: "1", stad: "Vaassen", adres: null })).toBe("Jasmijnstraat 3, Vaassen");
    expect(locatieVan({ werklocatie: null, straat: null, postcode: null, stad: null, adres: null })).toBeNull();
  });
  it("netto en kleuren", () => {
    expect(nettoMinuten(420, 960, 60)).toBe(480);
    expect(opdrachtgeverKleur(4)).toBe("#AFA9EC");
  });
  it("meerdere locaties op starttijd", () => {
    const base = { project_naam: "", project_nummer: "", postcode: null, adres: null, werklocatie: null, contactpersoon: null, contact_telefoon: null, activiteit: null, collega_ids: null, updated_at: "", opdrachtgever_id: null, opdrachtgever_naam: null, opdrachtgever_rang: null, datum: "d" };
    const g = groepeerPerLocatie([
      { ...base, id: "2", starttijd: "12:00", eindtijd: "16:00", project_id: "b", straat: "B", stad: "Y" },
      { ...base, id: "1", starttijd: "07:00", eindtijd: "11:00", project_id: "a", straat: "A", stad: "X" },
    ]);
    expect(g.map((x) => x.locatie)).toEqual(["A, X", "B, Y"]);
  });
});

import { opmerkingVerplicht, geplandeUren } from "@/components/monteur/UrenBoekenSheet";
describe("uren boeken", () => {
  it("opmerking verplicht alleen bij afwijking", () => {
    expect(opmerkingVerplicht(510, 480)).toBe(true);
    expect(opmerkingVerplicht(450, 480)).toBe(true);
    expect(opmerkingVerplicht(480, 480)).toBe(false);
  });
  it("gepland 07:00–16:00 is 8 uur (60 min pauze)", () => {
    expect(geplandeUren({ starttijd: "07:00:00", eindtijd: "16:00:00" })).toBe(8);
  });
});

describe("weekKop (koppen in Uren)", () => {
  it("noemt alleen de echte huidige en vorige week zo", async () => {
    const { weekKop } = await import("@/lib/monteurView");
    // Vrijdag 18 december 2026 valt in week 51.
    expect(weekKop("2026-12-14", "2026-12-18")).toBe("Deze week · week 51");
    expect(weekKop("2026-12-07", "2026-12-18")).toBe("Vorige week · week 50");
  });
  it("toont na bladeren het weeknummer in plaats van Deze of Vorige week", async () => {
    const { weekKop } = await import("@/lib/monteurView");
    expect(weekKop("2026-11-30", "2026-12-18")).toBe("Week 49");
    expect(weekKop("2026-12-21", "2026-12-18")).toBe("Week 52");
    expect(weekKop("2026-12-28", "2026-12-18")).toBe("Week 53");
    expect(weekKop("2027-01-04", "2026-12-18")).toBe("Week 1");
  });
});
