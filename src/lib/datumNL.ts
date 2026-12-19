// Kalenderdatums als tekst (yyyy-MM-dd), zonder verschuiving door de tijdzone van het toestel.

/** De datum van vandaag in Nederland (Europe/Amsterdam), ook vlak na middernacht en in de zomertijd. */
export const vandaagNL = (nu: Date = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Amsterdam", year: "numeric", month: "2-digit", day: "2-digit" }).format(nu);

const DATUM = /^\d{4}-\d{2}-\d{2}$/;

/** Geeft de datum terug als het een echte kalenderdag is (dus niet 2027-02-31), anders null. */
export function geldigeDatum(waarde: string | null | undefined): string | null {
  if (!waarde || !DATUM.test(waarde)) return null;
  const d = new Date(`${waarde}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === waarde ? waarde : null;
}

export function plusDagen(datum: string, dagen: number): string {
  const d = new Date(`${datum}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dagen);
  return d.toISOString().slice(0, 10);
}
