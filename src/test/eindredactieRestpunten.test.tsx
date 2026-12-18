import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { bevestigGoedkeurenTekst, boekingenTekst, bulkUitlegTekst, conceptWaarschuwing, wachtendKort, wachtendTekst } from "@/lib/kantoorTeksten";
import { foutTekst, metWerkboekNaam, schoonDiagnoseTekst, veiligeDiagnose } from "@/lib/foutmelding";
import { kopieerTekst } from "@/lib/klembord";
import { dagMeta, urenVandaagStatus, vergetenRegel, type MijnPlanningRegel } from "@/lib/monteurView";
import { statusRegels } from "@/lib/stukwerk/statusTekst";
import { typeNaam } from "@/lib/stukwerk/notitie";
import type { MeldingRegel } from "@/lib/stukwerk/regels";
import { WeekstaatCard, type WeekstaatDag } from "@/components/WeekstaatCard";

afterEach(() => vi.restoreAllMocks());

describe("dashboard: wachtende boekingen", () => {
  it("telt losse boekingen, met enkelvoud, meervoud en de grens van 10", () => {
    expect(wachtendTekst(1)).toBe("1 boeking wacht op beoordeling");
    expect(wachtendTekst(4)).toBe("4 boekingen wachten op beoordeling");
    expect(wachtendTekst(10)).toBe("Minstens 10 boekingen wachten op beoordeling");
    expect(wachtendKort(9)).toBe("9");
    expect(wachtendKort(10)).toBe("10+");
    expect(wachtendTekst(3)).not.toMatch(/week|weken/);
  });
});

describe("uren beoordelen: teksten", () => {
  it("gebruikt het juiste enkelvoud", () => {
    expect(boekingenTekst(1)).toBe("1 boeking");
    expect(boekingenTekst(2)).toBe("2 boekingen");
    expect(bevestigGoedkeurenTekst(1, "Jan", 51)).toBe("De ingediende boeking van Jan in week 51 goedkeuren?");
    expect(bevestigGoedkeurenTekst(3, "Jan", 51)).toBe("Alle 3 ingediende boekingen van Jan in week 51 goedkeuren?");
  });

  it("legt uit wat goedkeuren zonder afwijking raakt", () => {
    expect(bulkUitlegTekst(2)).toMatch(/alleen de ingediende boekingen/);
    expect(bulkUitlegTekst(2)).toMatch(/2 weekstaten zonder boeking boven 8 uur/);
    expect(bulkUitlegTekst(1)).toMatch(/1 weekstaat zonder/);
  });

  it("waarschuwt alleen bij concepten", () => {
    expect(conceptWaarschuwing(0)).toBeNull();
    expect(conceptWaarschuwing(1)).toMatch(/^1 boeking is nog concept\. Goedkeuren keurt ook dat concept goed\. Afkeuren raakt alleen de ingediende boekingen\.$/);
    expect(conceptWaarschuwing(2)).toMatch(/^2 boekingen zijn nog concept/);
  });
});

describe("WeekstaatCard", () => {
  const dag = (id: string, datum: string, uren = 4): WeekstaatDag => ({ id, datum, projectNaam: "KLUS A", projectNummer: "P1", taak: "monteren", uren, afwijking: 0 });
  const toon = (dagen: WeekstaatDag[], extra: Partial<Parameters<typeof WeekstaatCard>[0]> = {}) =>
    render(<WeekstaatCard naam="Jan Jansen" status="ingediend" dagen={dagen} onApprove={vi.fn()} onReject={vi.fn()} {...extra} />);

  it("telt boekingen, niet dagen, bij twee klussen op één dag", () => {
    toon([dag("1", "2026-12-14"), dag("2", "2026-12-14")]);
    expect(screen.getByText(/8 uur · 2 boekingen/)).toBeInTheDocument();
    expect(screen.getByText(/4u per boeking/)).toBeInTheDocument();
    expect(screen.queryByText(/2 dagen|per dag/)).toBeNull();
  });

  it("noemt 40 uur een richtwaarde", () => {
    toon([dag("1", "2026-12-14", 8)]);
    expect(screen.getByText("8 van 40 uur (richtwaarde)")).toBeInTheDocument();
    expect(screen.getByText(/8 uur · 1 boeking$/)).toBeInTheDocument();
  });

  it("waarschuwt bij concepten naast ingediende boekingen", () => {
    toon([dag("1", "2026-12-14"), dag("2", "2026-12-15")], { conceptAantal: 1 });
    expect(screen.getByRole("note")).toHaveTextContent("1 boeking is nog concept. Goedkeuren keurt ook dat concept goed.");
    expect(screen.getByRole("button", { name: "Afkeuren" })).toBeInTheDocument();
  });

  it("toont geen waarschuwing zonder concepten", () => {
    toon([dag("1", "2026-12-14")]);
    expect(screen.queryByRole("note")).toBeNull();
  });
});

