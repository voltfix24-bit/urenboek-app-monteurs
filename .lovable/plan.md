# Stukwerk Circet voor Khalil

## Wat ik heb nagekeken (alleen gelezen)

- Khalil Rahdou (monteur, actief) heeft geen Planner-koppeling en nul planningsregels in Urenboek.
- De bestaande koppelflow (scherm Planner-koppeling) koppelt een monteur alleen als de naam in beide apps gelijk is. "Rahdou" en "Ragdou" verschillen, dus de flow weigert hem nu.
- Er is geen opdrachtgever Circet. Er staat wel één los project "0012 Circet" (status nieuw, geen opdrachtgever, niet gekoppeld). Dat laat ik ongemoeid.
- De Planner filtert planning niet op projectstatus. Een Circet-project op concept komt dus mee zodra project en monteur gekoppeld zijn. Urenboek toont gepubliceerde planning ook ongeacht de projectstatus.
- Twee klussen op één dag zijn in de Planner twee cellen; de synchronisatie staat dat al toe. Elke cel wordt in Urenboek één planningsregel met vaste tijd 07:00–16:00.
- De synchronisatie draait niet automatisch: een manager start hem in het scherm Planner-koppeling (ook voor gewijzigde notities).
- Het dagmaximum voor uren telt alle planningsregels van die dag op. Twee Circet-klussen zouden nu dus 16 uur boekruimte geven.

## Moet er iets in de Planner veranderen?

Ja, één ding, en dat regel jij zelf in het Planner-project. De planning-uitvoer (`list-planning-for-urenapp`) en de naam van de monteur in de Planner veranderen niet.

- `list-masterdata-for-matching` uitbreiden: per project ook `opdrachtgever_naam` meesturen (uit `opdrachtgevers.naam` via `projecten.opdrachtgever_id`). Zonder dat veld kan Urenboek niet zien welke Planner-projecten van Circet zijn.

De Urenboek-kant bouw ik zo dat hij werkt zodra het veld er is. Zolang het ontbreekt, is de knop "Overnemen en koppelen" uitgeschakeld en staat erbij: "De Planner stuurt de opdrachtgever nog niet mee. Pas eerst de Planner aan; daarna verschijnen de Circet-projecten hier." Er wordt dan niets aangemaakt of gekoppeld.

## Khalil koppelen en Circet laten meekomen

Ik kan zelf niet als manager handelen en de Planner-kant niet beschrijven. Daarom bouw ik het zo dat jij het met een paar tikken afrondt:

1. De naam van profiel 86fe7323-b620-4f55-bcda-813ea8d7bfdd gaat van "Khalil Rahdou" naar "Khalil Ragdou" (de juiste spelling). Verder verandert er niets aan zijn profiel. Daarna herkent de bestaande koppelflow hem.
2. Migratie zet opdrachtgever "Circet" klaar en zet stukwerk aan voor alleen Khalil.
3. In Planner-koppeling komt een blok "Circet-projecten uit de Planner". Het toont de Planner-projecten met opdrachtgever Circet die nog geen Urenboek-project hebben. Eén knop "Overnemen en koppelen" maakt per project een Urenboek-project (casenummer, naam, straat, postcode, stad, opdrachtgever Circet) en koppelt beide kanten via de bestaande koppelfunctie, met terugdraaien als de Planner-kant faalt. Alleen managers; andere projecten worden niet aangeraakt.
4. Jij koppelt Khalil met de bestaande knop bij Monteurs.
5. Jij start de bestaande synchronisatie voor de gewenste periode. Andere ongekoppelde monteurs blijven ongekoppeld en komen niet mee.

## Datamodel (nieuwe tabellen, geen wijziging aan bestaande kolommen)

