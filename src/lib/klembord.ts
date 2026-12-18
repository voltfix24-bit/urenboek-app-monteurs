/** Zet tekst op het klembord. Geeft false terug als de browser het weigert of niet ondersteunt. */
export async function kopieerTekst(tekst: string): Promise<boolean> {
  try {
    if (!navigator.clipboard?.writeText) return false;
    await navigator.clipboard.writeText(tekst);
    return true;
  } catch {
    return false;
  }
}