describe("monteur: uren", () => {
  const regel = (id: string, project_id: string, straat: string): MijnPlanningRegel => ({
    id, datum: "2026-12-14", starttijd: id === "a" ? "07:00:00" : "13:00:00", eindtijd: "16:00:00", project_id, project_naam: `Klus ${id}`, project_nummer: id,
    straat, postcode: "1234 AB", stad: "Vaassen", adres: null, werklocatie: null, contactpersoon: null, contact_telefoon: null,
    activiteit: null, collega_ids: null, updated_at: "", opdrachtgever_id: null, opdrachtgever_naam: null, opdrachtgever_rang: null,
  });

  it("toont bij meerdere klussen geen adres van de eerste klus", () => {
    expect(vergetenRegel([regel("a", "p1", "Jasmijnstraat 3"), regel("b", "p2", "Kabelstraat 8")])).toBe("Controleer je klussen");
    expect(vergetenRegel([regel("a", "p1", "Jasmijnstraat 3")])).toMatch(/Jasmijnstraat 3/);
  });

  it("toont Klus open als er al uren zijn en een klus nog open staat", () => {
    const basis = { plek: "Jasmijnstraat 3", ookStukwerk: false };
    expect(dagMeta({ ...basis, status: "ingediend", klusOpen: true })).toBe("Klus open · tik om uren te boeken");
    expect(dagMeta({ ...basis, status: "goedgekeurd", klusOpen: true })).toBe("Klus open · tik om uren te boeken");
    expect(dagMeta({ ...basis, status: "ingediend", klusOpen: false })).toBe("Jasmijnstraat 3");
    expect(dagMeta({ ...basis, status: "niet_geboekt", klusOpen: true })).toBe("Jasmijnstraat 3");
    expect(dagMeta({ ...basis, ookStukwerk: true, status: "gepland", klusOpen: false })).toBe("Jasmijnstraat 3 · ook stukwerk");
  });

  it("houdt de afkeurmelding boven de aanwijzing", () => {
    expect(dagMeta({ status: "afgekeurd", reden: "Te veel uren", plek: "X", ookStukwerk: false, klusOpen: true })).toBe("Te veel uren · tik om opnieuw in te dienen");
  });

  it("toont een concept niet als ingediend", () => {
    const b = (status: string) => ({ datum: "2026-12-14", uren: 4, status });
    expect(urenVandaagStatus([b("concept")])).toBe("concept");
    expect(urenVandaagStatus([b("ingediend"), b("concept")])).toBe("concept");
    expect(urenVandaagStatus([b("ingediend")])).toBe("ingediend");
    expect(urenVandaagStatus([b("ingediend"), b("goedgekeurd")])).toBe("ingediend");
    expect(urenVandaagStatus([b("goedgekeurd")])).toBe("goedgekeurd");
    expect(urenVandaagStatus([b("afgekeurd")])).toBe("afgekeurd");
    expect(urenVandaagStatus([])).toBeNull();
  });
});

describe("stukwerk: status na doorgeven", () => {
  const regel = (o: Partial<MeldingRegel>): MeldingRegel => ({ id: "r", type: "TEM", gepland_bij_doorgeven: 6, gepland: 6, uitgevoerd: 6, akkoord: false, akkoord_aantal: null, meerwerk_status: "nvt", ...o });
  const [t1, t2, t3] = ["VM", "ESL", "ESM"] as MeldingRegel["type"][];

  it("zegt per type wat er is besloten bij gemengde besluiten", () => {
    const uit = statusRegels({ extra_gemeld: true, regels: [
      regel({ id: "1", type: t1, uitgevoerd: 8, meerwerk_status: "goedgekeurd" }),
      regel({ id: "2", type: t2, uitgevoerd: 7, meerwerk_status: "afgewezen" }),
      regel({ id: "3", type: t3, uitgevoerd: 9, meerwerk_status: "open" }),
    ] }, "Circet");
    expect(uit).toContain(`${typeNaam(t1)}: meerwerk goedgekeurd.`);
    expect(uit).toContain(`${typeNaam(t2)}: meerwerk afgewezen, de extra stuks tellen niet mee.`);
    expect(uit).toContain(`${typeNaam(t3)}: nog geen besluit over het meerwerk.`);
    expect(uit).not.toContain("Meerwerk afgewezen. De extra stuks tellen niet mee.");
  });

  it("spreekt zichzelf niet tegen als gemeld meerwerk later is goedgekeurd", () => {
    const uit = statusRegels({ extra_gemeld: true, regels: [regel({ uitgevoerd: 8, meerwerk_status: "goedgekeurd" })] }, "Circet");
    expect(uit).toEqual([
      "Je aantallen zijn doorgegeven.",
      "Het extra werk is gemeld bij de uitvoerder van Circet.",
      "Meerwerk goedgekeurd.",
      "Kantoor heeft nog geen akkoord gegeven.",
    ]);
    expect(uit.join(" ")).not.toMatch(/nog geen goedkeuring/);
  });

  it("zegt bij een open besluit dat melden nog geen goedkeuring is", () => {
    const uit = statusRegels({ extra_gemeld: true, regels: [regel({ uitgevoerd: 8, meerwerk_status: "open" })] }, "Circet");
    expect(uit).toContain("Er is nog geen besluit over het meerwerk. Melden bij de uitvoerder is nog geen goedkeuring.");
    const nietGemeld = statusRegels({ extra_gemeld: false, regels: [regel({ uitgevoerd: 8, meerwerk_status: "open" })] }, "Circet");
    expect(nietGemeld).toContain("Het extra werk is nog niet gemeld bij de uitvoerder van Circet.");
  });

  it("houdt akkoord van kantoor los van het meerwerkbesluit", () => {
    const uit = statusRegels({ extra_gemeld: true, regels: [regel({ uitgevoerd: 8, meerwerk_status: "afgewezen", akkoord: true })] }, "Circet");
    expect(uit).toContain("Meerwerk afgewezen. De extra stuks tellen niet mee.");
    expect(uit).toContain("Kantoor heeft akkoord gegeven.");
    expect(statusRegels({ extra_gemeld: null, regels: [regel({})] }, "Circet")).toEqual(["Je aantallen zijn doorgegeven.", "Kantoor heeft nog geen akkoord gegeven."]);
  });
});

