// Welke dagen een ziekmelding beslaat. Zuiver, zodat beide ziekmeldschermen dezelfde regel gebruiken.
import { format, parseISO } from "date-fns";
import { nl } from "date-fns/locale";
import { geldigeDatum, plusDagen } from "@/lib/datumNL";

/** `fout` is gevuld als de melding zo niet kan; `terug` is de eerste werkdag (null: alleen vandaag). */
export interface ZiekPeriode { ok: boolean; van: string; tot: string; terug: string | null; fout: string | null }

/**
 * `terug` is de eerste dag waarop je weer werkt en hoort dus niet meer bij de ziekmelding:
 * de afwezigheid loopt van vandaag tot en met de dag ervoor. Leeg betekent alleen vandaag.
 */
export function ziekPeriode(vandaag: string, terug: string): ZiekPeriode {
  const alleenVandaag = { van: vandaag, tot: vandaag, terug: null };
  if (!terug) return { ok: true, ...alleenVandaag, fout: null };
  const dag = geldigeDatum(terug);
  if (!dag) return { ok: false, ...alleenVandaag, fout: "Deze datum klopt niet. Kies een dag in de kalender." };
  if (dag <= vandaag) return { ok: false, ...alleenVandaag, fout: "Kies een dag na vandaag, of laat het veld leeg als je alleen vandaag ziek bent." };
  return { ok: true, van: vandaag, tot: plusDagen(dag, -1), terug: dag, fout: null };
}

const dag = (d: string) => format(parseISO(d), "EEEEEE d MMM", { locale: nl }).replace(/\./g, "");

/** Wat er precies in de planning komt te staan, in gewone woorden. */
export function ziekUitleg(p: ZiekPeriode): string {
  if (!p.ok) return p.fout ?? "";
  if (!p.terug) return `Je staat alleen vandaag (${dag(p.van)}) als ziek in de planning.`;
  if (p.van === p.tot) return `Je staat alleen vandaag (${dag(p.van)}) als ziek in de planning. Op ${dag(p.terug)} sta je weer als beschikbaar.`;
  return `Je staat van ${dag(p.van)} t/m ${dag(p.tot)} als ziek in de planning. Op ${dag(p.terug)} sta je weer als beschikbaar.`;
}
