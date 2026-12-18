# Eén stijl voor de hele monteursapp

## Doel
Iedereen zonder manager- of uitvoerdersrol ziet op elk schermformaat alleen nog de donkere monteursweergave: zelfde kop, menubalk, kleuren, lettertype, lucide-iconen, gegroepeerde lijsten, tegels en onderbladen. Alleen vorm en opbouw veranderen. Geen databasewijzigingen.

## Vragen aan de eigenaar
Ik bouw met de voorgestelde keuze, tenzij je anders antwoordt.

1. **Regel onder het inlogscherm.** Nu staat er "System Online", "v2.4.0-Tactical" en "Support: 0800-VOLT". Alle drie zijn vaste tekst; er bestaat geen support-instelling in de code. Voorstel: alleen het echte versienummer met bouwdatum tonen, de andere twee weg. Wil je wel een supportnummer, dan heb ik het echte nummer nodig.
2. **Werkvoorbereider (wv).** Je noemt wv bij de monteurs, maar in de app telt wv nu als kantoor: zelfde rechten en schermen als de uitvoerder (weekplanning, projecten, overzicht). Er zijn op dit moment geen wv- of uitvoerdersaccounts. Voorstel: wv houdt de kantoorschermen. Anders verliest wv de weekplanning.
3. **Grote schermen.** Voorstel: de inhoud in een gecentreerde kolom (max. 560 px) en het menu met dezelfde vier onderdelen als smalle balk links. Alternatief: het menu ook op de computer onderaan.
4. **Menu van onderaannemers.** Nu: Planning, Orders, Berichten, Profiel. Voorstel: die vier blijven, in de donkere menubalk, met de monteurwisselaar in de kop van Planning. Vandaag en Uren komen er niet bij.

## Inventaris
Gecontroleerd in de routes en in de code. Aanvullingen op jouw lijst staan gemarkeerd met (nieuw).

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
| Monteur op de computer: Planning, Vandaag, Uren, Profiel | Oude lichte Planning; Vandaag en Uren sturen daarheen; licht profiel | Donker op elk formaat |
| Laadschermen (app-start, per pagina) | Licht | Donker binnen monteurschermen en vóór het inloggen |
| Foutschermen (`RouteErrorBoundary`, `AppErrorBoundary`), 404 | Licht | Donker binnen monteurschermen en vóór het inloggen; managers houden de lichte versie |
| `InstallPrompt`, `UpdatePrompt`, `VersionFooter` | Eigen opmaak | Donkere variant op monteurschermen; versieregel staat niet meer over de menubalk |
| Meldingen (toasts) | Volgen kleurvariabelen | Vaste donkere stijl op monteurschermen, boven de menubalk |
| Dialogen, bevestigingen, selects, datumvelden, uploadvelden, lege toestanden, foutmeldingen | Per scherm anders | Eén set bouwstenen (zie Techniek) |

### Blijft zoals het is
Alle kantoorschermen. De oude `Planning.tsx` blijft bestaan voor managers en uitvoerders die hun eigen planning openen; monteurs komen er niet meer.

## Fases
Elke fase is op zichzelf af en getest.

**Fase 0 – Fundament**
- Eén regel "krijgt dit account de monteursstijl": geen manager- of uitvoerdersrol, los van schermformaat. Die vervangt de twee huidige regels (alleen mobiel, zonder onderaannemers en onboarding).
- `MonteurShell` krijgt drie vormen: met menubalk, als subpagina met terugknop, en kaal (alleen logo) voor inloggen, onboarding en contract.
- Menubalk: monteurs houden Vandaag, Planning, Uren, Profiel; onderaannemers hun eigen vier onderdelen. Indeling voor grote schermen.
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
Zo bestaat elke validatie en opslag één keer.

### Onderaannemers
De donkere Planning leest nu alleen de eigen regels via `get_mijn_planning_v1`. Die functie kan geen ploeglid kiezen. Voor een gekozen ploeglid lees ik de planning op dezelfde manier als de oude pagina nu doet (bestaande rechten, geen nieuwe functie) en zet ik die om naar hetzelfde formaat. Uren boeken voor een ploeglid gebruikt het gekozen ploeglid in plaats van het eigen profiel, zoals de oude pagina. Database en rechten blijven ongewijzigd.

### Bestanden
- **Aanpassen:** `src/App.tsx`, `src/hooks/useMonteurData.ts`, `src/components/monteur/MonteurShell.tsx`, `MonteurUI.tsx`, `src/components/BottomNav.tsx`, `src/index.css` (alleen `.monteur-dark`), `src/pages/Auth.tsx`, `Setup.tsx`, `ResetPassword.tsx`, `AuthCallback.tsx`, `Onboarding.tsx`, `OnboardingWelkom.tsx`, `ContractOndertekenen.tsx`, `NotFound.tsx`, `Mededelingen.tsx`, `ZiekMelden.tsx`, `VerlofAanvragen.tsx`, `MijnOrders.tsx`, `Profiel.tsx`, `src/pages/monteur/*` (Planning, Vandaag, Uren, Profiel), `src/components/monteur/UrenBoekenSheet.tsx`, `AppErrorBoundary.tsx`, `InstallPrompt.tsx`, `UpdatePrompt.tsx`, `VersionFooter.tsx`, `ui/sonner.tsx`, `ui/Spinner.tsx`, `MonteurSwitcher.tsx`.
- **Nieuw:** donkere pagina's `MonteurBerichten`, `MonteurChat`, `MonteurZiekMelden`, `MonteurVrijAanvragen`, `MonteurOrders`; donkere onderdelen `profiel/CertificatenDonker`, `ContractDonker`, `FaceIdDonker`; de hooks hierboven; `src/lib/monteurRoutes.ts` (lijst van monteursroutes); tests.
- **Ongewijzigd:** database, rechten, functies, alle kantoorpagina's, `Planning.tsx`.
- `CertificatenOverzicht`, `CertificatenForm`, `ContractSectie`, `PasskeyBeveiliging` en `HandtekeningCanvas` houden hun logica; waar managers ze ook gebruiken, krijgen ze een donkere weergave ernaast in plaats van een verbouwing.

### Tests
- **Routetest (nieuw):** voor elke route in `monteurRoutes.ts` wordt het scherm getoond als monteur, onderaannemer en onboarding-account, op smal en breed scherm. De test eist dat de inhoud binnen `.monteur-dark` staat en dat er geen Material Symbols in zitten. Een tweede controle vergelijkt de lijst met de routes in `App.tsx`: een nieuwe route zonder indeling (monteur of kantoor) laat de test falen.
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

## Daarna
De vaste regel in het projectgeheugen ("donker alleen op mobiel voor monteurs") wordt bijgewerkt naar "donker voor alle monteursschermen op elk formaat".