describe("foutmelding: oude appnaam en console", () => {
  it("vervangt oude appnamen alleen als heel woord", () => {
    expect(metWerkboekNaam("Kon urenapp-data niet laden")).toBe("Kon Werkboek-data niet laden");
    expect(metWerkboekNaam("Dit project staat al in het Urenboek.")).toBe("Dit project staat al in Werkboek.");
    expect(metWerkboekNaam("De urenapp kent deze monteur niet")).toBe("Werkboek kent deze monteur niet");
    expect(metWerkboekNaam("Veld urenapp_project_id ontbreekt")).toBe("Veld urenapp_project_id ontbreekt");
    expect(metWerkboekNaam("Kop x-urenapp-secret ontbreekt")).toBe("Kop x-urenapp-secret ontbreekt");
    expect(metWerkboekNaam("Deze urenboeking is al goedgekeurd")).toBe("Deze urenboeking is al goedgekeurd");
  });

  it("past de naam toe op een Nederlandse servermelding", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(foutTekst({ message: "Kon urenapp-data niet laden" }, "x")).toBe("Kon Werkboek-data niet laden");
  });

  it("schrijft geen object of gevoelige gegevens naar de console", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const fout = Object.assign(new Error("Key (email)=(jan.jansen@voorbeeld.nl) already exists, token eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.abc, bsn 123456782, https://x.nl/pad?apikey=geheim"), {
      code: "23505", status: 409, context: { headers: { authorization: "Bearer geheim" } }, wachtwoord: "Geheim123",
    });
    foutTekst(fout, "x");
    expect(spy).toHaveBeenCalledTimes(1);
    const args = spy.mock.calls[0];
    expect(args.every((a) => typeof a === "string")).toBe(true);
    const tekst = args.join(" ");
    expect(tekst).toContain("code 23505");
    expect(tekst).toContain("status 409");
    for (const geheim of ["jan.jansen", "voorbeeld.nl", "eyJ", "123456782", "apikey", "geheim", "Geheim123", "Bearer"]) expect(tekst).not.toContain(geheim);
  });

  it("kort de diagnose in en blijft bruikbaar", () => {
    expect(veiligeDiagnose({ message: "Invalid login credentials", status: 400 })).toBe("status 400: Invalid login credentials");
    expect(schoonDiagnoseTekst("a".repeat(500)).length).toBeLessThanOrEqual(200);
    expect(veiligeDiagnose({})).toBe("onbekende fout");
  });
});

describe("klembord", () => {
  it("meldt alleen succes als kopiëren echt lukte", async () => {
    const zet = (clipboard: unknown) => Object.defineProperty(navigator, "clipboard", { value: clipboard, configurable: true });
    zet({ writeText: vi.fn(() => Promise.resolve()) });
    expect(await kopieerTekst("https://x/contract")).toBe(true);
    zet({ writeText: vi.fn(() => Promise.reject(new Error("NotAllowedError"))) });
    expect(await kopieerTekst("https://x/contract")).toBe(false);
    zet(undefined);
    expect(await kopieerTekst("https://x/contract")).toBe(false);
  });
});