- `stukwerk_medewerkers`: medewerker + opdrachtgever + actief. De instelling per medewerker. Alleen Khalil × Circet. Een planningsregel is "stukwerk" als medewerker en opdrachtgever van het project hierin staan.
- `stukwerk_meldingen`: één per planningsregel (klus). Uitkomst, reden minder, extra gemeld ja/nee, bij wie, tijdstippen.
- `stukwerk_melding_regels`: per melding per type: gepland bij doorgeven, uitgevoerd, akkoord (door/op, aantal), meerwerkstatus (n.v.t., open, goedgekeurd, afgewezen).
- `stukwerk_gepland_correcties`: aanvulling door kantoor van het geplande aantal per klus en type, voor notities op "controleren".

Regels in de database:
- RLS: Khalil leest alleen eigen regels; managers lezen alles. Schrijven gaat alleen via afgeschermde functies:
  - `stukwerk_doorgeven_v1` (eigen klus, niet in de toekomst, niet meer na afhandeling door kantoor, reden verplicht bij minder, naam verplicht bij "gemeld: ja");
  - `stukwerk_alsnog_gemeld_v1` (later invullen bij wie);
  - `stukwerk_akkoord_v1`, `stukwerk_meerwerk_v1`, `stukwerk_gepland_corrigeren_v1` (alleen manager).
- Akkoord op een regel met extra stuks kan pas na een meerwerkbesluit. Meerwerk beoordelen kan pas als de melding bij de uitvoerder is ingevuld. Bij "afgewezen" kan Akkoord, maar telt alleen het geplande aantal.
- Nieuwe leesfunctie `get_mijn_stukwerk_v1` geeft Khalil per eigen stukwerkregel de notitie en activiteit (de bestaande planningsfunctie houdt zijn vaste vorm).
- Het dagmaximum voor uren (`prevent_booking_above_planning`) slaat stukwerkregels over. Voor iedereen zonder stukwerk blijft de uitkomst gelijk.

Het geplande aantal wordt nergens vast opgeslagen: het wordt steeds opnieuw uit de actuele notitie gelezen, plus eventuele correctie van kantoor. Bij het doorgeven bewaar ik wat er op dat moment gepland stond; wijkt dat later af, dan toont kantoor "Planning gewijzigd na doorgeven: was 6, nu 5".

## Notities lezen

Eén zuivere functie `leesStukwerkNotitie` in `src/lib/stukwerk/notitie.ts`:
- eerste regel na `Activiteit | `; telt `N <type>` voor de acht typen, enkel- en meervoud; meerdere bronregels (` / `) worden per type opgeteld;
- mofcodes uit `Mofcodes: …`, op voorvoegsel TEM, EM, VM, AM, TAM aan het type gekoppeld; anders leeg;
- overig werk (aarding slaan, LS-kast verwijderen, kabel omklappen, demonteren, inschakelen, oplaadpaal) apart, telt niet;
- status "controleren" bij geen expliciet aantal, "+2" zonder type, "niet nogmaals optellen", "richting niet bevestigd" of andere onleesbare resten; dan geen aantallen;
- bloktotaal: herkent periode en aantal dagen. Het blok hoort bij de planningsregels van hetzelfde project binnen die periode; doorgeven kan alleen op de laatste geplande dag, de andere dagen tonen "Blok 24–26 feb, samen: …".

## Schermen

Monteur (donker, bestaande bouwstenen uit `MonteurUI.tsx`):
- Planning: bij een stukwerkdag staan onder de dag de klussen apart ("Klus 1 van 2 · Circet · stukwerk"): locatie, plaats en montage, stuks per type met mofcodes, overig werk, statuspil (Nog doorgeven, Doorgegeven, Melding open, Wordt gecontroleerd) en Navigeer.
- Doorgeven (eigen pagina `/stukwerk/:planningId`): gepland-blok, "Hoe ging het?" met Volgens planning, Minder gedaan, Meer gedaan; tellers per type; "Extra type mof toevoegen"; reden; gemeld ja/nee met "Bij wie?"; na versturen het overzicht met Wijzigen en het gele blok "Melding bij uitvoerder staat open". Teksten en gedrag volgens het voorbeeld.
- Vandaag en Uren: stukwerkdagen tonen "Stuks doorgeven" in plaats van "Uren boeken", en tellen niet mee bij gepland, niet geboekt of de gele aandachtsrij.

