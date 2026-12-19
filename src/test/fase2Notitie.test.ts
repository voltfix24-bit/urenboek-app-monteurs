import { describe, it, expect } from "vitest";
import { leesStukwerkNotitie, mofcodeSignalen, type StukwerkPlan } from "@/lib/stukwerk/notitie";
import { blokStatus, doorgeefHints, effectiefPlan, maakLijnen, verschilTekst, type StukwerkRij } from "@/lib/stukwerk/regels";
import { berekenWeekproductie, weekStartVan, type WeekInvoer } from "@/lib/stukwerk/weekproductie";

// Verzonnen notities in de vorm van de gecontroleerde bronregels; geen echte adressen, namen of tarieven.
const stuks = (p: StukwerkPlan) => Object.fromEntries(p.items.map((i) => [i.type, i.aantal]));
const PERIODE = "Bloktotaal (24-02 t/m 26-02, 3 geplande dagen; dagverdeling niet opgegeven)";
const CODES_BLOK = "Mofcodes: VM 084 - EM 087 - VM 066 - EM 062 - TEM 067 - EM 073 - VM 076 - AM 050 - AM 047 - TEM 065 - TEM 063 - TEM 071 - TEM 053 - TEM 056 - TEM 052 - EM 048";
const DUBBEL = `Koud werk LS | ${PERIODE}: 3 LS-verbindingsmoffen, 3 LS-eindmoffen, 1 TEM-mof en 4 LS-eindsluitingen / ${PERIODE}: 2 LS-aftakmoffen, 1 LS-eindmof, 6 TEM-moffen en 4 LS-eindsluitingen\n${CODES_BLOK}`;

