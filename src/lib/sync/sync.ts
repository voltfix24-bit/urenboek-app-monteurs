// Centrale synchronisatie van de schermen die open staan: één plek voor verversen bij
// terugkomen, opnieuw verbinden, een live signaal en een rustige tik zolang de app zichtbaar is.
import type { QueryClient } from "@tanstack/react-query";

/** Gegevens van de monteursapp die meeverversen. Alleen eigen, al afgeschermde vragen; de rechten veranderen hier niet. */
export const LIVE_SLEUTELS = new Set([
  "mijn-planning", "planning-gelezen", "mijn-boekingen", "mijn-verlof",
  "mijn-stukwerk", "mijn-stukwerk-meldingen", "mijn-stukwerk-opdrachtgevers", "mijn-weekproductie",
  "mijn-bestek", "mijn-weekstaten", "mijn-bestek-bedragen", "mijn-prijsstatus", "mijn-prijslijst", "mijn-stukwerk-orders",
]);

export type SyncReden = "handmatig" | "zichtbaar" | "online" | "signaal" | "tik" | "vrij";

export const TIK = 60 * 1000;
const MIN_TUSSEN = 5 * 1000;
const SIGNAAL_WACHT = 400;

export interface SyncOmgeving {
  queryClient: Pick<QueryClient, "invalidateQueries">;
  nu: () => number;
  online: () => boolean;
  zichtbaar: () => boolean;
  /** Open invoer of venster: dan niet verversen maar onthouden voor straks. */
  bezig: () => boolean;
  opBezigWijziging: (l: () => void) => () => void;
  venster: Pick<Window, "addEventListener" | "removeEventListener"> | null;
  document: Pick<Document, "addEventListener" | "removeEventListener"> | null;
  zetInterval: (fn: () => void, ms: number) => number;
  wisInterval: (id: number) => void;
  zetTimer: (fn: () => void, ms: number) => number;
  wisTimer: (id: number) => void;
}

export function maakSync(omg: SyncOmgeving) {
  const luisteraars = new Set<(reden: SyncReden) => void>();
  const opruimers: (() => void)[] = [];
  let gestart = false;
  let laatste = 0;
  let uitgesteld = false;
  let lopend: Promise<boolean> | null = null;
  let interval: number | null = null;
  let timer: number | null = null;

  const voerUit = (reden: SyncReden): Promise<boolean> => {
    if (lopend) return lopend;
    laatste = omg.nu();
    uitgesteld = false;
    luisteraars.forEach((l) => l(reden));
    // Open schermen halen nu opnieuw op, ook binnen hun bewaartijd; gesloten schermen doen dat bij het openen.
    lopend = omg.queryClient.invalidateQueries({ predicate: (q) => LIVE_SLEUTELS.has(String(q.queryKey[0])) })
      .then(() => true, () => false).finally(() => { lopend = null; });
    return lopend;
  };

  const plan = (reden: SyncReden, ms: number) => {
    if (timer !== null) return;
    timer = omg.zetTimer(() => { timer = null; void ververs(reden); }, ms);
  };

  /** Ververst de open schermen. Geeft `false` als het nu niet kan (offline, verborgen of invoer open). */
  function ververs(reden: SyncReden): Promise<boolean> {
    if (!omg.online()) return Promise.resolve(false);
    if (reden !== "handmatig") {
      if (!omg.zichtbaar()) { uitgesteld = true; return Promise.resolve(false); }
      if (omg.bezig()) { uitgesteld = true; return Promise.resolve(false); }
      const sinds = omg.nu() - laatste;
      if (sinds < MIN_TUSSEN) {
        // Net ververst: terugkomen geeft meerdere gebeurtenissen tegelijk en die vragen geen tweede ronde.
        // Alleen een live signaal of uitgestelde invoer kan iets nieuws betekenen en volgt na de rusttijd.
        if (reden === "signaal" || reden === "vrij") plan(reden, MIN_TUSSEN - sinds);
        return Promise.resolve(false);
      }
    }
    return voerUit(reden);
  }

  /** Live signaal dat de gepubliceerde planning is gewijzigd; meerdere signalen kort na elkaar worden één verversing. */
  const signaal = () => plan("signaal", SIGNAAL_WACHT);

  const startTik = () => {
    if (interval !== null || !omg.zichtbaar()) return;
    interval = omg.zetInterval(() => { void ververs("tik"); }, TIK);
  };
  const stopTik = () => { if (interval !== null) { omg.wisInterval(interval); interval = null; } };

  const luister = (doel: SyncOmgeving["venster"] | SyncOmgeving["document"], type: string, fn: () => void) => {
    if (!doel) return;
    (doel as Window).addEventListener(type, fn);
    opruimers.push(() => (doel as Window).removeEventListener(type, fn));
  };

  function start() {
    if (gestart) return;
    gestart = true;
    luister(omg.document, "visibilitychange", () => {
      if (omg.zichtbaar()) { startTik(); void ververs("zichtbaar"); } else stopTik();
    });
    luister(omg.venster, "pageshow", () => void ververs("zichtbaar"));
    luister(omg.venster, "focus", () => void ververs("zichtbaar"));
    luister(omg.venster, "online", () => void ververs("online"));
    opruimers.push(omg.opBezigWijziging(() => { if (uitgesteld && !omg.bezig()) void ververs("vrij"); }));
    startTik();
  }

  function stop() {
    gestart = false;
    stopTik();
    if (timer !== null) { omg.wisTimer(timer); timer = null; }
    opruimers.splice(0).forEach((f) => f());
  }

  return {
    start, stop, ververs, signaal,
    /** Voor gegevens buiten de gedeelde voorraad (zoals menutellers): wordt bij elke verversing aangeroepen. */
    opVerversen: (l: (reden: SyncReden) => void) => { luisteraars.add(l); return () => { luisteraars.delete(l); }; },
    heeftUitgesteld: () => uitgesteld,
  };
}

export type Sync = ReturnType<typeof maakSync>;
