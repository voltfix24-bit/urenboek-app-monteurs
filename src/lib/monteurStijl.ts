// Eén plek die bepaalt of de ondergrond van de pagina (body, statusbalk) donker is.
// De app-brede wens komt van de rol; een monteurscherm kan hem tijdelijk aanzetten.

const SLEUTEL = "tv_stijl";
export const MONTEUR_ACHTERGROND = "#0C2A4A";
const KANTOOR_THEMAKLEUR = "#f8f9ff";

let wens = false;

/** Monteursstijl geldt voor iedereen behalve managers en uitvoerders. */
export function isMonteurStijl(rol: { isManager: boolean; isUitvoerder: boolean }): boolean {
  return !rol.isManager && !rol.isUitvoerder;
}

function pasToe(aan: boolean) {
  if (typeof document === "undefined") return;
  const meta = document.querySelector('meta[name="theme-color"]');
  document.body.classList.toggle("monteur-dark", aan);
  document.documentElement.style.backgroundColor = aan ? "#0A2440" : "";
  if (meta) {
    if (aan) {
      if (!meta.getAttribute("data-kantoor")) meta.setAttribute("data-kantoor", meta.getAttribute("content") ?? KANTOOR_THEMAKLEUR);
      meta.setAttribute("content", MONTEUR_ACHTERGROND);
    } else if (meta.getAttribute("data-kantoor")) {
      meta.setAttribute("content", meta.getAttribute("data-kantoor")!);
    }
  }
}

/** App-brede wens (op basis van de rol); blijft staan tot hij opnieuw wordt gezet. */
export function zetStijlWens(aan: boolean, onthoud = true) {
  wens = aan;
  if (onthoud) { try { localStorage.setItem(SLEUTEL, aan ? "monteur" : "kantoor"); } catch { /* opslag niet beschikbaar */ } }
  pasToe(aan);
}

/** Laatst bekende stijl op dit toestel; zonder gegevens donker (zoals het inlogscherm). */
export function onthoudenStijlIsMonteur(): boolean {
  try { return localStorage.getItem(SLEUTEL) !== "kantoor"; } catch { return true; }
}

/** Een monteurscherm zet de ondergrond aan en geeft bij sluiten de app-brede wens terug. */
export function schermDonker(): () => void {
  pasToe(true);
  return () => pasToe(wens);
}