describe("notitievormen die niet meer onnodig blokkeren", () => {
  it("kabel omklappen met lengte is een aparte taak, geen stuk", () => {
    const p = leesStukwerkNotitie("Montage MS (warm) | 2 MS-verbindingsmoffen; gepland kabel omklappen (10 m)");
    expect(p.controleren).toBe(false);
    expect(stuks(p)).toEqual({ VMM: 2 });
    expect(p.overig).toEqual(["Kabel omklappen (10 m)"]);
  });

  it("demontage met nummer staat apart en telt niet als stuk", () => {
    const p = leesStukwerkNotitie("Montage LS (warm) | 1 LS-eindmof en 1 LS-eindsluiting; bestaande eindsluiting 520105 demonteren");
    expect(p.controleren).toBe(false);
    expect(stuks(p)).toEqual({ EM: 1, ESL: 1 });
    expect(p.overig).toEqual(["Bestaande eindsluiting 520105 demonteren"]);
  });

  it("de duplicaatnotitie over het demontagenummer is alleen voor kantoor en telt niets dubbel", () => {
    const p = leesStukwerkNotitie("Montage LS (warm) | 3 LS-eindmoffen en 1 LS-verbindingsmof; 3 eindsluitingen demonteren en LS-kast verwijderen. Code 520137 staat ook bij Voorbeeldstraat: niet dubbel tellen");
    expect(p.controleren).toBe(false);
    expect(stuks(p)).toEqual({ EM: 3, VM: 1 });
    expect(p.overig).toEqual(["3 eindsluitingen demonteren", "LS-kast verwijderen"]);
    expect(p.intern).toEqual(["Code 520137 staat ook bij Voorbeeldstraat: niet dubbel tellen"]);
    expect(p.overig.join(" ")).not.toMatch(/dubbel|Code/);
  });

  it("geen generieke versoepeling: 'niet dubbel tellen' zonder die vorm of zonder demontage blijft blokkeren", () => {
    expect(leesStukwerkNotitie("Montage LS | 3 LS-eindmoffen; niet dubbel tellen").controleren).toBe(true);
    expect(leesStukwerkNotitie("Montage LS | 3 LS-eindmoffen. Code 520137 staat ook bij Voorbeeldstraat: niet dubbel tellen").controleren).toBe(true);
  });

  it("een mofcode of kabelreferentie na het aantal blijft bij het juiste type en wordt ontdubbeld", () => {
    const a = leesStukwerkNotitie("Koud werk LS | 1 LS-eindmof (EM 111)\nMofcodes: EM 111");
    expect(a.items).toEqual([{ type: "EM", aantal: 1, codes: ["EM 111"] }]);
    const b = leesStukwerkNotitie("Montage LS (warm) | 1 LS-eindsluiting (00AQB383)");
    expect(b.items).toEqual([{ type: "ESL", aantal: 1, codes: [], referenties: ["00AQB383"] }]);
    const c = leesStukwerkNotitie("Koud werk LS | 2 LS-aftakmoffen, 3 LS-eindmoffen en 1 LS-eindsluiting (00AQB387)");
    expect(stuks(c)).toEqual({ EM: 3, AM: 2, ESL: 1 });
    expect(c.items.find((i) => i.type === "ESL")?.referenties).toEqual(["00AQB387"]);
  });

  it("uit een code wordt nooit een stuk afgeleid", () => {
    const p = leesStukwerkNotitie("Koud werk LS | LS-eindmof EM 111\nMofcodes: EM 111");
    expect(p.controleren).toBe(true);
    expect(p.items).toEqual([]);
    expect(p.codes).toEqual({ EM: ["EM 111"] });
    expect(leesStukwerkNotitie("Koud werk LS | 1 LS-eindmof (VM 111)").controleren).toBe(true);
  });

  it("een oplaadpaal is een overige werkzaamheid buiten de acht typen", () => {
    const p = leesStukwerkNotitie("Montage LS (warm) | 2 LS-aftakmoffen, 3 LS-eindmoffen, 1 LS-eindsluiting en 1 oplaadpaal");
    expect(p.controleren).toBe(false);
    expect(stuks(p)).toEqual({ EM: 3, AM: 2, ESL: 1 });
    expect(p.overig).toEqual(["1 oplaadpaal"]);
  });

  it("de bronnotitie vult taken en referenties aan en telt niet dubbel", () => {
    const p = leesStukwerkNotitie("Montage LS (warm) | 1 LS-eindmof en 1 LS-eindsluiting; bestaande kabelafwerking demonteren\nMofcodes: EM 017\nBronnotitie: 1 LS-eindmof en 1 LS-eindsluiting; bestaande eindsluiting 520105 demonteren");
    expect(stuks(p)).toEqual({ EM: 1, ESL: 1 });
    expect(p.overig).toEqual(["Bestaande eindsluiting 520105 demonteren"]);
    const q = leesStukwerkNotitie("Montage LS (warm) | 1 LS-eindsluiting\nBronnotitie: 1 LS-eindsluiting (00AQB383)");
    expect(q.items).toEqual([{ type: "ESL", aantal: 1, codes: [], referenties: ["00AQB383"] }]);
    expect(leesStukwerkNotitie("Montage LS | 2 LS-eindmoffen\nBronnotitie: 3 LS-eindmoffen").controleReden).toMatch(/verschillende aantallen/);
  });

  it("intern commentaar staat nooit bij de taken van de monteur; inschakelen blijft een eigen instructie", () => {
    const p = leesStukwerkNotitie(`Koud werk LS | ${PERIODE}: 1 LS-eindmof en 6 LS-eindsluitingen; inschakelen volgens bronblok`);
    expect(p.controleren).toBe(false);
    expect(p.overig).toEqual(["Inschakelen"]);
    expect(leesStukwerkNotitie("Montage LS (warm) | 6 LS-eindsluitingen; bron noemt ook inschakelen").overig).toEqual(["Inschakelen"]);
    const q = leesStukwerkNotitie("Montage LS | 2 LS-eindmoffen; volgens bronregel overgenomen");
    expect(q.overig).toEqual([]);
    expect(q.intern).toEqual(["Volgens bronregel overgenomen"]);
  });
});

