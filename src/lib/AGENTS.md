# src/lib

- Errors shown to users go through `foutTekst(error, fallback)` in `foutmelding.ts`: known technical or English messages are translated or replaced by the fallback, Dutch business messages pass through, old app names in server text become "Werkboek" (whole words only), and only a redacted one-line summary (`veiligeDiagnose`) is logged to the console, never the error object. Why: no raw server, database or network text reaches a user, while validated business rules stay readable.
- Visible app name comes from the product name "TerreVolt Werkboek" (short "Werkboek"); storage keys, URLs, file names and the company name stay unchanged. Why: renaming must never break stored sessions, links or exports.
