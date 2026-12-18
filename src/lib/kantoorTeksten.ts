// Alleen weergave voor kantoor: tellers en meervouden. Geen selectie of berekening.

/** Het dashboard laadt hooguit dit aantal losse ingediende boekingen; bij de grens kunnen het er meer zijn. */
export const WACHTEND_GRENS = 10;

export const boekingenTekst = (n: number): string => `${n} ${n === 1 ? "boeking" : "boekingen"}`;

/** Kort getal voor een teller: "3", en bij de grens "10+". */
export function wachtendKort(n: number, grens = WACHTEND_GRENS): string {
  return n >= grens ? `${grens}+` : String(n);
}

/** Zin voor de melding op het dashboard. Het gaat om losse boekingen, niet om weken of medewerkers. */
export function wachtendTekst(n: number, grens = WACHTEND_GRENS): string {
  if (n >= grens) return `Minstens ${grens} boekingen wachten op beoordeling`;
  return n === 1 ? "1 boeking wacht op beoordeling" : `${n} boekingen wachten op beoordeling`;
}

/** Vraag voor het goedkeuren van alle ingediende boekingen van één medewerker in een week. */
export function bevestigGoedkeurenTekst(n: number, naam: string, week: number): string {
  return n === 1
    ? `De ingediende boeking van ${naam} in week ${week} goedkeuren?`
    : `Alle ${n} ingediende boekingen van ${naam} in week ${week} goedkeuren?`;
}

/** Uitleg bij de knop die weekstaten zonder afwijking in één keer goedkeurt. */
export function bulkUitlegTekst(weekstaten: number): string {
  return `Keurt alleen de ingediende boekingen goed van ${weekstaten} ${weekstaten === 1 ? "weekstaat" : "weekstaten"} zonder boeking boven 8 uur. Concepten en weekstaten met een afwijking blijven staan.`;
}

/** Waarschuwing bij een weekstaat met ingediende boekingen én concepten. */
export function conceptWaarschuwing(concepten: number): string | null {
  if (concepten <= 0) return null;
  return `${concepten === 1 ? "1 boeking is" : `${concepten} boekingen zijn`} nog concept. Goedkeuren keurt ook ${concepten === 1 ? "dat concept" : "die concepten"} goed. Afkeuren raakt alleen de ingediende boekingen.`;
}
