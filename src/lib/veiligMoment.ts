// Eén plek die weet of de app nu veilig mag herladen of gegevens mag verversen:
// open vensters, lopende invoer en lopende opslag gaan altijd voor.

const claims = new Map<symbol, string>();
const luisteraars = new Set<() => void>();
const meld = () => luisteraars.forEach((l) => l());

/** Meldt dat er niet-opgeslagen invoer of een lopende actie is; de teruggegeven functie heft dat weer op. */
export function meldBezig(reden: string): () => void {
  const id = Symbol(reden);
  claims.set(id, reden);
  meld();
  return () => { if (claims.delete(id)) meld(); };
}

export const bezigRedenen = (): string[] => [...claims.values()];
export function opBezigWijziging(l: () => void): () => void { luisteraars.add(l); return () => { luisteraars.delete(l); }; }

/** Een open venster of onderblad (dialoog) op het scherm. */
export function heeftOpenVenster(doc: Document = document): boolean {
  return !!doc.querySelector('[role="dialog"], [role="alertdialog"], [aria-modal="true"]');
}

/** De cursor staat in een invoerveld. */
export function staatInVeld(doc: Document = document): boolean {
  const el = doc.activeElement as HTMLElement | null;
  if (!el || el === doc.body) return false;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable === true;
}

/** Er is invoer of een venster open: niet ongevraagd herladen en geen gegevens onder een formulier verversen. */
export function heeftOpenInvoer(doc: Document = document): boolean {
  return claims.size > 0 || heeftOpenVenster(doc);
}

/** Schone overzichtspagina's: alleen hier mag de app zichzelf bijwerken. */
export const SCHONE_PADEN = ["/", "/login", "/vandaag", "/planning", "/profiel", "/dashboard", "/mijn-weekproductie"];

/** Veilig moment om zonder vragen te herladen: overzichtspagina, niets open, niets in een veld, niets wordt opgeslagen. */
export function isVeiligMoment(o: { pad: string; mutaties: number; doc?: Document }): boolean {
  const doc = o.doc ?? document;
  return SCHONE_PADEN.includes(o.pad) && o.mutaties === 0 && !heeftOpenInvoer(doc) && !staatInVeld(doc);
}
