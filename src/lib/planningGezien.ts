// Welke planningswijzigingen je op dit toestel al hebt bekeken: per account, per dag en per wijzigingsversie.
// De server kent alleen één tijdstip voor de hele planning; dat blijft ongemoeid.
import { plusDagen } from "@/lib/datumNL";

/** dag (yyyy-MM-dd) → de versie (laatste wijzigingstijdstip van die dag) die is bekeken. */
export type Gezien = Record<string, string>;

const tijd = (s: string) => { const t = Date.parse(s); return Number.isNaN(t) ? 0 : t; };

/** Per dag het laatste wijzigingstijdstip van de regels: een nieuwere wijziging geeft een nieuwe versie. */
export function dagVersies(regels: { datum: string; updated_at: string }[]): Map<string, string> {
  const uit = new Map<string, string>();
  regels.forEach((r) => { const nu = uit.get(r.datum); if (!nu || tijd(r.updated_at) > tijd(nu)) uit.set(r.datum, r.updated_at); });
  return uit;
}

/** Gewijzigde dagen waarvan deze versie nog niet is bekeken. Zonder bekende versie blijft de dag ongezien. */
export function ongezienDagen(gewijzigd: Set<string>, versies: Map<string, string>, gezien: Gezien): Set<string> {
  return new Set([...gewijzigd].filter((d) => {
    const versie = versies.get(d), bekeken = gezien[d];
    return !versie || !bekeken || tijd(bekeken) < tijd(versie);
  }));
}

export const gezienSleutel = (userId: string, medewerkerId: string) => `tv_planning_gezien_${userId}_${medewerkerId}`;

export function leesGezien(sleutel: string): Gezien {
  try {
    const ruw = JSON.parse(localStorage.getItem(sleutel) ?? "{}");
    if (!ruw || typeof ruw !== "object" || Array.isArray(ruw)) return {};
    return Object.fromEntries(Object.entries(ruw).filter(([k, v]) => /^\d{4}-\d{2}-\d{2}$/.test(k) && typeof v === "string")) as Gezien;
  } catch { return {}; }
}

/** Bewaart de markeringen en ruimt dagen van meer dan twee maanden terug op. */
export function bewaarGezien(sleutel: string, gezien: Gezien, vandaag: string): Gezien {
  const grens = plusDagen(vandaag, -62);
  const schoon = Object.fromEntries(Object.entries(gezien).filter(([d]) => d >= grens));
  try { localStorage.setItem(sleutel, JSON.stringify(schoon)); } catch { /* opslag vol: de markering geldt dan alleen nu */ }
  return schoon;
}
