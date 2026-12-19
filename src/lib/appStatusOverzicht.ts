// Overzicht voor managers: appversie, laatste planningssync en of de laatste planningswijzigingen zijn bekeken.
// Onbekend blijft onbekend: zonder gemelde gegevens wordt niets beweerd.

export interface AppStatusRij {
  medewerker_id: string;
  app_versie: string | null;
  versie_gemeld_op: string | null;
  planning_sync_op: string | null;
  wijzigingen_open: number;
  wijzigingen_totaal: number;
  laatste_wijziging_op: string | null;
  laatst_gezien_op: string | null;
}

export type GezienStand = "onbekend" | "niet_gezien" | "gezien";

const MAANDEN = ["jan", "feb", "mrt", "apr", "mei", "jun", "jul", "aug", "sep", "okt", "nov", "dec"];

/** Datum en tijd in Nederland, bijvoorbeeld "19 dec 14:05". */
export function datumTijd(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const delen = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Amsterdam", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit", hour12: false })
    .formatToParts(d).map((p) => [p.type, p.value]));
  return `${Number(delen.day)} ${MAANDEN[Number(delen.month) - 1]} ${delen.hour}:${delen.minute}`;
}

export function versieTekst(r: AppStatusRij | undefined): string {
  const op = datumTijd(r?.versie_gemeld_op);
  return r?.app_versie && op ? `v${r.app_versie} · gemeld ${op}` : "Onbekend";
}

export function planningSyncTekst(r: AppStatusRij | undefined): string {
  return datumTijd(r?.planning_sync_op) ?? "Onbekend";
}

/** Zijn de meest recente wijzigingen in de gepubliceerde planning (vanaf vandaag) bekeken? */
export function wijzigingStand(r: AppStatusRij | undefined): { stand: GezienStand; tekst: string } {
  if (!r || r.wijzigingen_totaal <= 0) return { stand: "onbekend", tekst: "Onbekend · geen wijziging vastgelegd vanaf vandaag" };
  const gewijzigd = datumTijd(r.laatste_wijziging_op);
  if (r.wijzigingen_open > 0) {
    return { stand: "niet_gezien", tekst: `Nog niet gezien · ${r.wijzigingen_open} ${r.wijzigingen_open === 1 ? "dag" : "dagen"}${gewijzigd ? ` · laatste wijziging ${gewijzigd}` : ""}` };
  }
  const gezien = datumTijd(r.laatst_gezien_op);
  if (!gezien) return { stand: "onbekend", tekst: "Onbekend" };
  return { stand: "gezien", tekst: `Gezien op ${gezien}` };
}
