# Eén stijl voor de hele monteursapp

## Doel
Iedereen behalve managers en uitvoerders (dus ook wv) ziet op elk schermformaat alleen nog de donkere monteursweergave. Alleen vorm en opbouw veranderen. Geen databasewijzigingen.

## Besluiten van de eigenaar
1. **Inlogregel:** alleen het echte versienummer met bouwdatum. "System Online" en "Support: 0800-VOLT" gaan weg.
2. **Grote schermen:** zoals op de telefoon: inhoud in een gecentreerde kolom, menu onderaan. Geen menubalk links.
3. **Werkvoorbereider (wv):** krijgt de monteursapp: zelfde stijl, menu en schermen als monteurs. De kantoorschermen verdwijnen voor wv uit menu en toegang. Alleen in de code (rollen/rechten), geen databasewijziging. Er zijn nu geen wv-accounts.
4. **Onderaannemers:** eigen vier menu-onderdelen (Planning, Orders, Berichten, Profiel) in de donkere menubalk, met de monteurwisselaar in de kop van Planning.
5. **Bouw:** na goedkeuring alle fases achter elkaar. Geen testaccounts, niet inloggen als monteur of kandidaat, geen gegevens wijzigen.

## Inventaris
Gecontroleerd in de routes en de code. Aanvullingen op jouw lijst: (nieuw).

### Al in de stijl
Vandaag, Planning, Uren, Stukwerk doorgeven, Mijn weekproductie, Profiel. Alleen op smal scherm, en Vandaag/Planning/Uren niet voor onderaannemers en onboarding-accounts.

### Nog omzetten
| Scherm of onderdeel | Nu | Wordt |
|---|---|---|
| Inloggen (`Auth.tsx`), incl. wachtwoord vergeten en passkey | Licht, Material Symbols, verzonnen voetregel | Donker TerreVolt-inlogscherm, ook voor managers |
| Wachtwoord resetten, Setup, Auth-callback | Licht, eigen losse opmaak | Donker, zelfde kaal raamwerk als inloggen |
| Onboarding en Onboarding-welkom, incl. certificaten uploaden (`CertificatenForm`) | Licht | Donker, stappen als gegroepeerde lijst |
| Contract ondertekenen (openbare link), incl. handtekeningvlak | Licht | Donker; het tekenvlak zelf blijft wit met donkere inkt, zodat de handtekening in de PDF gelijk blijft |
| Mededelingen en chat | Licht, Material Symbols | Donker: gesprekkenlijst als gegroepeerde lijst, chat als subpagina met invoerbalk boven de safe area |
| Belletje in de kop | Zit in `MobileHeader` (licht) | Monteurs gebruiken alleen het belletje van `MonteurShell`; er is geen apart meldingenpaneel in de code |
| Ziek melden | Licht, Material Symbols, eigen menubalk | Donkere subpagina met terugknop |
| Vrij/verlof aanvragen, incl. kalender | Licht | Donkere subpagina, kalender in donkere tegels |
| Mijn orders, incl. weekdownloads | Licht | Donker, orders als gegroepeerde lijst |
| Profiel › Certificaten (overzicht, toevoegen, uploaden, datum) | Oude opbouw, donker via kleurvariabelen | Opnieuw opgebouwd met `MonteurUI` |
| Profiel › Contract (bekijken, ondertekenen) | Idem | Idem |
| Profiel › Inloggen met Face ID | Idem; verwijderen via browser-bevestiging | Idem, met eigen bevestigingsblad |
| Profiel › Wachtwoord wijzigen (nieuw) | Oude opbouw in donker blad | `MonteurUI`-velden |
| Planning voor onderaannemers, met monteurwisselaar (nieuw) | Oude lichte Planning | Donkere Planning met wisselaar |
| Planning voor onboarding-accounts: "Account nog niet actief" (nieuw) | Oude lichte Planning | Donkere melding met knop naar onboarding |
| Monteur op de computer: Planning, Vandaag, Uren, Profiel | Oude lichte Planning; Vandaag en Uren sturen daarheen; licht profiel | Donker op elk formaat, menu onderaan |
| Werkvoorbereider (nieuw) | Kantoorschermen als de uitvoerder | Monteursapp |
| Laadschermen (app-start, per pagina) | Licht | Donker binnen monteurschermen en vóór het inloggen |
| Foutschermen (`RouteErrorBoundary`, `AppErrorBoundary`), 404 | Licht | Donker binnen monteurschermen en vóór het inloggen; managers houden de lichte versie |
| `InstallPrompt`, `UpdatePrompt`, `VersionFooter` | Eigen opmaak | Donkere variant op monteurschermen; versieregel staat niet meer over de menubalk |
| Meldingen (toasts) | Volgen kleurvariabelen | Vaste donkere stijl op monteurschermen, boven de menubalk |
| Dialogen, bevestigingen, selects, datumvelden, uploadvelden, lege toestanden, foutmeldingen | Per scherm anders | Eén set bouwstenen (zie Techniek) |

