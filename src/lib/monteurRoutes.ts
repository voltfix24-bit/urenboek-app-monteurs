/**
 * Indeling van elke route in App.tsx. Elke nieuwe route moet hier een soort krijgen;
 * de routetest faalt anders. Zo glipt er geen licht scherm tussen de monteurschermen.
 *
 * - monteur:  alleen de monteursapp (altijd donker)
 * - gedeeld:  monteurs krijgen het donkere scherm, kantoor (manager/uitvoerder) het eigen scherm
 * - openbaar: zonder menubalk, voor iedereen donker (inloggen, onboarding, contract tekenen, 404)
 * - kantoor:  alleen manager/uitvoerder
 */
export type RouteSoort = "monteur" | "gedeeld" | "openbaar" | "kantoor";

export const ROUTE_INDELING: Record<string, RouteSoort> = {
  "/login": "openbaar",
  "/setup": "openbaar",
  "/reset-password": "openbaar",
  "/auth/callback": "openbaar",
  "/onboarding": "openbaar",
  "/onboarding-welkom": "openbaar",
  "/contract/ondertekenen/:token": "openbaar",
  "*": "openbaar",

  "/": "gedeeld",
  "/planning": "gedeeld",
  "/mededelingen": "gedeeld",
  "/profiel": "gedeeld",
  "/mijn-orders": "gedeeld",
  "/ziek-melden": "gedeeld",
  "/verlof-aanvragen": "gedeeld",

  "/vandaag": "monteur",
  "/uren": "monteur",
  "/stukwerk/:planningId": "monteur",
  "/mijn-weekproductie": "monteur",

  "/stukwerk": "kantoor",
  "/dashboard": "kantoor",
  "/goedkeuring": "kantoor",
  "/overuren": "kantoor",
  "/rapportage": "kantoor",
  "/manager-planning": "kantoor",
  "/financien": "kantoor",
  "/projecten": "kantoor",
  "/projecten/:projectId/planning": "kantoor",
  "/opdrachtgevers": "kantoor",
  "/medewerkers": "kantoor",
  "/onderaannemers": "kantoor",
  "/inkooporders": "kantoor",
  "/beheer/intake-regels": "kantoor",
  "/beheer/tarieven": "kantoor",
  "/beheer/bedrijf": "kantoor",
  "/beheer/planner-koppeling": "kantoor",
  "/kandidaten": "kantoor",
  "/kandidaten/:kandidaatId/contract": "kantoor",
  "/proef/dagbon": "kantoor",
};

/** Routes die een monteur in de monteursstijl moet zien. */
export const MONTEUR_ROUTES = Object.entries(ROUTE_INDELING).filter(([, s]) => s !== "kantoor").map(([p]) => p);
