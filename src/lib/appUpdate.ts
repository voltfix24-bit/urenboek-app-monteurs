// Gecontroleerd bijwerken van de app: de enige plek die de service worker registreert.
// Een nieuwe versie wacht tot de gebruiker kiest, of tot een veilig moment bij heropenen.

export type UpdateStatus = "uit" | "actueel" | "controleren" | "klaar" | "bijwerken" | "fout";
export interface UpdateStand { status: UpdateStatus; laatstGecontroleerd: number | null; uitgesteld: boolean }
export type PasToeUitkomst = "ok" | "geen" | "bezig" | "bevestig" | "ander_tabblad";
export type ControleReden = "start" | "pageshow" | "zichtbaar" | "online" | "tik" | "handmatig";

const VOORBEELD_DOMEINEN = [".lovable.app", ".gpt-eng.com", ".gptengineer.run"];

/** Voorvertoning of ontwikkelomgeving van Lovable: daar hoort geen service worker. */
export function isVoorbeeldHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  const label = h.split(".")[0];
  if (VOORBEELD_DOMEINEN.some((d) => h.endsWith(d)) && (/^(?:id-preview|preview)(?:-[a-z0-9]+)?--.+$/.test(label) || /^project--.+-dev$/.test(label))) return true;
  return ["lovableproject.com", "lovableproject-dev.com", "beta.lovable.dev"].some((d) => h === d || h.endsWith(`.${d}`));
}

/** Service worker alleen in de gepubliceerde app: niet in ontwikkeling, voorvertoning, iframe of met ?sw=off. */
export function magServiceWorker(o: { prod: boolean; inFrame: boolean; hostname: string; zoek: string }): boolean {
  if (!o.prod || o.inFrame || isVoorbeeldHost(o.hostname)) return false;
  return new URLSearchParams(o.zoek).get("sw") !== "off";
}

/** Oude gedeelde caches met antwoorden van de server; die mogen niet blijven bestaan. */
export const OUDE_API_CACHES = ["planning-cache", "projects-cache", "profiles-cache", "uren-cache", "beschikbaarheid-cache"];

export const SW_PAD = "/sw.js";
export const CONTROLE_TUSSENTIJD = 15 * 60 * 1000;
const MIN_TUSSEN_CONTROLES = 60 * 1000;
const HEROPEN_VENSTER = 20 * 1000;
const HERLAAD_RUST = 30 * 1000;
const HERLAAD_SLEUTEL = "tv_update_herladen_op";
const KANAAL = "tv-app-update";

export interface UpdateOmgeving {
  /** Mag hier een service worker draaien? */
  toegestaan: boolean;
  container: ServiceWorkerContainer | undefined;
  nu: () => number;
  online: () => boolean;
  zichtbaar: () => boolean;
  /** Schone overzichtspagina zonder open invoer of lopende opslag. */
  veilig: () => boolean;
  /** Open invoer of venster (ook buiten een overzichtspagina). */
  openInvoer: () => boolean;
  mutaties: () => number;
  herlaad: () => void;
  opslag: Pick<Storage, "getItem" | "setItem"> | null;
  venster: Pick<Window, "addEventListener" | "removeEventListener"> | null;
  document: Pick<Document, "addEventListener" | "removeEventListener"> | null;
  kanaal: () => BroadcastChannel | null;
  caches: Pick<CacheStorage, "delete"> | null;
  zetInterval: (fn: () => void, ms: number) => number;
  wisInterval: (id: number) => void;
  wacht: (ms: number) => Promise<void>;
}

