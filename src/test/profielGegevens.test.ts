import { describe, it, expect } from "vitest";
import { aandachtTitel, certificatenSamenvatting, initialenVan, ontbrekendeNamen, ontbrekendeVelden, valideerGegeven } from "@/lib/profielGegevens";

describe("ontbrekende profielgegevens", () => {
  it("leeg profiel mist alle vier, in vaste volgorde", () => {
    expect(ontbrekendeVelden({})).toEqual(["telefoon", "adres", "geboortedatum", "noodcontact"]);
    expect(ontbrekendeVelden({ telefoon: "  ", adres: null, geboortedatum: "", noodcontact_naam: null, noodcontact_tel: null })).toHaveLength(4);
  });
  it("volledig profiel mist niets", () => {
    expect(ontbrekendeVelden({ telefoon: "0612345678", adres: "Dorpsstraat 1, Zwaag", geboortedatum: "1997-03-02", noodcontact_naam: "Sara", noodcontact_tel: "0687654321" })).toEqual([]);
  });
  it("noodcontact telt pas met naam én telefoon", () => {
    const basis = { telefoon: "0612345678", adres: "Dorpsstraat 1", geboortedatum: "1997-03-02" };
    expect(ontbrekendeVelden({ ...basis, noodcontact_naam: "Sara", noodcontact_tel: null })).toEqual(["noodcontact"]);
    expect(ontbrekendeVelden({ ...basis, noodcontact_naam: "", noodcontact_tel: "0687654321" })).toEqual(["noodcontact"]);
  });
  it("zonder profiel is er niets om aan te vullen", () => {
    expect(ontbrekendeVelden(null)).toEqual([]);
  });
  it("tekst van de gele kaart", () => {
    expect(aandachtTitel(4)).toBe("Nog 4 gegevens invullen");
    expect(aandachtTitel(1)).toBe("Nog 1 gegeven invullen");
    expect(ontbrekendeNamen(["telefoon", "noodcontact"])).toBe("Telefoonnummer, noodcontact");
  });
});

describe("één gegeven opslaan", () => {
  const vandaag = "2026-12-18";
  it("telefoonnummer volgt de bestaande telefoonregel", () => {
    expect(valideerGegeven("telefoon", "06 12345678", "", vandaag)).toEqual({ patch: { telefoon: "06 12345678" } });
    expect(valideerGegeven("telefoon", "abc", "", vandaag)).toEqual({ fout: "Vul een geldig telefoonnummer in" });
    expect(valideerGegeven("telefoon", "  ", "", vandaag)).toHaveProperty("fout");
  });
  it("geboortedatum moet een echte datum in het verleden zijn", () => {
    expect(valideerGegeven("geboortedatum", "1997-03-02", "", vandaag)).toEqual({ patch: { geboortedatum: "1997-03-02" } });
    expect(valideerGegeven("geboortedatum", "2026-12-18", "", vandaag)).toHaveProperty("fout");
    expect(valideerGegeven("geboortedatum", "02-03-1997", "", vandaag)).toHaveProperty("fout");
  });
  it("noodcontact vraagt naam en geldig nummer", () => {
    expect(valideerGegeven("noodcontact", "Sara", "", vandaag)).toEqual({ fout: "Vul ook het telefoonnummer in." });
    expect(valideerGegeven("noodcontact", "Sara", "12", vandaag)).toHaveProperty("fout");
    expect(valideerGegeven("noodcontact", " Sara ", "0687654321", vandaag)).toEqual({ patch: { noodcontact_naam: "Sara", noodcontact_tel: "0687654321" } });
  });
});

describe("weergave", () => {
  it("initialen uit voor- en achternaam", () => {
    expect(initialenVan("Khalil Ragdou")).toBe("KR");
    expect(initialenVan("Yazan")).toBe("Y");
    expect(initialenVan("Jan van der Berg")).toBe("JB");
    expect(initialenVan("")).toBe("?");
  });
  it("certificatenregel waarschuwt bij verlopen en bijna verlopen", () => {
    const nu = new Date("2026-12-18T12:00:00");
    expect(certificatenSamenvatting([], nu)).toEqual({ tekst: "Nog niets toegevoegd", toon: "leeg" });
    expect(certificatenSamenvatting([{ vervaldatum: "2028-01-01" }, { vervaldatum: null }], nu)).toEqual({ tekst: "2 toegevoegd", toon: "ok" });
    expect(certificatenSamenvatting([{ vervaldatum: "2027-01-10" }], nu).toon).toBe("bijna");
    expect(certificatenSamenvatting([{ vervaldatum: "2026-11-01" }, { vervaldatum: "2027-01-10" }], nu)).toEqual({ tekst: "2 toegevoegd · 1 verlopen", toon: "verlopen" });
  });
});
