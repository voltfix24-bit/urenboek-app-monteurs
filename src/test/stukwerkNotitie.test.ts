import { describe, it, expect } from "vitest";
import { blokPeriode, leesStukwerkNotitie } from "@/lib/stukwerk/notitie";
import { blokStatus, effectiefPlan, type StukwerkRij } from "@/lib/stukwerk/regels";

const aantallen = (n: string) => Object.fromEntries(leesStukwerkNotitie(n).items.map((i) => [i.type, i.aantal]));

describe("leesStukwerkNotitie", () => {
  it("leest één klus met mofcodes", () => {
    const p = leesStukwerkNotitie("Koud werk LS | 6 TEM-moffen en 6 LS-eindsluitingen\n… | Mofcodes: TEM 011 - TEM 007 - TEM 002 - TEM 013 - TEM 005 - TEM 009");
    expect(p.controleren).toBe(false);
    expect(p.montage).toBe("Koud werk LS");
    expect(p.items).toEqual([
      { type: "TEM", aantal: 6, codes: ["TEM 011", "TEM 007", "TEM 002", "TEM 013", "TEM 005", "TEM 009"] },
      { type: "ESL", aantal: 6, codes: [] },
    ]);
  });

  it("koppelt mofcodes op voorvoegsel en toont overig werk apart", () => {
    const p = leesStukwerkNotitie("Montage LS (warm) | 3 LS-verbindingsmoffen en 5 LS-eindmoffen; LS-kast verwijderen\n… | Mofcodes: EM 001 - EM 002 - VM 002");
    expect(p.items).toEqual([
      { type: "EM", aantal: 5, codes: ["EM 001", "EM 002"] },
      { type: "VM", aantal: 3, codes: ["VM 002"] },
    ]);
    expect(p.overig).toEqual(["LS-kast verwijderen"]);
  });

  it("laat mofcodes leeg als ze ontbreken en telt enkelvoud", () => {
    const p = leesStukwerkNotitie("Eindsluitingen MS (koud) | 2 MS-eindsluitingen; ook aarding slaan");
    expect(p.items).toEqual([{ type: "ESM", aantal: 2, codes: [] }]);
    expect(p.overig).toEqual(["Aarding slaan"]);
    expect(aantallen("Koud werk LS | 1 LS-eindmof")).toEqual({ EM: 1 });
  });

  it("telt twee bronregels in één cel per type op", () => {
    expect(aantallen("Koud werk LS | 1 LS-aftakmof en 2 LS-eindmoffen / 2 TEM-moffen en 1 LS-eindmof")).toEqual({ TEM: 2, EM: 3, AM: 1 });
  });

  it("twee klussen op één dag blijven apart", () => {
    const a = leesStukwerkNotitie("Koud werk LS | 6 TEM-moffen en 6 LS-eindsluitingen");
    const b = leesStukwerkNotitie("Koud werk LS | 1 LS-eindmof\n… | Mofcodes: EM 026");
    expect(a.items.map((i) => [i.type, i.aantal])).toEqual([["TEM", 6], ["ESL", 6]]);
    expect(b.items).toEqual([{ type: "EM", aantal: 1, codes: ["EM 026"] }]);
  });

  it("herkent een bloktotaal en verdeelt het niet per dag", () => {
    const n = "Koud werk LS | Bloktotaal (24-02 t/m 26-02, 3 geplande dagen; dagverdeling niet opgegeven): 4 TEM-moffen en 2 LS-eindmoffen";
    const p = leesStukwerkNotitie(n);
    expect(p.blok).toEqual({ van: "24-02", tot: "26-02", dagen: 3 });
    expect(p.controleren).toBe(false);
    expect(aantallen(n)).toEqual({ TEM: 4, EM: 2 });
    expect(blokPeriode(p.blok!, "2027-02-25")).toEqual({ van: "2027-02-24", tot: "2027-02-26" });
  });

  it("bloktotaal wordt één keer doorgegeven, op de laatste geplande dag", () => {
    const n = "Koud werk LS | Bloktotaal (24-02 t/m 26-02, 3 geplande dagen; dagverdeling niet opgegeven): 4 TEM-moffen";
    const rij = (id: string, datum: string): StukwerkRij => ({ planning_id: id, datum, project_id: "p1", activiteit: null, notitie: n, correcties: [] });
    const alle = [rij("a", "2027-02-24"), rij("b", "2027-02-25"), rij("c", "2027-02-26")];
    expect(blokStatus(alle[0], alle)).toMatchObject({ laatsteDag: "2027-02-26", isLaatsteDag: false });
    expect(blokStatus(alle[2], alle)).toMatchObject({ isLaatsteDag: true, dagen: ["2027-02-24", "2027-02-25", "2027-02-26"] });
  });

  it.each([
    ["geen expliciet aantal", "Koud werk LS | TEM-moffen maken"],
    ["+2 zonder type", "Koud werk LS | 3 TEM-moffen +2"],
    ["niet nogmaals optellen", "Koud werk LS | 3 TEM-moffen (niet nogmaals optellen)"],
    ["richting niet bevestigd", "Koud werk LS | 2 LS-eindmoffen, richting niet bevestigd"],
    ["lege notitie", ""],
    ["alleen overig werk", "Koud werk LS | kabel omklappen"],
  ])("zet op controleren bij %s en verzint geen aantallen", (_naam, notitie) => {
    const p = leesStukwerkNotitie(notitie);
    expect(p.controleren).toBe(true);
    expect(p.items).toEqual([]);
    expect(p.controleReden).toBeTruthy();
  });

  it("aanvulling van kantoor vervangt een notitie die gecontroleerd moet worden", () => {
    const p = effectiefPlan({ notitie: "Koud werk LS | TEM-moffen maken", correcties: [{ type: "TEM", aantal: 4 }] });
    expect(p.controleren).toBe(false);
    expect(p.items).toEqual([{ type: "TEM", aantal: 4, codes: [] }]);
  });
});