export function maakUpdateBeheer(omg: UpdateOmgeving) {
  let stand: UpdateStand = { status: "uit", laatstGecontroleerd: null, uitgesteld: false };
  const luisteraars = new Set<() => void>();
  let reg: ServiceWorkerRegistration | null = null;
  let gestart = false;
  let hadController = false;
  let gevraagd = false;
  let herladenNodig = false;
  let lopend: Promise<void> | null = null;
  let laatstePoging = 0;
  let heropendOp = 0;
  let interval: number | null = null;
  let kanaal: BroadcastChannel | null = null;
  const opruimers: (() => void)[] = [];

  const zet = (deel: Partial<UpdateStand>) => { stand = { ...stand, ...deel }; luisteraars.forEach((l) => l()); };
  const recentHerladen = () => {
    try { const t = Number(omg.opslag?.getItem(HERLAAD_SLEUTEL) ?? 0); return t > 0 && omg.nu() - t < HERLAAD_RUST; } catch { return true; }
  };
  const onthoudHerladen = () => { try { omg.opslag?.setItem(HERLAAD_SLEUTEL, String(omg.nu())); } catch { /* geen opslag */ } };

  const zetKlaar = () => {
    if (stand.status === "bijwerken") return;
    zet({ status: "klaar" });
    // Alleen vlak na het (her)openen van de app vanzelf bijwerken; midden in het gebruik vraagt de melding het.
    if (omg.nu() - heropendOp < HEROPEN_VENSTER) void probeerAutomatisch();
  };

  const volg = (r: ServiceWorkerRegistration) => {
    const kijk = (w: ServiceWorker | null) => {
      if (!w) return;
      const check = () => { if (w.state === "installed" && omg.container?.controller) zetKlaar(); };
      w.addEventListener("statechange", check);
      check();
    };
    if (r.waiting && omg.container?.controller) zetKlaar();
    kijk(r.installing);
    r.addEventListener("updatefound", () => kijk(r.installing));
  };

  const anderTabbladBezig = async (): Promise<boolean> => {
    if (!kanaal) return false;
    const id = `${omg.nu()}-${Math.random().toString(36).slice(2)}`;
    let bezig = false;
    const hoor = (e: MessageEvent) => { if (e.data?.type === "bezig" && e.data.id === id) bezig = true; };
    kanaal.addEventListener("message", hoor);
    kanaal.postMessage({ type: "vraag", id });
    await omg.wacht(250);
    kanaal.removeEventListener("message", hoor);
    return bezig;
  };

  async function pasToe(o: { automatisch?: boolean; bevestigd?: boolean } = {}): Promise<PasToeUitkomst> {
    if (stand.status === "bijwerken") return "ok";
    const wachtend = reg?.waiting ?? null;
    if (!wachtend && !herladenNodig) return "geen";
    if (omg.mutaties() > 0) return "bezig";
    if (o.automatisch) { if (!omg.veilig() || recentHerladen()) return "bezig"; }
    else if (omg.openInvoer() && !o.bevestigd) return "bevestig";
    if (!wachtend) { onthoudHerladen(); zet({ status: "bijwerken" }); omg.herlaad(); return "ok"; }
    if (await anderTabbladBezig()) return "ander_tabblad";
    // Tijdens het wachten kan er alsnog iets zijn geopend.
    if (omg.mutaties() > 0) return "bezig";
    if (o.automatisch && !omg.veilig()) return "bezig";
    gevraagd = true;
    onthoudHerladen();
    zet({ status: "bijwerken" });
    wachtend.postMessage({ type: "SKIP_WAITING" });
    // Komt de nieuwe versie niet door, dan blijft de melding staan in plaats van te blijven hangen.
    void omg.wacht(10_000).then(() => { if (gevraagd && stand.status === "bijwerken") { gevraagd = false; zet({ status: "klaar" }); } });
    return "ok";
  }

  const probeerAutomatisch = () => (stand.status === "klaar" ? pasToe({ automatisch: true }) : Promise.resolve<PasToeUitkomst>("geen"));

  const bijControllerWissel = () => {
    if (!hadController) { hadController = true; return; }
    if (gevraagd) { gevraagd = false; omg.herlaad(); return; }
    // Een ander tabblad heeft bijgewerkt: dit tabblad draait nog de oude versie.
    herladenNodig = true;
    if (omg.veilig() && omg.mutaties() === 0 && !recentHerladen()) { onthoudHerladen(); zet({ status: "bijwerken" }); omg.herlaad(); return; }
    zet({ status: "klaar" });
  };

  function controleer(reden: ControleReden): Promise<void> {
    if (!reg || !omg.online()) return Promise.resolve();
    if (lopend) return lopend;
    if (reden !== "handmatig" && omg.nu() - laatstePoging < MIN_TUSSEN_CONTROLES) return Promise.resolve();
    laatstePoging = omg.nu();
    const r = reg;
    const vast = stand.status === "klaar" || stand.status === "bijwerken";
    if (!vast) zet({ status: "controleren" });
    lopend = r.update().then(() => {
      const nuVast = stand.status === "klaar" || stand.status === "bijwerken";
      zet({ laatstGecontroleerd: omg.nu(), status: nuVast ? stand.status : r.waiting && omg.container?.controller ? "klaar" : "actueel" });
    }).catch(() => {
      if (stand.status === "controleren") zet({ status: "fout" });
    }).finally(() => { lopend = null; });
    return lopend;
  }

  const heropend = (reden: ControleReden) => {
    heropendOp = omg.nu();
    void probeerAutomatisch();
    void controleer(reden);
  };
  const startInterval = () => {
    if (interval !== null || !omg.zichtbaar()) return;
    interval = omg.zetInterval(() => { if (omg.zichtbaar()) void controleer("tik"); }, CONTROLE_TUSSENTIJD);
  };
  const stopInterval = () => { if (interval !== null) { omg.wisInterval(interval); interval = null; } };

  const luister = (doel: { addEventListener: (t: string, f: EventListener) => void; removeEventListener: (t: string, f: EventListener) => void } | null, type: string, fn: EventListener) => {
    if (!doel) return;
    doel.addEventListener(type, fn);
    opruimers.push(() => doel.removeEventListener(type, fn));
  };

  async function ruimOudeCaches() {
    if (!omg.caches) return;
    await Promise.all(OUDE_API_CACHES.map((n) => omg.caches!.delete(n).catch(() => false)));
  }

  async function start(): Promise<void> {
    if (gestart) return;
    gestart = true;
    void ruimOudeCaches();
    const c = omg.container;
    if (!c) return;
    if (!omg.toegestaan) {
      // Voorvertoning, ontwikkeling of iframe: een eerder geregistreerde app-worker weghalen.
      try {
        const regs = await c.getRegistrations();
        await Promise.all(regs.filter((r) => [r.active, r.waiting, r.installing].some((w) => w?.scriptURL.endsWith(SW_PAD))).map((r) => r.unregister().catch(() => false)));
      } catch { /* niets te doen */ }
      return;
    }
    hadController = !!c.controller;
    luister(c as never, "controllerchange", bijControllerWissel);
    luister(omg.venster as never, "pageshow", () => heropend("pageshow"));
    luister(omg.venster as never, "online", () => void controleer("online"));
    luister(omg.document as never, "visibilitychange", () => {
      if (omg.zichtbaar()) { startInterval(); heropend("zichtbaar"); } else stopInterval();
    });
    kanaal = omg.kanaal();
    if (kanaal) {
      const k = kanaal;
      const hoor = (e: MessageEvent) => { if (e.data?.type === "vraag" && (omg.openInvoer() || omg.mutaties() > 0)) k.postMessage({ type: "bezig", id: e.data.id }); };
      k.addEventListener("message", hoor);
      opruimers.push(() => { k.removeEventListener("message", hoor); k.close(); });
    }
    try {
      reg = await c.register(SW_PAD, { scope: "/" });
    } catch {
      zet({ status: "fout" });
      return;
    }
    if (!gestart) return;
    zet({ status: "actueel" });
    heropendOp = omg.nu();
    volg(reg);
    startInterval();
    void controleer("start");
  }

  function stop() {
    gestart = false;
    stopInterval();
    opruimers.splice(0).forEach((f) => f());
    kanaal = null;
    reg = null;
  }

  return {
    start, stop, pasToe,
    controleer: () => controleer("handmatig"),
    later: () => zet({ uitgesteld: true }),
    heropen: () => zet({ uitgesteld: false }),
    /** Een verouderd onderdeel kon niet laden terwijl er invoer open staat: laat de gebruiker zelf kiezen. */
    meldHerladenNodig: () => { herladenNodig = true; zet({ status: "klaar", uitgesteld: false }); },
    getStand: () => stand,
    subscribe: (l: () => void) => { luisteraars.add(l); return () => { luisteraars.delete(l); }; },
  };
}

export type UpdateBeheer = ReturnType<typeof maakUpdateBeheer>;