describe("twee bloktotalen in één notitie", () => {
  it("telt per type één keer op bij dezelfde periode, verschillende regels en sluitende mofcodes", () => {
    const p = leesStukwerkNotitie(DUBBEL);
    expect(p.controleren).toBe(false);
    expect(stuks(p)).toEqual({ VM: 3, EM: 4, TEM: 7, AM: 2, ESL: 8 });
    expect(p.blok).toEqual({ van: "24-02", tot: "26-02", dagen: 3 });
  });

  it("de som telt één keer, op de laatste geplande dag, en nooit per dag", () => {
    const rij = (id: string, datum: string): WeekInvoer => ({ planning_id: id, medewerker_id: "m", datum, project_id: "p", activiteit: null, notitie: DUBBEL, correcties: [], locatie: "Testlocatie", melding: null });
    const invoer = [rij("c", "2027-02-26"), rij("a", "2027-02-24"), rij("b", "2027-02-25")];
    const wp = berekenWeekproductie(invoer, weekStartVan("2027-02-24"));
    expect(wp.klussenTotaal).toBe(1);
    expect(wp.gepland).toBe(24);
    expect(wp.klussen[0]).toMatchObject({ datum: "2027-02-26", planning_id: "c", blok: true });
    expect(blokStatus(invoer[1], invoer)).toMatchObject({ isLaatsteDag: false, laatsteDag: "2027-02-26", laatsteId: "c" });
  });

  it.each([
    ["identieke regels", `K | ${PERIODE}: 3 LS-eindmoffen / ${PERIODE}: 3 LS-eindmoffen\nMofcodes: EM 001 - EM 002 - EM 003 - EM 004 - EM 005 - EM 006`],
    ["afwijkende periodes", `K | ${PERIODE}: 3 LS-eindmoffen / Bloktotaal (24-02 t/m 27-02, 4 geplande dagen; dagverdeling niet opgegeven): 1 LS-eindmof\nMofcodes: EM 001 - EM 002 - EM 003 - EM 004`],
    ["mofcodes die niet aansluiten", `K | ${PERIODE}: 3 LS-eindmoffen / ${PERIODE}: 1 LS-eindmof\nMofcodes: EM 001 - EM 002 - EM 003`],
    ["geen mofcodes", `K | ${PERIODE}: 3 LS-eindmoffen / ${PERIODE}: 1 TEM-mof`],
    ["een regel zonder aantal", `K | ${PERIODE}: 3 LS-eindmoffen / ${PERIODE}: inschakelen\nMofcodes: EM 001 - EM 002 - EM 003`],
    ["drie regels", `K | ${PERIODE}: 1 LS-eindmof / ${PERIODE}: 1 TEM-mof / ${PERIODE}: 1 TAM-mof\nMofcodes: EM 001 - TEM 002 - TAM 003`],
  ])("blijft blokkeren bij %s", (_naam, notitie) => {
    const p = leesStukwerkNotitie(notitie);
    expect(p.controleren).toBe(true);
    expect(p.items).toEqual([]);
  });
});

describe("uitdrukkelijke twijfel blijft altijd blokkeren", () => {
  it.each([
    ["richting niet bevestigd in de bronnotitie", "Montage LS | 2 LS-eindmoffen en 1 LS-verbindingsmof; eerst afstemmen\nMofcodes: VM 029 - EM 034 - EM 040\nBronnotitie: 2 LS-eindmoffen, 1 LS-verbindingsmof en 1 LS-eindsluiting (‘(de)monteren’ in bron; richting niet bevestigd)"],
    ["niet nogmaals optellen", "Koud werk LS | LS-eindmof EM 111; zelfde mofcode als bronregel 120, niet nogmaals optellen"],
    ["aantal niet expliciet", "Montage LS | LS-eindsluitingen bij drie genoemde kabelreferenties (00AQB396, 00AQB397, 00AQB398); aantal niet expliciet"],
    ["+2 zonder type", "Koud werk LS | 3 LS-eindmoffen en 3 TEM-moffen; inschakelen volgens bron\nBronnotitie: 3 LS-eindmoffen en 3 TEM-moffen; ‘+2’ zonder type in bron, niet meegeteld"],
    ["los +2", "Koud werk LS | 3 TEM-moffen +2"],
    ["bronblok noemt ook 2 OVM", `Eindsluitingen MS | ${PERIODE}: 2 MS-eindsluitingen\nBronnotitie: ${PERIODE}: 2 MS-eindsluitingen; bronblok noemt ook 2 OVM`],
    ["onbekende tekst tussen haakjes na een stuk", "Koud werk LS | 2 LS-eindmoffen (misschien)"],
    ["een vraagteken bij het aantal", "Koud werk LS | 2 LS-eindmoffen?"],
    ["het woord onzeker", "Koud werk LS | 2 LS-eindmoffen; onzeker"],
    ["een extra regel met aantallen", "Koud werk LS | 2 LS-eindmoffen\nOpmerking: 3 LS-eindmoffen volgens uitvoerder"],
  ])("%s", (_naam, notitie) => {
    const p = leesStukwerkNotitie(notitie);
    expect(p.controleren).toBe(true);
    expect(p.items).toEqual([]);
    expect(p.controleReden).toBeTruthy();
    // Twijfel staat nooit als taak bij de monteur.
    expect(p.overig.join(" ")).not.toMatch(/bron|optellen|expliciet|zonder type|\+2/i);
  });

  it("een aanvulling van kantoor is leidend en houdt de mofcodes uit de notitie erbij", () => {
    const p = effectiefPlan({ notitie: "Koud werk LS | LS-eindmof EM 111; zelfde mofcode als bronregel 120, niet nogmaals optellen\nMofcodes: EM 111", correcties: [{ type: "EM", aantal: 1 }] });
    expect(p.controleren).toBe(false);
    expect(p.items).toEqual([{ type: "EM", aantal: 1, codes: ["EM 111"] }]);
    expect(p.intern.length).toBeGreaterThan(0);
  });
});

