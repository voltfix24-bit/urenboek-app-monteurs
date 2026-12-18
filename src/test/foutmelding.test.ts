import { describe, expect, it, vi } from "vitest";
import { foutTekst, isTechnischeMelding } from "@/lib/foutmelding";

vi.spyOn(console, "error").mockImplementation(() => {});
const terugval = "Opslaan lukte niet. Probeer het opnieuw.";

describe("foutTekst", () => {
  it("vertaalt bekende inlog- en netwerkmeldingen", () => {
    expect(foutTekst({ message: "Invalid login credentials" }, terugval)).toBe("E-mailadres of wachtwoord klopt niet. Controleer beide en probeer het opnieuw.");
    expect(foutTekst(new TypeError("Failed to fetch"), terugval)).toMatch(/Geen verbinding/);
    expect(foutTekst({ message: "Token has expired or is invalid" }, terugval)).toMatch(/verlopen/);
    expect(foutTekst({ message: "New password should be different from the old password." }, terugval)).toBe("Kies een ander wachtwoord dan je huidige.");
  });

  it("toont geen ruwe server- of databasemelding", () => {
    for (const ruw of [
      "Edge Function returned a non-2xx status code",
      'null value in column "project_id" of relation "uren_boekingen" violates not-null constraint',
      "PGRST116",
      "Cannot read properties of undefined (reading 'id')",
      "Something went wrong",
    ]) expect(foutTekst({ message: ruw }, terugval)).toBe(terugval);
  });

  it("laat een inhoudelijke Nederlandse melding staan", () => {
    const zakelijk = "Op deze dag staat al verlet geboekt. Werkuren en verlet kunnen niet samen.";
    expect(foutTekst({ message: zakelijk }, terugval)).toBe(zakelijk);
    expect(foutTekst({ message: "Maximaal 8 uur per dag volgens de planning" }, terugval)).toBe("Maximaal 8 uur per dag volgens de planning");
    expect(isTechnischeMelding(zakelijk)).toBe(false);
    expect(isTechnischeMelding("Dit project is al afgerond en was eerder gesloten.")).toBe(false);
  });

  it("gebruikt de terugval als er geen tekst is", () => {
    expect(foutTekst(null, terugval)).toBe(terugval);
    expect(foutTekst({}, terugval)).toBe(terugval);
  });
});
