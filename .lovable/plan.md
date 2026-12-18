# Stukwerk Circet — Weekproductie

## Doel en afbakening
Een uitsluitend leesbaar weekoverzicht voor Khalil en kantoor, automatisch samengesteld uit bestaande planning, meldingen en kantoorcorrecties. Niemand hoeft opnieuw aantallen in te vullen. Het doorgeven per klus blijft ongewijzigd; er komen geen opslagknoppen, schrijfacties, prijzen of bedragen bij.

Geen testaccounts, niet inloggen als Khalil of een andere monteur, niets doorgeven en geen medewerkersgegevens wijzigen. De losse dagbon-draft wordt niet samengevoegd of gepubliceerd.

## Vastgesteld in de huidige app
- `useMijnStukwerk` leest eigen stukwerkplanning met correcties via `get_mijn_stukwerk_v1`. Deze leesfunctie geeft geen locatie of opdrachtgevernaam terug; die informatie is beschikbaar via de bestaande eigen-planningfunctie.
- `useMijnMeldingen` leest de huidige melding en regels bij plannings-id's. Er is één melding per planningsregel en één regel per melding/type; er hoeft geen versiehistorie te worden opgeteld.
- `useStukwerkKantoor` leest planning, meldingen, correcties, medewerkernaam en projectlocatie. De kantoorpagina haalt nu een vaste marge van drie weken rondom de werkweek op voor blokken.
- `effectiefPlan` gebruikt de actuele notitie, met kantoorcorrecties als leidende vervanging. `blokPeriode` herkent de periode uit de notitie.
- De bestaande blokcontrole in het doorgeven gebruikt dezelfde medewerker, hetzelfde project en dezelfde getrimde notitie. De huidige clienthelper `blokStatus` groepeert ruimer: blokregels van hetzelfde project binnen de periode. Het nieuwe leesoverzicht moet verschillende blokken of montages daarom niet onbedoeld samenvoegen.
- Op alle vier stukwerktabellen staat rijbeveiliging aan: monteurs lezen hun eigen gegevens, managers mogen het kantooroverzicht lezen. Momenteel is alleen Khalil actief ingesteld voor Circet.

## 1. Schermen en plaats

### Khalil: Planning → Mijn weekproductie
- Boven de bestaande maandkalender een knop **Mijn weekproductie**, in de donkere stijl met Lucide-icoon.
- Subregel: **Week N · x van y klussen doorgegeven**, altijd voor de huidige werkweek, onafhankelijk van de geselecteerde kalendermaand.
- Alleen zichtbaar voor een medewerker met een actieve stukwerkinstelling voor Circet, ook als de huidige week leeg is.
- Nieuwe pagina `/mijn-weekproductie`, met terugknop naar Planning. Die start op de huidige week en biedt vorige/volgende week; een lege week blijft bereikbaar.
- Een aangeklikt montagetype opent het detail op dezelfde donkere pagina. Teruggaan behoudt de week.
- De bestaande kalender en de doorgeefflow blijven staan zoals ze zijn.

### Kantoor: Stukwerk Circet → Weekproductie
- Op `/stukwerk` twee tabbladen: **Klussen** en **Weekproductie**. Klussen blijft de bestaande controlepagina met de bestaande acties.
- Weekproductie bevat een monteurfilter met alle actieve Circet-stukwerkmedewerkers, ook als zij die week geen planning hebben. Khalil is de eerste keuze als hij beschikbaar is.
- Dezelfde weekpijlen, voortgang, LS-/MS-groepen en aandachtspunten als bij Khalil.
- Bovenaan vier samenvattingen: klussen doorgegeven, uitgevoerd van gepland, akkoord kantoor, uitgevoerd maar nog niet akkoord.
- Een aangeklikt type toont rechts het detail. Op een smal kantoorscherm opent hetzelfde detail in een onderblad.
- Geen akkoord-, correctie- of meerwerkknoppen op dit tabblad. Besluiten blijven bij Klussen.

### Gedeelde inhoud
- Voortgang: **x van y klussen doorgegeven** met balk; een blok telt als één klus in zijn telweek.
- **Akkoord kantoor: a van b stuks**, waarbij b het uitgevoerde totaal is.
- Aparte groepen Laagspanning (LS) en Middenspanning (MS), in de volgorde uit het voorbeeld.
- Per type: **Gepland | Uitgevoerd | Verschil | Akkoord kantoor**, plus open aantallen en toelichting.
- Let op: Nog niet doorgegeven, Aantal niet bekend, blok dat in een andere week meetelt.
- Detail per klus: werkdatum of blokperiode met aantal geplande dagen, locatie, montage, gepland, uitgevoerd, akkoord, mofcodes en status.
- Minder werk toont de reden. Extra werk toont gemeld/niet gemeld, naam uitvoerder en meerwerkstatus. Altijd duidelijk: gemeld is nog niet goedgekeurd.
- De HTML bepaalt opbouw, teksten en gedrag; de verzonnen meldingen en datum uit het voorbeeld worden geen appgegevens.