### Blijft zoals het is
Alle kantoorschermen. De oude `Planning.tsx` blijft bestaan voor managers en uitvoerders die hun eigen planning openen; monteurs komen er niet meer.

## Fases
**Fase 0 – Fundament**
- Eén regel "krijgt dit account de monteursstijl": geen manager en geen uitvoerder, los van schermformaat; wv valt eronder. Die vervangt de twee huidige regels (alleen mobiel, zonder onderaannemers en onboarding).
- `MonteurShell` krijgt drie vormen: met menubalk, als subpagina met terugknop, en kaal (alleen logo) voor inloggen, onboarding en contract.
- Menubalk: monteurs houden Vandaag, Planning, Uren, Profiel; onderaannemers hun eigen vier onderdelen. Op grote schermen blijft de menubalk onderaan, met de inhoud in een gecentreerde kolom.
- Wv: de rechten van wv in `src/lib/permissions.ts` worden gelijk aan die van monteur, en wv telt in `useAuth` niet meer als uitvoerder. Kantoorroutes sturen wv dan terug naar de monteursapp.
- Ontbrekende bouwstenen in `MonteurUI`: invoerveld met label en foutregel, keuzelijst, datumveld, uploadveld, bevestigingsblad, lege toestand, foutmelding, laadindicator, primaire en secundaire knop. Klikdoelen minstens 44 px, zichtbare focusrand, contrast minstens 4,5:1 (gemeten, niet geschat).
- De routetest (zie Tests).

**Fase 1 – Wat monteurs het vaakst zien**
Inloggen met wachtwoord vergeten en resetten, Setup en Auth-callback; Mededelingen en chat; Ziek melden; Vrij aanvragen; Profiel-subpagina's (Certificaten, Contract, Face ID, Wachtwoord).

**Fase 2 – Instroom en orders**
Onboarding, Onboarding-welkom, Contract ondertekenen, Mijn orders.

**Fase 3 – Alle formaten en alle accounts**
Donkere weergave op de computer; onderaannemers met monteurwisselaar; onboarding-accounts.

**Fase 4 – Algemene schermen en opruimen**
Laden, fout, 404, installeren, bijwerken, versieregel, toasts. Daarna controleren dat in geen enkel monteursscherm nog Material Symbols of lichte kleuren staan.

## Techniek

### Aanpak per gedeeld scherm
Mededelingen, Ziek melden, Vrij aanvragen en Mijn orders worden ook door managers gebruikt. Per scherm:
1. De gegevens en acties gaan ongewijzigd naar een eigen hook (bijvoorbeeld `useGesprekken`, `useZiekmelding`, `useVerlofAanvraag`, `useMijnOrders`).
2. De bestaande pagina gebruikt die hook en ziet er voor managers hetzelfde uit.
3. Een nieuwe donkere pagina onder `src/pages/monteur/` gebruikt dezelfde hook.
4. De route kiest de pagina met de regel uit fase 0.
Zo bestaat elke validatie één keer.

### Werkvoorbereider
De wijziging zit alleen in de app. In de database mag de rol wv de planningsgegevens voor kantoor nog steeds lezen; dat blijft staan omdat er geen databasewijziging mag komen. Via de app is het niet meer bereikbaar. De toegangstest krijgt de nieuwe verwachting voor wv.