describe("mofcodesignaal voor kantoor", () => {
  it("meldt codes van een niet gepland type en te weinig codes, zonder iets te verplaatsen", () => {
    const p = leesStukwerkNotitie("Koud werk LS | 6 TEM-moffen\nMofcodes: TEM 001 - TEM 002 - TEM 003 - TEM 004 - EM 005 - EM 006");
    expect(p.controleren).toBe(false);
    expect(stuks(p)).toEqual({ TEM: 6 });
    expect(mofcodeSignalen(p).map((s) => s.tekst)).toEqual(["2 EM-codes zonder geplande LS-eindmof", "6 TEM-moffen gepland, 4 TEM-codes"]);
    expect(p.items[0].codes).toHaveLength(4);
  });

  it("meldt een eindmof zonder code en blokkeert daar niet op", () => {
    const p = leesStukwerkNotitie("Montage LS (warm) | 1 LS-eindmof en LS-kast verwijderen");
    expect(p.controleren).toBe(false);
    expect(mofcodeSignalen(p).map((s) => s.tekst)).toEqual(["1 LS-eindmof zonder mofcode"]);
  });

  it("geen signaal als de codes aansluiten of het type geen mofcodes kent", () => {
    expect(mofcodeSignalen(leesStukwerkNotitie("K | 2 TEM-moffen en 3 LS-eindsluitingen\nMofcodes: TEM 001 - TEM 002"))).toEqual([]);
    expect(mofcodeSignalen(leesStukwerkNotitie("E | 2 MS-eindsluitingen"))).toEqual([]);
  });
});

describe("blok: zelfde project en precies dezelfde notitie, zoals de server", () => {
  const BLOK = `Koud werk LS | ${PERIODE}: 4 TEM-moffen`;
  const ANDER = `Montage LS (warm) | ${PERIODE}: 2 LS-eindmoffen`;
  const rij = (id: string, datum: string, notitie: string, project = "p1"): StukwerkRij => ({ planning_id: id, datum, project_id: project, activiteit: null, notitie, correcties: [] });
  const alle = [
    rij("a1", "2027-02-24", BLOK), rij("a2", "2027-02-25", `  ${BLOK}  `), rij("a3", "2027-02-26", BLOK),
    // Zelfde adres en zelfde dagen, maar een andere activiteit met een eigen blok dat eerder eindigt.
    rij("b1", "2027-02-24", ANDER), rij("b2", "2027-02-25", ANDER),
    // Losse klus op de laatste dag van het eerste blok, met een id dat vóór a3 sorteert.
    rij("a0", "2027-02-26", "Koud werk LS | 1 LS-eindmof"),
    rij("z9", "2027-02-27", BLOK, "p2"),
  ];

  it.each([["gewone volgorde", alle], ["omgekeerde volgorde", [...alle].reverse()]])("wijst naar de juiste laatste dag en planningsregel (%s)", (_n, lijst) => {
    expect(blokStatus(alle[0], lijst)).toMatchObject({ laatsteDag: "2027-02-26", laatsteId: "a3", isLaatsteDag: false, dagen: ["2027-02-24", "2027-02-25", "2027-02-26"] });
    expect(blokStatus(alle[2], lijst)).toMatchObject({ isLaatsteDag: true, laatsteId: "a3" });
    expect(blokStatus(alle[3], lijst)).toMatchObject({ laatsteDag: "2027-02-25", laatsteId: "b2", isLaatsteDag: false });
    expect(blokStatus(alle[4], lijst)).toMatchObject({ isLaatsteDag: true });
    expect(blokStatus(alle[5], lijst)).toBeNull();
  });

  it("twee regels van hetzelfde blok op de laatste dag: er is er maar één waar je doorgeeft", () => {
    const lijst = [...alle, rij("a4", "2027-02-26", BLOK)].reverse();
    expect(blokStatus(lijst.find((r) => r.planning_id === "a3")!, lijst)).toMatchObject({ isLaatsteDag: true, laatsteId: "a3" });
    expect(blokStatus(lijst.find((r) => r.planning_id === "a4")!, lijst)).toMatchObject({ isLaatsteDag: false, laatsteId: "a3" });
  });

  it("de weektelling gebruikt dezelfde blokken, ook in omgekeerde volgorde en over de weekgrens", () => {
    const invoer = (lijst: StukwerkRij[]): WeekInvoer[] => lijst.map((r) => ({ ...r, medewerker_id: "m", locatie: "Zelfde adres", melding: null }));
    for (const lijst of [alle, [...alle].reverse()]) {
      const wp = berekenWeekproductie(invoer(lijst), weekStartVan("2027-02-24"));
      expect(wp.klussen.map((k) => [k.planning_id, k.datum])).toEqual([["b2", "2027-02-25"], ["a0", "2027-02-26"], ["a3", "2027-02-26"], ["z9", "2027-02-27"]]);
      expect(wp.gepland).toBe(2 + 1 + 4 + 4);
    }
    const over = [rij("x1", "2027-02-26", `K | Bloktotaal (26-02 t/m 01-03, 2 geplande dagen; dagverdeling niet opgegeven): 3 TAM-moffen`), rij("x2", "2027-03-01", `K | Bloktotaal (26-02 t/m 01-03, 2 geplande dagen; dagverdeling niet opgegeven): 3 TAM-moffen`)];
    expect(blokStatus(over[0], [...over].reverse())).toMatchObject({ laatsteDag: "2027-03-01", laatsteId: "x2" });
    expect(berekenWeekproductie(invoer(over), weekStartVan("2027-02-26")).gepland).toBe(0);
    expect(berekenWeekproductie(invoer(over), weekStartVan("2027-03-01")).gepland).toBe(3);
  });
});