Kantoor (lichte managerstijl, alleen manager): nieuwe pagina `/stukwerk` "Stukwerk Circet" met weekkeuze, vier tellers (Gepland, Doorgegeven, Afwijkingen, Open meldingen) en per klus de tabel Type, Gepland, Uitgevoerd, Verschil, Toelichting, Controle. Knoppen Akkoord, en bij meerwerk Goedgekeurd of Afgewezen. Klussen op "controleren" krijgen een invulveld voor het geplande aantal. Geen prijzen of bedragen. Bereikbaar via het managermenu.

## Uren en geld

Eén gedeelde check (`isStukwerk`) sluit stukwerkregels uit op deze plekken:
- "Nog niet geboekt" in het Vandaag-blok van managers en de dagelijkse herinnering (`medewerker-meldingen`);
- overurencontrole en dagmaximum;
- InkooporderWizard (geplande diensten als uren);
- financieel overzicht en forecast-inzet (geplande uren × tarief).
Khalils overige planning blijft gewoon op uren werken.

## Bestanden

Nieuw: `src/lib/stukwerk/notitie.ts`, `src/lib/stukwerk/regels.ts` (verschil, verplichtingen, blok), `src/hooks/useStukwerk.ts`, `src/components/monteur/StukwerkKlusKaart.tsx`, `src/pages/monteur/StukwerkDoorgeven.tsx`, `src/pages/StukwerkKantoor.tsx`, `src/components/stukwerk/*`, `src/test/stukwerkNotitie.test.ts`, `src/test/stukwerkRegels.test.ts`, één migratie.

Aangepast: `MonteurPlanningMaand.tsx`, `Vandaag.tsx`, `MonteurUren.tsx`, `monteurView.ts`, `useMonteurData.ts`, `useManagerOverzicht.ts`, `VandaagManagerBlok.tsx`, `InkooporderWizard.tsx`, `useFinancienData.ts`, `ForecastTab.tsx`, `overurenCheck.ts`, `PlannerKoppeling.tsx` plus de koppelfunctie (Circet overnemen), `medewerker-meldingen`, `App.tsx`, `routeAccess`, managermenu, AGENTS.md en projectgeheugen.

Tests: één klus, twee klussen op één dag, twee bronregels in één cel, bloktotaal, vier "controleren"-gevallen, mofcodes koppelen, verplichte reden en naam, akkoordregels. Bestaande tests blijven groen.

## Controle na de bouw (alleen kijken)

- Typecheck en alle tests.
- Database lezen: alleen de naam van Khalil is gewijzigd in zijn profiel; stukwerk staat alleen aan voor hem; nieuwe tabellen zijn leeg; RLS en rechten kloppen; geen regels van anderen gewijzigd.
- Monteursweergave van een andere monteur is onveranderd (alleen als jij daar toestemming voor geeft; anders op code en tests).
- Niet inloggen als Khalil, niets doorgeven. De schermen met echte Circet-gegevens zijn pas te zien nadat jij de koppeling en synchronisatie hebt gestart.
- De draft "Circet | Mijn dagbon" blijft onaangeroerd; er wordt niets gepubliceerd.

## Vastgelegde afspraken

1. De juiste spelling is "Ragdou". Urenboek wordt aangepast, de Planner niet.
2. De Planner-aanpassing (`opdrachtgever_naam`) regel jij; Urenboek geeft een duidelijke melding zolang het veld ontbreekt.
3. Een open melding blokkeert alleen de regels met extra stuks van die klus, niet de regels die volgens planning zijn.
4. De locatie van een klus is het adres van het Circet-project (straat, stad).
5. Het bestaande project "0012 Circet" blijft ongemoeid.
6. Alles wordt in één keer gebouwd. Geen testaccounts, niet inloggen als Khalil, niets doorgeven namens hem.
