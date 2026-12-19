// PDF en Excel van een productie-overzicht of order. Het document bevat precies de kolommen uit `ExportDocument`:
// zonder bedragen bestaan de prijskolommen niet. Bestanden worden alleen op het toestel van de gebruiker gemaakt.
import type { ExportDocument } from "./bestek";

const euro = (n: number) => new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR" }).format(n);
const getal = (n: number) => new Intl.NumberFormat("nl-NL", { maximumFractionDigits: 2 }).format(n);
const cel = (doc: ExportDocument, kolom: number, waarde: string | number) =>
  typeof waarde !== "number" ? waarde : doc.metBedragen && kolom >= doc.kolommen.length - 2 ? euro(waarde) : getal(waarde);

function bewaar(blob: Blob, naam: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = naam; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const bestandsnaam = (titel: string, ext: string) => `${titel.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}.${ext}`;

export async function exportPdf(doc: ExportDocument) {
  const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  pdf.setFontSize(15); pdf.text(doc.titel, 14, 16);
  pdf.setFontSize(9.5); doc.regels.forEach((r, i) => pdf.text(r, 14, 23 + i * 5));
  autoTable(pdf, {
    startY: 26 + doc.regels.length * 5,
    head: [doc.kolommen],
    body: doc.rijen.map((rij) => rij.map((w, i) => cel(doc, i, w))),
    foot: doc.totaal ? [doc.totaal.map((w, i) => cel(doc, i, w))] : undefined,
    styles: { fontSize: 8.5, cellPadding: 1.8, overflow: "linebreak" },
    headStyles: { fillColor: [12, 42, 74] }, footStyles: { fillColor: [230, 236, 243], textColor: 20, fontStyle: "bold" },
    margin: { left: 14, right: 14 },
    didDrawPage: () => { pdf.setFontSize(8); pdf.text(`Pagina ${pdf.getNumberOfPages()}`, pdf.internal.pageSize.getWidth() - 14, pdf.internal.pageSize.getHeight() - 8, { align: "right" }); },
  });
  bewaar(pdf.output("blob"), bestandsnaam(doc.titel, "pdf"));
}

export async function exportExcel(doc: ExportDocument) {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Productie");
  ws.addRow([doc.titel]).font = { bold: true, size: 14 };
  doc.regels.forEach((r) => ws.addRow([r]));
  ws.addRow([]);
  ws.addRow(doc.kolommen).font = { bold: true };
  doc.rijen.forEach((r) => ws.addRow(r));
  if (doc.totaal) ws.addRow(doc.totaal).font = { bold: true };
  ws.columns.forEach((c, i) => { c.width = [16, 28, 30, 12, 46, 13, 10, 12, 14][i] ?? 14; });
  if (doc.metBedragen) [doc.kolommen.length - 1, doc.kolommen.length].forEach((k) => { ws.getColumn(k).numFmt = '€ #,##0.00'; });
  const buf = await wb.xlsx.writeBuffer();
  bewaar(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), bestandsnaam(doc.titel, "xlsx"));
}
