import { differenceInDays, parseISO } from "date-fns";
import { valideer, profielSchema } from "@/lib/validatie";

/** Gegevens die een monteur zelf op zijn profiel aanvult. */
export type GegevenVeld = "telefoon" | "adres" | "geboortedatum" | "noodcontact";

export interface ProfielWaarden {
  telefoon?: string | null;
  adres?: string | null;
  geboortedatum?: string | null;
  noodcontact_naam?: string | null;
  noodcontact_tel?: string | null;
}

export const VELD_VOLGORDE: GegevenVeld[] = ["telefoon", "adres", "geboortedatum", "noodcontact"];

export const GEGEVEN_VELDEN: Record<GegevenVeld, { label: string; uitleg: string; placeholder: string }> = {
  telefoon: { label: "Telefoonnummer", uitleg: "Zo kan kantoor je bereiken als je planning verandert.", placeholder: "06 12345678" },
  adres: { label: "Adres", uitleg: "Nodig voor je contract en de reisafstand naar het werk.", placeholder: "Straat, huisnummer, plaats" },
  geboortedatum: { label: "Geboortedatum", uitleg: "Nodig voor je contract en je certificaten.", placeholder: "dd-mm-jjjj" },
  noodcontact: { label: "Noodcontact", uitleg: "Wie bellen we als er op het werk iets met je gebeurt?", placeholder: "Naam" },
};

const gevuld = (v: string | null | undefined) => !!v && v.trim().length > 0;

/** Welke gegevens ontbreken nog, in vaste volgorde. Noodcontact telt pas als naam én telefoon zijn ingevuld. */
export function ontbrekendeVelden(p: ProfielWaarden | null | undefined): GegevenVeld[] {
  if (!p) return [];
  const heeft: Record<GegevenVeld, boolean> = {
    telefoon: gevuld(p.telefoon),
    adres: gevuld(p.adres),
    geboortedatum: gevuld(p.geboortedatum),
    noodcontact: gevuld(p.noodcontact_naam) && gevuld(p.noodcontact_tel),
  };
  return VELD_VOLGORDE.filter((v) => !heeft[v]);
}

export function aandachtTitel(aantal: number): string {
  return `Nog ${aantal} ${aantal === 1 ? "gegeven" : "gegevens"} invullen`;
}

export function ontbrekendeNamen(velden: GegevenVeld[]): string {
  const tekst = velden.map((v) => GEGEVEN_VELDEN[v].label.toLowerCase()).join(", ");
  return tekst.charAt(0).toUpperCase() + tekst.slice(1);
}

const telefoonSchema = profielSchema.pick({ telefoon: true });
function telefoonFout(waarde: string): string | null {
  const r = valideer(telefoonSchema, { telefoon: waarde });
  return r.success ? null : r.errors.telefoon ?? "Vul een geldig telefoonnummer in.";
}

/**
 * Controleert één veld met dezelfde regels als de rest van het profiel en geeft
 * terug wat er opgeslagen moet worden. `b` is alleen het telefoonnummer van het noodcontact.
 */
export function valideerGegeven(veld: GegevenVeld, a: string, b: string, vandaag: string): { patch: Record<string, string> } | { fout: string } {
  const eerste = a.trim();
  const tweede = b.trim();
  if (!eerste) return { fout: "Vul dit veld in." };
  if (veld === "telefoon") {
    const fout = telefoonFout(eerste);
    return fout ? { fout } : { patch: { telefoon: eerste } };
  }
  if (veld === "adres") return { patch: { adres: eerste } };
  if (veld === "geboortedatum") {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(eerste) || Number.isNaN(parseISO(eerste).getTime()) || eerste >= vandaag || eerste < "1900-01-01") {
      return { fout: "Vul een geldige geboortedatum in." };
    }
    return { patch: { geboortedatum: eerste } };
  }
  if (!tweede) return { fout: "Vul ook het telefoonnummer in." };
  const fout = telefoonFout(tweede);
  return fout ? { fout } : { patch: { noodcontact_naam: eerste, noodcontact_tel: tweede } };
}

export function initialenVan(naam: string | null | undefined): string {
  const delen = (naam ?? "").trim().split(/\s+/).filter(Boolean);
  if (!delen.length) return "?";
  return (delen[0][0] + (delen.length > 1 ? delen[delen.length - 1][0] : "")).toUpperCase();
}

export const CERT_WAARSCHUWING_DAGEN = 60;

/** Korte regel voor de certificatenrij: aantal, en een waarschuwing bij verlopen of bijna verlopen. */
export function certificatenSamenvatting(certs: { vervaldatum: string | null }[], nu: Date): { tekst: string; toon: "leeg" | "ok" | "bijna" | "verlopen" } {
  if (!certs.length) return { tekst: "Nog niets toegevoegd", toon: "leeg" };
  const dagen = certs.filter((c) => c.vervaldatum).map((c) => differenceInDays(parseISO(c.vervaldatum!), nu));
  const verlopen = dagen.filter((d) => d < 0).length;
  const bijna = dagen.filter((d) => d >= 0 && d <= CERT_WAARSCHUWING_DAGEN).length;
  const basis = `${certs.length} toegevoegd`;
  if (verlopen) return { tekst: `${basis} · ${verlopen} verlopen`, toon: "verlopen" };
  if (bijna) return { tekst: `${basis} · ${bijna} ${bijna === 1 ? "verloopt" : "verlopen"} binnenkort`, toon: "bijna" };
  return { tekst: basis, toon: "ok" };
}