## 2. Eén gedeelde pure telfunctie
Nieuw: `src/lib/stukwerk/weekproductie.ts`, met `berekenWeekproductie` en getypeerde resultaten voor samenvatting, typen, klusdetails en aandachtspunten. Geen gegevens ophalen, opslag of schermspecifieke berekeningen in deze functie.

Beide schermen en de subregel op Planning gebruiken deze functie. De gegevensophalers leveren dezelfde genormaliseerde invoer: medewerker, planningsregel, actuele notitie, correcties, locatie en huidige melding met regels.

### Telregels
1. **Werkweek:** maandag tot en met zondag, op basis van `planning.datum`, met ISO-weeknummer én weekjaar. De instuurdatum bepaalt nooit de week. De huidige week volgt de datum in Nederland.
2. **Klussen:** elke planningsregel is een aparte klus, ook bij dezelfde datum en locatie. Alleen echte blokregels worden samengenomen.
3. **Huidige melding:** één keer tellen; wijzigen vervangt de vorige aantallen. `updated_at` en `doorgegeven_op` worden alleen gebruikt voor een feitelijke aanduiding “Bijgewerkt op…”, niet voor een verzonnen wijzigingshistorie.
4. **Gepland:** `effectiefPlan` gebruiken: huidige notitie plus leidende kantoorcorrecties. Een onbekend aantal blijft onbekend, nooit nul. Bij een gedeeltelijk onbekende week het bekende subtotaal expliciet als bekend tonen, met de onbekende klussen erbij.
5. **Uitgevoerd:** uitsluitend aantallen uit huidige meldingsregels, inclusief extra typen. Niet stilzwijgend geplande aantallen als uitgevoerd invullen.
6. **Verschil:** alleen uitgevoerd minus het bekende actuele plan van doorgegeven klussen. Gepland van niet-doorgegeven klussen blijft apart. Minder en extra worden per klus berekend en apart opgeteld, zodat bijvoorbeeld één minder en één extra zichtbaar blijven bij netto nul.
7. **Geen uitvoering:** bij ontbreken van doorgegeven uitvoering “–”, geen schijnbare nul. Een daadwerkelijk doorgegeven nul blijft in het klusdetail herkenbaar als bewust nul uitgevoerd.
8. **Akkoord:** alleen regels met werkelijk kantoorakkoord; gebruik het vastgelegde `akkoord_aantal`. Extra telt uitsluitend voor zover meerwerk is goedgekeurd én kantoor akkoord heeft gegeven. Afgewezen extra blijft uitgevoerd maar niet akkoord; een geldig akkoord op het geplande deel blijft behouden. Open is uitgevoerd minus geldig akkoord, nooit negatief.
9. **Planning gewijzigd:** actuele planning voor de telling; in het detail ook het verschil met `gepland_bij_doorgeven` tonen. Geen “Nieuw aantal overnemen”-actie vanuit dit leesoverzicht.
10. **Onbekend met melding:** uitgevoerde en akkoord-aantallen blijven zichtbaar; gepland en verschil blijven onbekend zolang kantoor niets heeft ingevuld.

### Blokken
- Hergebruik `leesStukwerkNotitie` en `blokPeriode`; identificeer een blok met medewerker, project en dezelfde getrimde bloknotitie, overeenkomstig de bestaande doorgeefcontrole.
- Haal alle bijbehorende geplande dagen op voordat de laatste dag wordt bepaald. Een vaste marge van drie weken is voor dit overzicht niet voldoende als een blok langer loopt.
- Eén vertegenwoordiger op de laatste daadwerkelijk geplande dag, één melding en één set geplande aantallen. Twee losse klussen op die laatste dag blijven los.
- Alle aantallen en de klusvoortgang tellen uitsluitend in de week van die laatste dag.
- In een eerdere week waarin het blok werk bevat: uitsluitend een Let op-verwijzing naar de telweek, geen dubbele aantallen en geen extra ontbrekende melding.
- De bestaande doorgeef- en controlefuncties worden niet gewijzigd voor deze uitbreiding.

## 3. Gegevens en toegang
**Geen databasewijziging en geen nieuwe leesfunctie nodig.** De gecontroleerde leesfuncties en tabellen leveren de benodigde gegevens al.