describe("doorgeven: volgens planning of aantallen aanpassen", () => {
  const gepland = [{ type: "TEM" as const, aantal: 6 }];

  it("5 in plaats van 6 TEM plus 1 extra eindmof vraagt de reden én de melding tegelijk", () => {
    const lijnen = maakLijnen(gepland, { TEM: 5, EM: 1 });
    expect(lijnen.map(verschilTekst)).toEqual(["TEM-mof: 5 in plaats van 6 (1 minder)", "LS-eindmof: 1, niet gepland (1 extra)"]);
    const basis = { uitkomst: "aanpassen" as const, lijnen, reden: "", gemeld: null, bijWie: "" };
    expect(doorgeefHints(basis)).toEqual(["Vul kort in waarom er werk is blijven liggen.", "Geef aan of je het extra werk bij de uitvoerder hebt gemeld."]);
    expect(doorgeefHints({ ...basis, reden: "Kabel niet vrij", gemeld: true })).toEqual(["Vul in bij wie je het extra werk hebt gemeld."]);
    expect(doorgeefHints({ ...basis, reden: "Kabel niet vrij", gemeld: true, bijWie: "Uitvoerder" })).toEqual([]);
    expect(doorgeefHints({ ...basis, reden: "Kabel niet vrij", gemeld: false })).toEqual([]);
  });

  it("aanpassen zonder verschil kan niet; nul met reden kan wel", () => {
    expect(doorgeefHints({ uitkomst: "aanpassen", lijnen: maakLijnen(gepland, { TEM: 6 }), reden: "", gemeld: null, bijWie: "" })).toHaveLength(1);
    const nul = maakLijnen(gepland, { TEM: 0 });
    expect(nul).toEqual([{ type: "TEM", gepland: 6, uitgevoerd: 0, verschil: -6, extra: false }]);
    expect(doorgeefHints({ uitkomst: "aanpassen", lijnen: nul, reden: "Geen toegang", gemeld: null, bijWie: "" })).toEqual([]);
  });

  it("het verschil rekent met het aantal dat nu gepland staat", () => {
    const act = { TEM: 5 };
    expect(maakLijnen([{ type: "TEM", aantal: 6 }], act)[0].verschil).toBe(-1);
    expect(maakLijnen([{ type: "TEM", aantal: 4 }], act)[0].verschil).toBe(1);
  });
});
