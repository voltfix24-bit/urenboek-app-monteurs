import { describe, it, expect } from "vitest";

// Vaste kleurparen van de monteursstijl (tekst op ondergrond). Elk paar moet minstens 4,5:1 halen (WCAG AA).
const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a: string, b: string) => {
  const [hoog, laag] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hoog + 0.05) / (laag + 0.05);
};

const ACHTERGRONDEN = { pagina: "#0C2A4A", menubalk: "#0A2440", groep: "#123459", tegel: "#1A4675", kaart: "#14385E", actiefTab: "#18406A" };
const TEKST: [naam: string, kleur: string, op: (keyof typeof ACHTERGRONDEN)[]][] = [
  ["wit", "#FFFFFF", ["pagina", "menubalk", "groep", "tegel", "kaart", "actiefTab"]],
  ["secundair", "#C9DDF2", ["pagina", "groep", "tegel", "kaart"]],
  ["meta", "#9DB8D6", ["pagina", "menubalk", "groep", "tegel"]],
  ["groen (tekst)", "#7BD99A", ["pagina", "groep", "tegel"]],
  ["geel (tekst)", "#F5C84C", ["pagina", "groep"]],
  ["geel", "#F5B400", ["pagina", "groep"]],
  ["rood (tekst)", "#FF9C9C", ["pagina", "groep", "tegel"]],
  ["blauw (info)", "#85B7EB", ["groep"]],
];

describe("contrast van de monteursstijl", () => {
  for (const [naam, kleur, op] of TEKST) {
    it.each(op)(`${naam} op %s is minstens 4,5:1`, (bg) => {
      expect(contrast(kleur, ACHTERGRONDEN[bg])).toBeGreaterThanOrEqual(4.5);
    });
  }

  it.each([
    ["navy tekst op groene knop", "#081C33", "#18A84A"],
    ["navy tekst op geel", "#081C33", "#F5B400"],
    ["wit op rode knop", "#FFFFFF", "#C8343A"],
  ])("%s is minstens 4,5:1", (_n, fg, bg) => expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5));

  it.each([
    ["rand van invoerveld op groep", "#7FA0C6", "#123459"],
    ["rand van invoerveld op pagina", "#7FA0C6", "#0C2A4A"],
    ["actief menu-icoon op actief tabblad", "#18A84A", "#18406A"],
    ["witte focusrand op pagina", "#FFFFFF", "#0C2A4A"],
  ])("%s is minstens 3:1 (bedieningselement)", (_n, fg, bg) => expect(contrast(fg, bg)).toBeGreaterThanOrEqual(3));
});