- Eigen overzicht: actieve eigen instelling lezen, eigen stukwerk via `get_mijn_stukwerk_v1`, locatie/opdrachtgever via de bestaande eigen-planningfunctie, huidige meldingen via de bestaande tabelselectie. Alleen Circet meenemen.
- Kantoor: bestaande manager-ophaalwijze hergebruiken, met actieve instellingen voor de filterlijst en een leesbare uitbreiding voor complete blokperiodes.
- Begin met de geselecteerde week; lees daarna zo nodig de volledige herkende blokperiodes en de meldingen van de bijbehorende planningsregels. Alle leesresultaten ontdubbelen op plannings-id. De laatst geplande blokdag mag niet uit een onvolledige dataset worden afgeleid.
- Geef laden en fouten expliciet weer. Een mislukte aanvraag mag niet als “0 klussen” of een compleet weektotaal worden getoond.
- De eigen pagina controleert de actieve Circet-instelling vóór weergave. Andere monteurs zien geen knop en krijgen bij rechtstreeks openen geen overzicht. Bestaande rijbeveiliging blijft leidend voor de gegevens.
- Het kantoortabblad blijft manager-only. Geen verruiming van toegang voor uitvoerders of andere rollen.
- Meldingen zonder bestaande planning: niet ongemerkt als nul gepland opnemen. Kantoor krijgt een apart aandachtspunt “Planning verwijderd”; bestaande uitgevoerde en akkoord-aantallen blijven herkenbaar op de bewaarde werkdatum. Het eigen overzicht blijft beperkt tot de eigen toegestane gegevens.

## 4. Technische uitwerking en bestanden

### Nieuw
- `src/lib/stukwerk/weekproductie.ts` — pure telling, blokgroepering en resultaatmodel.
- `src/hooks/useWeekproductie.ts` — alleen-lezen gegevenscompositie voor eigen overzicht, kantoor en actieve instellingen.
- `src/pages/monteur/MijnWeekproductie.tsx` — donker weekoverzicht en type-detail.
- `src/components/stukwerk/WeekproductieOverzicht.tsx` — gedeelde presentatie met donkere/lichte variant.
- `src/components/stukwerk/WeekproductieDetail.tsx` — gedeeld leesdetail.
- `src/test/weekproductie.test.ts` — telregels met fictieve fixtures.
- Gerichte schermtests voor knop/toegang, weekpijlen, kantoorfilter en type-detail.

### Aanpassen
- `src/pages/monteur/MonteurPlanningMaand.tsx` — knop en subregel; kalender blijft behouden.
- `src/pages/StukwerkKantoor.tsx` — tabbladen en weekproductie; bestaande Klussen-acties blijven behouden.
- `src/hooks/useStukwerk.ts` — bestaande selecties/ophaalhulpen herbruikbaar maken waar nodig, zonder mutaties te veranderen.
- `src/App.tsx`, `src/lib/routeAccess.ts`, `src/test/access-control.test.ts` — nieuwe eigen route en toegangstest.
- `src/index.css` — alleen indien aanvullende stijlen nodig zijn binnen de bestaande donkere monteursstijl en lichte managerstijl.

Week, tabblad, medewerkerfilter en geselecteerd type staan in de URL, zodat teruggaan en verversen dezelfde selectie behouden. Geen tweede berekening in schermcode.

## 5. Controle na de bouw
- Tests voor alle gevraagde situaties: minder en extra binnen één type/week, twee klussen op één dag, blok binnen één week, blok over twee weken, onbekend zonder/met correctie, gewijzigde melding, niet doorgegeven, extra met open/goedgekeurd meerwerk.
- Aanvullend: afgewezen extra met akkoord op het geplande deel, onbekende planning met bestaande melding, wijziging van gepland na doorgeven, jaargrens, lege week, en twee verschillende blokken binnen hetzelfde project.
- Vergelijk dezelfde fixtures in het eigen en kantooroverzicht: identieke totalen en details.
- Bestaande tests en foutcontrole uitvoeren in bouwmodus.
- Visuele controles met uitsluitend fictieve gegevens in een geïsoleerde testomgeving; geen monteuraccount gebruiken en geen gegevens naar Lovable Cloud sturen.
- Als een bestaande managersessie beschikbaar is: alleen navigeren, weken/filter/type aanklikken en aantallen naast bestaande records bekijken. Geen akkoord, correctie of verzending uitvoeren.
- Controleren dat het nieuwe overzicht geen schrijfacties aanroept en dat andere monteurs geen toegang krijgen.
- Kort opleveren: gewijzigde bestanden, tests, geen databasewijzigingen en precies welke live/telefooncontroles niet mogelijk waren. Niet automatisch publiceren.
