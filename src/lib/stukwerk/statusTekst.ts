// Alleen weergave: waar een doorgegeven stukwerkmelding nu staat.
// Vier dingen blijven apart: doorgegeven, melding bij de uitvoerder, meerwerkbesluit en akkoord van kantoor.
import { typeNaam } from "./notitie";
import type { Melding } from "./regels";

export function statusRegels(m: Pick<Melding, "regels" | "extra_gemeld">, opdrachtgever: string): string[] {
  const extra = m.regels.filter((r) => r.uitgevoerd > r.gepland);
  const uit: string[] = ["Je aantallen zijn doorgegeven."];
  if (extra.length) {
    // Gemeld is een feit; of het meerwerk is goedgekeurd staat in de regels hieronder.
    uit.push(m.extra_gemeld === true
      ? `Het extra werk is gemeld bij de uitvoerder van ${opdrachtgever}.`
      : `Het extra werk is nog niet gemeld bij de uitvoerder van ${opdrachtgever}.`);
    const besluit = (s: string) => (s === "goedgekeurd" || s === "afgewezen" ? s : "open");
    const soorten = new Set(extra.map((r) => besluit(r.meerwerk_status)));
    if (soorten.size === 1) {
      const s = [...soorten][0];
      uit.push(s === "goedgekeurd" ? "Meerwerk goedgekeurd."
        : s === "afgewezen" ? "Meerwerk afgewezen. De extra stuks tellen niet mee."
        : m.extra_gemeld === true ? "Er is nog geen besluit over het meerwerk. Melden bij de uitvoerder is nog geen goedkeuring."
        : "Er is nog geen besluit over het meerwerk.");
    } else {
      // Gemengd: per type zeggen wat er is besloten.
      for (const r of extra) {
        const s = besluit(r.meerwerk_status);
        uit.push(`${typeNaam(r.type)}: ${s === "goedgekeurd" ? "meerwerk goedgekeurd."
          : s === "afgewezen" ? "meerwerk afgewezen, de extra stuks tellen niet mee."
          : "nog geen besluit over het meerwerk."}`);
      }
    }
  }
  const akkoord = m.regels.filter((r) => r.akkoord).length;
  uit.push(akkoord === 0 ? "Kantoor heeft nog geen akkoord gegeven." : akkoord === m.regels.length ? "Kantoor heeft akkoord gegeven." : "Kantoor heeft op een deel akkoord gegeven.");
  return uit;
}
