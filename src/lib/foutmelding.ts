// Alleen presentatie: zet een fout om in een Nederlandse zin voor de gebruiker.
// Bekende technische of Engelse meldingen worden vertaald of vervangen door de meegegeven terugval;
// een inhoudelijke Nederlandse melding (validatie, bedrijfsregel) blijft staan zoals hij is.
// De oorspronkelijke fout gaat altijd naar de console, zodat de diagnose bewaard blijft.

export const APP_NAAM = "TerreVolt Werkboek";
export const APP_NAAM_KORT = "Werkboek";

const VERTALINGEN: [RegExp, string][] = [
  [/invalid login credentials|invalid_credentials/i, "E-mailadres of wachtwoord klopt niet. Controleer beide en probeer het opnieuw."],
  [/email not confirmed/i, "Je account is nog niet geactiveerd. Open de link in je uitnodiging of vraag je manager om een nieuwe."],
  [/new password should be different/i, "Kies een ander wachtwoord dan je huidige."],
  [/password should be at least|weak[_ ]password|password is too weak|pwned|known to be weak/i, "Dit wachtwoord is niet sterk genoeg. Kies een langer wachtwoord dat je nergens anders gebruikt."],
  [/(token|link|otp).*(expired|invalid)|expired.*(token|link)|auth session missing|session.*(expired|not found)|jwt expired/i, "De link of je sessie is verlopen. Vraag een nieuwe link aan of log opnieuw in."],
  [/rate limit|too many requests|security purposes|over_email_send_rate_limit/i, "Dit is te vaak achter elkaar geprobeerd. Wacht een paar minuten en probeer het opnieuw."],
  [/already (been )?registered|user already exists|email.*already/i, "Er bestaat al een account met dit e-mailadres."],
  [/failed to fetch|networkerror|network request failed|load failed|fetch failed|err_network|timeout|timed out/i, "Geen verbinding met de server. Controleer je internet en probeer het opnieuw."],
  [/row-level security|permission denied|not authorized|unauthorized|forbidden|insufficient/i, "Je hebt geen rechten voor deze actie. Vraag je manager als dit niet klopt."],
  [/duplicate key|already exists|unique constraint/i, "Dit bestaat al. Controleer of het niet dubbel is ingevoerd."],
  [/foreign key/i, "Dit is nog ergens aan gekoppeld en kan daarom niet worden gewijzigd of verwijderd."],
  [/payload too large|file size|too large|exceeded the maximum/i, "Het bestand is te groot. Kies een kleiner bestand."],
];

// Kenmerken van een ruwe server-, database- of netwerkmelding die een gebruiker niet hoort te zien.
const TECHNISCH = /non-2xx|edge function|functions?http|pgrst|sqlstate|violates|constraint|relation |column |schema|syntax error|does not exist|null value|undefined|cannot read|is not a function|unexpected token|json|typeerror|referenceerror|internal server error|bad request|status code|\b[45]\d\d\b|supabase|postgres|jwt|https?:\/\/|\bat [A-Za-z_.]+ \(|^[a-z_]+$|^error\b|^\{|^\[/i;
const ENGELS = /\b(the|are|not|invalid|failed|error|unable|cannot|could not|missing|required|must be|should be|already|unknown|denied|expired|please|try again|request|user|password|email address|something|went|wrong|with|from|this|that|has|have|been|no)\b/i;

function ruweTekst(fout: unknown): string {
  if (!fout) return "";
  if (typeof fout === "string") return fout;
  const f = fout as { message?: unknown; error_description?: unknown; error?: unknown };
  for (const v of [f.message, f.error_description, f.error]) if (typeof v === "string" && v.trim()) return v;
  return "";
}

/** True als de tekst een ruwe technische of Engelse melding is die niet aan een gebruiker getoond mag worden. */
export function isTechnischeMelding(tekst: string): boolean {
  const t = tekst.trim();
  return !t || t.length > 240 || TECHNISCH.test(t) || ENGELS.test(t);
}

/**
 * Nederlandse tekst voor een fout. `terugval` zegt wat er misging en wat de gebruiker kan doen;
 * die wordt gebruikt als de fout zelf geen bruikbare Nederlandse uitleg geeft.
 */
export function foutTekst(fout: unknown, terugval: string): string {
  const ruw = ruweTekst(fout).trim();
  if (fout) console.error("[Werkboek]", fout);
  if (!ruw) return terugval;
  for (const [patroon, tekst] of VERTALINGEN) if (patroon.test(ruw)) return tekst;
  return isTechnischeMelding(ruw) ? terugval : ruw;
}
