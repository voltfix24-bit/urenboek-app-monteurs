# Mijn dagbon — proef Circet stukwerk (20 en 21 januari 2027)

Route: `/proef/dagbon` (alleen managers, via `ROUTE_ACCESS` + `RoleRoute`). Geen menu-item.

## Wat dit is
- Een voorbeeld van de dagkaart op de telefoon, met vaste testgegevens uit `src/lib/dagbon.ts`.
- Alles leeft in React-state van `src/pages/DagbonProef.tsx`: herladen wist het. Geen backend, geen opslag,
  geen planning, uren, tarieven, leveranciers, facturen of orders. `src/test/dagbon.test.tsx` bewaakt dat.
- Geen tarieven en geen prijsberekening: een goedgekeurd stuk zonder afgesproken tarief is "niet orderklaar".
- Het meerdaagse blok is een fictieve, apart gemarkeerde testfixture: alleen een bloktotaal, geen dagaantal,
  en over een periode precies één keer geteld.

## Wat dit níet is
- Geen live koppeling met een persoon of account. Niemand ziet dit behalve managers.
- De gewone planningsfeed mag hiervoor niet aan: `InkooporderWizard` leest gewone planningsdiensten van
  onderaannemers en kan die als uren prijzen, ook zonder ingediende uren.

## Nodig vóór de volgende stap
1. **Accountkoppeling en eigen-Circet-afscherming op de server.** Een aparte alleen-lezen planprojectie,
   gesleuteld op het ingelogde profiel, opdrachtgever = Circet en een stabiele Planner-cel/-persoon-identiteit.
   Kantoorinformatie blijft achter. De client filtert nooit zelf.
2. **Itemcodes, eenheid en een afgesproken inkooptarief met versie/ingangsdatum** (manager-only, nooit in de
   bundel; zelfde regel als `verkooptarieven` / `kostentarieven`). Tot dan blijft alles "niet orderklaar".
3. **Orderbewaking, pas na aparte toestemming.** Stukwerk mag alleen via goedgekeurde stuks met tarief in een
   order komen, en stukwerkdagen mogen niet daarnaast als uren worden geprijsd. Indienen en goedkeuren moeten
   op de server idempotent zijn op de regel-identiteit (zoals `DagbonRegel.id` hier).
4. Schakelen: alleen een door de verantwoordelijke partij bevestigde afhankelijkheid tonen, nooit als
   toewijzing of bevoegdheid.
