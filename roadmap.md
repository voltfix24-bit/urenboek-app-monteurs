# Roadmap

## Eén stijl voor de hele monteursapp (plan 18 dec 2026)
- [ ] Fase 0 – fundament: één regel voor de monteursstijl, drie vormen van het raamwerk, menubalk (ook onderaannemers, ook grote schermen), wv naar monteursrechten, bouwstenen, routetest
- [ ] Fase 1 – inloggen/wachtwoord/setup/callback, mededelingen en chat, ziek melden, vrij aanvragen, profiel-subpagina's
- [ ] Fase 2 – onboarding, onboarding-welkom, contract ondertekenen, mijn orders
- [ ] Fase 3 – computer, onderaannemers met monteurwisselaar, onboarding-accounts
- [ ] Fase 4 – laden, fout, 404, installeren, bijwerken, versieregel, toasts; nalopen op Material Symbols en lichte kleuren
- [ ] Controle door te kijken (390 px en 1280 px) en eindrapport


- [x] Weekproductie stukwerk Circet (alleen lezen): knop bij Planning, pagina `/mijn-weekproductie`, tabblad Weekproductie op `/stukwerk` met monteurfilter en detail per type; één gedeelde telling. Tests slagen; opmaak bekeken met verzonnen gegevens, niet met echte Circet-gegevens of als ingelogde gebruiker.

- [x] Profiel monteurs donker (mobiel): identiteitskaart, gele kaart met stap-voor-stap invullen, groepen Mijn gegevens/Werk/Afwezig/App, uitloggen met bevestiging, geen themakiezer. 354 tests geslaagd (ook een schermtest met voorbeeldgegevens); niet op een echte telefoon of als monteur bekeken.

- [x] Proef "Mijn dagbon" (Circet stukwerk, 20/21 jan 2027) op `/proef/dagbon`: alleen managers, alleen testgegevens, niets opgeslagen; unit- en telefoon-browsertest geslaagd. Vervolg wacht op accountkoppeling, tarieven en orderbewaking (docs/dagbon-proef.md).

- [x] Stukwerk Circet voor Khalil: notities lezen (stuks, mofcodes, bloktotaal, controleren), klussen onder de dag, doorgeven, kantoorscherm `/stukwerk`, uitsluiting uit uren/financiën/inkooporders/forecast, Circet-blok in Planner-koppeling. Tests en typecheck slagen; database alleen-lezen nagekeken.
- [ ] Stukwerk activeren: wacht op (1) Planner stuurt `opdrachtgever_naam` mee in `list-masterdata-for-matching`, (2) manager klikt "Overnemen en koppelen" voor de Circet-projecten, (3) manager koppelt Khalil Ragdou bij Monteurs, (4) manager start de synchronisatie.
- [ ] Stukwerk met echte Circet-planning bekijken: kan pas na het activeren; niet inloggen als Khalil.

- [x] Monteur mobiel donker: Vandaag, Planning (maand), Uren, onderblad met één totaal; manager Vandaag-blok, maandweergave en grote keurknoppen. Tests en typecheck slagen.
- [ ] Monteurweergave visueel controleren als bestaande monteur (wacht op toestemming om als monteur in te loggen in de testbrowser).
- [ ] Tekeningen-knop: wacht op een koppeling met tekeningen uit de Planner.

- [x] Kandidaten onafhankelijk van digitale contracten voor een account kunnen uitnodigen; 90 gerichte tests geslaagd en manager-browsercontrole met tijdelijk toegevoegde/verwijderde kandidaat zonder contract. Geen uitnodigingsmail verstuurd, geen ondertekenstatus gewijzigd, niets gepubliceerd.

- [x] Vaste vrije dagen alleen als waarschuwing: desktop inplannen, kopiëren, verplaatsen en herhalen blokkeren niet; 31 tests geslaagd, Samirs woensdag via browser als concept ingepland en ongedaan gemaakt; urenboekingslogica en bestaande gegevens ongewijzigd.

- [x] Concept/definitief-blokkade bij uren boeken op zichtbare planning verwijderd; vandaag en verleden toegestaan, toekomst geblokkeerd. 37 tests geslaagd; browser als manager op eigen planning: vandaag en gisteren op niet-definitief project 5 uur opgeslagen en teruggelezen, toekomst in scherm en database geweigerd. Tijdelijke data opgeruimd; teruggedraaide databaseproeven bevestigen urenmaximum en Verlet-regel.

- [x] Weekplanning: 8 uur / 4 uur / +1 / −1 en gepubliceerde uren als boekingsmaximum; 34 gerichte tests en teruggedraaide databaseproeven geslaagd. Browser: desktop/telefoon 4+1=5 en −1=4; 5 uur via formulier opgeslagen en teruggelezen, 6 uur geweigerd; proefgegevens opgeruimd, bestaande gegevens behouden.

- [x] Lever PDF-kopie van Yazans opgeslagen contract met zijn handtekening; alle zeven pagina’s gecontroleerd, TerreVolt heeft nog niet ondertekend.
- [x] Voorkom dubbele Verlet-/werkuren via databasecontrole bij boeken, goedkeuren en inkooporders; teruggedraaide databaseproeven geslaagd, ingelogde manager-aanvraag geweigerd en dag teruggelezen; 87 bestaande tests geslaagd. Volledige formulierflow en conflicterende inkooporder niet interactief getest.

- [x] Weekplanning v2 stap 1: desktop altijd concept, verplaatsen/kopiëren, clipboard, herhalen, toetsenbord en 30 acties ongedaan maken; tests en manager-browsercontrole uitgevoerd, tijdelijke concepten opgeruimd.
- [ ] Weekplanning v2 stap 2–5: wachten op afzonderlijk akkoord na de voorgaande stap.

- [x] Herontwerp Teamplanning als één weekraster met totalen, sortering, legenda en responsive sticky kolom.
- [x] Vernieuw kop, weekbediening, filters, tooltips en voeg veilig `Week kopiëren` toe.
- [x] Herontwerp het inplanvenster als compacte toegankelijke modal met projectzoeker en tijdvalidatie.
- [x] Controleer desktop en onder 900px, interacties, build en tests.
- [x] FINANCIEN stap 2–4: Tarieven-scherm (verkoop- en kostentarieven per ingangsdatum, historie), detacheringen op de Medewerkers-pagina + uitleenprojectdetail + "Uitleen invullen" in de weekplanning, en `/financien` met weekkiezer, vier kerncijfers, tabellen, eigenaren apart, fictief-tariefblok, 12-weken-grafiek en CSV/PDF-export.
- [ ] FINANCIEN: vaste kosten per week staan nog op €0 — manager moet het eigen bedrag invullen op `/financien`.