### Onderaannemers
De donkere Planning leest nu alleen de eigen regels via `get_mijn_planning_v1`. Die functie kan geen ploeglid kiezen. Voor een gekozen ploeglid lees ik de planning op dezelfde manier als de oude pagina nu doet (bestaande rechten, geen nieuwe functie) en zet ik die om naar hetzelfde formaat. Uren boeken voor een ploeglid gebruikt het gekozen ploeglid in plaats van het eigen profiel, zoals de oude pagina. Database en rechten blijven ongewijzigd.

### Bestanden
- **Aanpassen:** `src/App.tsx`, `src/lib/permissions.ts`, `src/hooks/useAuth.tsx`, `src/test/access-control.test.ts`, `src/hooks/useMonteurData.ts`, `src/components/monteur/MonteurShell.tsx`, `MonteurUI.tsx`, `src/components/BottomNav.tsx`, `src/index.css` (alleen `.monteur-dark`), `src/pages/Auth.tsx`, `Setup.tsx`, `ResetPassword.tsx`, `AuthCallback.tsx`, `Onboarding.tsx`, `OnboardingWelkom.tsx`, `ContractOndertekenen.tsx`, `NotFound.tsx`, `Mededelingen.tsx`, `ZiekMelden.tsx`, `VerlofAanvragen.tsx`, `MijnOrders.tsx`, `Profiel.tsx`, `src/pages/monteur/*` (Planning, Vandaag, Uren, Profiel), `src/components/monteur/UrenBoekenSheet.tsx`, `AppErrorBoundary.tsx`, `InstallPrompt.tsx`, `UpdatePrompt.tsx`, `VersionFooter.tsx`, `ui/sonner.tsx`, `ui/Spinner.tsx`, `MonteurSwitcher.tsx`.
- **Nieuw:** donkere pagina's `MonteurBerichten`, `MonteurChat`, `MonteurZiekMelden`, `MonteurVrijAanvragen`, `MonteurOrders`; donkere onderdelen `profiel/CertificatenDonker`, `ContractDonker`, `FaceIdDonker`; de hooks hierboven; `src/lib/monteurRoutes.ts` (lijst van monteursroutes); tests.
- **Ongewijzigd:** database, rechten, alle kantoorpagina's, `Planning.tsx`.
- `CertificatenOverzicht`, `CertificatenForm`, `ContractSectie`, `PasskeyBeveiliging` en `HandtekeningCanvas` houden hun logica; waar managers ze ook gebruiken, krijgen ze een donkere weergave ernaast in plaats van een verbouwing.

### Tests
- **Routetest (nieuw):** voor elke route in `monteurRoutes.ts` wordt het scherm getoond als monteur, wv, onderaannemer en onboarding-account, op smal en breed scherm. De test eist dat de inhoud binnen `.monteur-dark` staat en dat er geen Material Symbols in zitten. Een tweede controle vergelijkt de lijst met de routes in `App.tsx`: een nieuwe route zonder indeling (monteur of kantoor) laat de test falen.
- Dezelfde test bevestigt dat een manager op gedeelde routes het bestaande scherm houdt.
- Per omgezet scherm een korte test op de bestaande werking: inloggen en passkeyknop, gesprek openen en bericht versturen, ziekmelding en verlofaanvraag met validatie, order openen, certificaat toevoegen.
- Contrasttest op de vaste kleurparen van `.monteur-dark`.
- Alle 392 bestaande tests blijven groen.

## Controle na de bouw (alleen kijken)
Zonder in te loggen als monteur of kandidaat, zonder testaccounts en zonder gegevens te wijzigen:
- Inloggen, wachtwoord vergeten, resetten en 404 in de preview op 390 px en 1280 px: donker, geen witte stroken, echte versie in de voetregel.
- De overige schermen met verzonnen gegevens in een tijdelijke voorbeeldpagina, op beide breedtes; die pagina verwijder ik daarna.
- Toetsenbordbediening: zichtbare focus op knoppen, rijen en velden.
- Managerschermen op de gedeelde routes: onveranderd.

Wat ik niet kan controleren en dus zal melden: een echte telefoon, een echt ingelogd monteur-, onderaannemer- of kandidaataccount, en het daadwerkelijk opslaan van een ziekmelding, verlofaanvraag, bericht of handtekening.
