import { describe, expect, it } from "vitest";
import { maakPdf } from "@/lib/stukwerk/bestekExport";
import type { ExportDocument } from "@/lib/stukwerk/bestek";

// Verzonnen documentgegevens; deze test downloadt niets en benadert geen backend.
const pdfBytes = async (doc: ExportDocument) => {
  const pdf = await maakPdf(doc);
  return { pdf, bron: Buffer.from(pdf.output("arraybuffer")).toString("latin1") };
};

describe("echte PDF-export", () => {
  it("zet de pijl in beide overgangsmoffen alleen voor PDF om naar leesbare tekst", async () => {
    const omschrijvingen = [
      "MS-overgangsmof XLPE 3×240 → 3×1×240 mm²",
      "MS-overgangsmof GPLK → XLPE",
    ];
    const doc: ExportDocument = {
      titel: "TerreVolt · Weekstaat test",
      regels: ["Week 3 2027", "Opdrachtgever: Test"],
      kolommen: ["Bestekcode", "Omschrijving"],
      rijen: omschrijvingen.map((omschrijving, i) => [i === 0 ? "B410050" : "B410090", omschrijving]),
      totaal: null,
      metBedragen: false,
    };
    const { bron } = await pdfBytes(doc);
    expect(bron).toContain(" naar ");
    expect(bron.match(/ naar /g)).toHaveLength(2);
    expect(bron).not.toContain("→");
    // Het brondocument blijft ongewijzigd: Excel en het scherm behouden de pijl.
    expect(doc.rijen[0][1]).toBe(omschrijvingen[0]);
    expect(doc.rijen[1][1]).toBe(omschrijvingen[1]);
  });

  it("zet het eindtotaal alleen op de laatste van meerdere pagina's en noemt TerreVolt", async () => {
    const doc: ExportDocument = {
      titel: "Weekstaat test",
      regels: ["TerreVolt", "Week 3 2027", "Opdrachtgever: Test"],
      kolommen: ["Datum", "Project / referentie", "Locatie", "Bestekcode", "Omschrijving", "Hoeveelheid", "Eenheid", "Tarief", "Regeltotaal"],
      rijen: Array.from({ length: 70 }, (_, i) => ["do 21 jan 2027", "Testproject", "Testlocatie", `TEST-${i + 1}`, "Verzonnen testpost", 1, "stuk", 1, 1]),
      totaal: ["Totaal", "", "", "", "", "", "", "", 70],
      metBedragen: true,
    };
    const { pdf, bron } = await pdfBytes(doc);
    expect(pdf.getNumberOfPages()).toBeGreaterThan(1);
    expect(bron).toContain("TerreVolt");
    expect(bron.match(/\(Totaal\) Tj/g)).toHaveLength(1);
  });
});
