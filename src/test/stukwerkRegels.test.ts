import { describe, it, expect } from "vitest";
import { afgehandeld, akkoordAantal, doorgeefHint, magAkkoord, magMeerwerkBeoordelen, maakLijnen, meldingOpen, planningVerschoven, type MeldingRegel } from "@/lib/stukwerk/regels";
import { zonderStukwerk, stukwerkSleutel } from "@/lib/stukwerk/sleutels";

const regel = (o: Partial<MeldingRegel>): MeldingRegel => ({ id: "r", type: "TEM", gepland_bij_doorgeven: 6, gepland: 6, uitgevoerd: 6, akkoord: false, akkoord_aantal: null, meerwerk_status: "nvt", ...o });
const gepland = [{ type: "TEM" as const, aantal: 6 }, { type: "ESL" as const, aantal: 6 }];

describe("doorgeven", () => {
  it("minder van het ene en meer van het andere type kan in één klus", () => {
    const l = maakLijnen(gepland, { TEM: 5, ESL: 7, EM: 1 });
    expect(l.map((x) => [x.type, x.verschil, x.extra])).toEqual([["TEM", -1, false], ["EM", 1, true], ["ESL", 1, false]]);
  });

  it("reden is verplicht bij minder", () => {
    const lijnen = maakLijnen(gepland, { TEM: 5 });
    expect(doorgeefHint({ uitkomst: "aanpassen", lijnen, reden: " ", gemeld: null, bijWie: "" })).toBe("Vul kort in waarom er werk is blijven liggen.");
    expect(doorgeefHint({ uitkomst: "aanpassen", lijnen, reden: "Kabel niet vrijgegeven", gemeld: null, bijWie: "" })).toBeNull();
  });

  it("bij meer moet gemeld ja/nee, en bij ja de naam", () => {
    const lijnen = maakLijnen(gepland, { TEM: 7 });
    expect(doorgeefHint({ uitkomst: "aanpassen", lijnen, reden: "", gemeld: null, bijWie: "" })).toBe("Geef aan of je het extra werk bij de uitvoerder hebt gemeld.");
    expect(doorgeefHint({ uitkomst: "aanpassen", lijnen, reden: "", gemeld: true, bijWie: "" })).toBe("Vul in bij wie je het extra werk hebt gemeld.");
    expect(doorgeefHint({ uitkomst: "aanpassen", lijnen, reden: "", gemeld: true, bijWie: "Piet" })).toBeNull();
    expect(doorgeefHint({ uitkomst: "aanpassen", lijnen, reden: "", gemeld: false, bijWie: "" })).toBeNull();
  });

  it("volgens planning heeft niets extra nodig; zonder keuze kan niets", () => {
    const lijnen = maakLijnen(gepland, {});
    expect(doorgeefHint({ uitkomst: "plan", lijnen, reden: "", gemeld: null, bijWie: "" })).toBeNull();
    expect(doorgeefHint({ uitkomst: null, lijnen, reden: "", gemeld: null, bijWie: "" })).toBe("Kies eerst: volgens planning, of aantallen aanpassen.");
  });
});

describe("kantoor", () => {
  const extra = regel({ uitgevoerd: 7, meerwerk_status: "open" });

  it("niet gemeld: melding staat open en kantoor kan de extra stuks niet beoordelen of akkoord geven", () => {
    expect(meldingOpen({ extra_gemeld: false, regels: [extra] })).toBe(true);
    expect(magMeerwerkBeoordelen(extra, { extra_gemeld: false })).toBe(false);
    expect(magAkkoord(extra, { extra_gemeld: false })).toBe(false);
  });

  it("gemeld is nog geen goedkeuring: akkoord pas na het meerwerkbesluit", () => {
    expect(magMeerwerkBeoordelen(extra, { extra_gemeld: true })).toBe(true);
    expect(magAkkoord(extra, { extra_gemeld: true })).toBe(false);
    expect(magAkkoord(regel({ uitgevoerd: 7, meerwerk_status: "goedgekeurd" }), { extra_gemeld: true })).toBe(true);
  });

  it("een open melding blokkeert alleen de regels met extra stuks", () => {
    expect(magAkkoord(regel({ type: "ESL" }), { extra_gemeld: false })).toBe(true);
    expect(magAkkoord(regel({ uitgevoerd: 5 }), { extra_gemeld: false })).toBe(true);
  });

  it("afgewezen meerwerk telt alleen het geplande aantal", () => {
    expect(akkoordAantal(regel({ uitgevoerd: 7, meerwerk_status: "afgewezen" }))).toBe(6);
    expect(akkoordAantal(regel({ uitgevoerd: 7, meerwerk_status: "goedgekeurd" }))).toBe(7);
    expect(akkoordAantal(regel({ uitgevoerd: 5 }))).toBe(5);
  });

  it("na een besluit van kantoor kan de monteur niet meer wijzigen", () => {
    expect(afgehandeld({ regels: [regel({})] })).toBe(false);
    expect(afgehandeld({ regels: [regel({ akkoord: true })] })).toBe(true);
    expect(afgehandeld({ regels: [regel({ uitgevoerd: 7, meerwerk_status: "afgewezen" })] })).toBe(true);
  });

  it("toont wanneer het geplande aantal na het doorgeven is verschoven", () => {
    expect(planningVerschoven([{ type: "TEM", aantal: 5 }], [regel({})])).toEqual([{ type: "TEM", was: 6, nu: 5 }]);
    expect(planningVerschoven([{ type: "TEM", aantal: 6 }], [regel({})])).toEqual([]);
  });
});

describe("uren", () => {
  it("stukwerkregels tellen niet als uren; ander werk van dezelfde monteur wel", () => {
    const regels = [
      { medewerker_id: "khalil", project_id: "circet" },
      { medewerker_id: "khalil", project_id: "ander" },
      { medewerker_id: "collega", project_id: "circet" },
    ];
    expect(zonderStukwerk(regels, new Set([stukwerkSleutel("khalil", "circet")]))).toEqual([regels[1], regels[2]]);
    expect(zonderStukwerk(regels, new Set())).toEqual(regels);
  });
});
