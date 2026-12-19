// Wat de gebruiker leest over de actualiteit van de planning. Nooit "bijgewerkt" zonder geslaagde keer ophalen.
export type SyncToon = "actueel" | "bezig" | "offline" | "fout" | "verouderd";
export interface SyncInvoer { bijgewerktOp: number | null; offline: boolean; fout: boolean; bezig: boolean; nu: number }

export const VEROUDERD_NA = 5 * 60 * 1000;

function tijdTekst(t: number, nu: number): string {
  const d = new Date(t), n = new Date(nu);
  const tijd = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  if (d.toDateString() === n.toDateString()) return tijd;
  const maand = ["jan", "feb", "mrt", "apr", "mei", "jun", "jul", "aug", "sep", "okt", "nov", "dec"][d.getMonth()];
  return `${d.getDate()} ${maand} ${tijd}`;
}

export function syncTekst(i: SyncInvoer): { toon: SyncToon; tekst: string } {
  const laatst = i.bijgewerktOp ? `laatst bijgewerkt ${tijdTekst(i.bijgewerktOp, i.nu)}` : "nog niet bijgewerkt";
  if (i.offline) return { toon: "offline", tekst: `Offline · ${laatst}` };
  if (i.fout) return { toon: "fout", tekst: `Bijwerken mislukt · ${laatst}` };
  if (i.bezig) return { toon: "bezig", tekst: i.bijgewerktOp ? `Bijwerken… · ${laatst}` : "Planning laden…" };
  if (!i.bijgewerktOp) return { toon: "verouderd", tekst: "Nog niet bijgewerkt" };
  if (i.nu - i.bijgewerktOp > VEROUDERD_NA) return { toon: "verouderd", tekst: `Niet actueel · ${laatst}` };
  return { toon: "actueel", tekst: `Bijgewerkt ${tijdTekst(i.bijgewerktOp, i.nu)}` };
}
