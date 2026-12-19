import { describe, it, expect, vi, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import { CONTROLE_TUSSENTIJD, OUDE_API_CACHES, isVoorbeeldHost, magServiceWorker, maakUpdateBeheer, type UpdateOmgeving } from "@/lib/appUpdate";
import { heeftOpenInvoer, isVeiligMoment, meldBezig } from "@/lib/veiligMoment";

// Nagebootste browser: geen echte service worker, geen netwerk.
class Doel {
  l = new Map<string, Set<(e: unknown) => void>>();
  addEventListener(t: string, f: (e: unknown) => void) { if (!this.l.has(t)) this.l.set(t, new Set()); this.l.get(t)!.add(f); }
  removeEventListener(t: string, f: (e: unknown) => void) { this.l.get(t)?.delete(f); }
  stuur(t: string, e: unknown = {}) { [...(this.l.get(t) ?? [])].forEach((f) => f(e)); }
  aantal() { return [...this.l.values()].reduce((s, x) => s + x.size, 0); }
}
class Werker extends Doel { state = "installed"; scriptURL = "https://app.test/sw.js"; postMessage = vi.fn(); }

function opzet(o: { toegestaan?: boolean; wachtend?: boolean; controller?: boolean } = {}) {
  const st = { nu: 1_000_000, online: true, zichtbaar: true, veilig: true, open: false, mutaties: 0, opslag: new Map<string, string>() };
  const wachtend = new Werker();
  const reg = Object.assign(new Doel(), { waiting: o.wachtend ? wachtend : null as Werker | null, installing: null as Werker | null, active: new Werker(), update: vi.fn(async () => undefined), unregister: vi.fn(async () => true) });
  const container = Object.assign(new Doel(), { controller: o.controller === false ? null : {}, register: vi.fn(async () => reg), getRegistrations: vi.fn(async () => [reg]) });
  const venster = new Doel(), doc = new Doel();
  const herlaad = vi.fn();
  const intervallen = new Map<number, () => void>();
  const kanalen: Doel[] = [];
  const caches = { delete: vi.fn(async (_naam: string) => true) };
  let nr = 0;
  const omg: UpdateOmgeving = {
    toegestaan: o.toegestaan ?? true, container: container as never, nu: () => st.nu, online: () => st.online, zichtbaar: () => st.zichtbaar,
    veilig: () => st.veilig && !st.open && st.mutaties === 0, openInvoer: () => st.open, mutaties: () => st.mutaties, herlaad,
    opslag: { getItem: (k) => st.opslag.get(k) ?? null, setItem: (k, v) => { st.opslag.set(k, v); } },
    venster: venster as never, document: doc as never,
    kanaal: () => { const k = Object.assign(new Doel(), { postMessage: vi.fn(), close: vi.fn() }); kanalen.push(k); return k as never; },
    caches, zetInterval: (f) => { intervallen.set(++nr, f); return nr; }, wisInterval: (id) => { intervallen.delete(id); },
    wacht: (ms) => (ms > 1000 ? new Promise<void>(() => undefined) : Promise.resolve()),
  };
  return { st, reg, wachtend, container, venster, doc, herlaad, intervallen, kanalen, caches, beheer: maakUpdateBeheer(omg) };
}
const rust = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };

describe("waar de service worker mag draaien", () => {
  it("niet in ontwikkeling, voorvertoning, iframe of met ?sw=off; wel op de gepubliceerde app en een eigen domein", () => {
    const basis = { prod: true, inFrame: false, zoek: "" };
    expect(magServiceWorker({ ...basis, hostname: "uren-terrevolt.lovable.app" })).toBe(true);
    expect(magServiceWorker({ ...basis, hostname: "werkboek.voorbeeld.nl" })).toBe(true);
    expect(magServiceWorker({ ...basis, hostname: "preview-v2--shop.voorbeeld.nl" })).toBe(true);
    expect(magServiceWorker({ ...basis, prod: false, hostname: "localhost" })).toBe(false);
    expect(magServiceWorker({ ...basis, inFrame: true, hostname: "uren-terrevolt.lovable.app" })).toBe(false);
    expect(magServiceWorker({ ...basis, zoek: "?sw=off", hostname: "uren-terrevolt.lovable.app" })).toBe(false);
    ["id-preview--abc.lovable.app", "preview--abc.lovable.app", "id-preview-7--abc.lovable.app", "project--abc-dev.lovable.app", "x.lovableproject.com", "lovableproject-dev.com", "a.beta.lovable.dev"]
      .forEach((h) => { expect(isVoorbeeldHost(h)).toBe(true); expect(magServiceWorker({ ...basis, hostname: h })).toBe(false); });
  });

  it("in een voorvertoning wordt niets geregistreerd en een oude app-worker weggehaald", async () => {
    const o = opzet({ toegestaan: false });
    await o.beheer.start();
    expect(o.container.register).not.toHaveBeenCalled();
    expect(o.reg.unregister).toHaveBeenCalledTimes(1);
    expect(o.beheer.getStand().status).toBe("uit");
    expect(o.venster.aantal() + o.doc.aantal()).toBe(0);
  });

  it("oude gedeelde caches met serverantwoorden worden altijd opgeruimd", async () => {
    const o = opzet({ toegestaan: false });
    await o.beheer.start();
    await rust();
    expect(o.caches.delete.mock.calls.map((c) => c[0]).sort()).toEqual([...OUDE_API_CACHES].sort());
    expect(OUDE_API_CACHES).toContain("planning-cache");
  });
});

describe("gecontroleerd bijwerken", () => {
  it("een klaarstaande versie wordt bij heropenen op een schone pagina één keer geactiveerd en dan herladen", async () => {
    const o = opzet({ wachtend: true });
    await o.beheer.start();
    await rust();
    expect(o.wachtend.postMessage).toHaveBeenCalledWith({ type: "SKIP_WAITING" });
    expect(o.beheer.getStand().status).toBe("bijwerken");
    expect(o.herlaad).not.toHaveBeenCalled();
    o.container.stuur("controllerchange");
    expect(o.herlaad).toHaveBeenCalledTimes(1);
  });

  it("met open invoer wordt nooit vanzelf herladen: de melding blijft staan, ook bij focuswissel", async () => {
    const o = opzet({ wachtend: true });
    o.st.open = true;
    await o.beheer.start();
    await rust();
    o.venster.stuur("pageshow", { persisted: true });
    o.doc.stuur("visibilitychange");
    await rust();
    expect(o.wachtend.postMessage).not.toHaveBeenCalled();
    expect(o.herlaad).not.toHaveBeenCalled();
    expect(o.beheer.getStand().status).toBe("klaar");
    // Handmatig vraagt eerst om bevestiging; pas daarna wordt bijgewerkt.
    expect(await o.beheer.pasToe()).toBe("bevestig");
    expect(o.wachtend.postMessage).not.toHaveBeenCalled();
    expect(await o.beheer.pasToe({ bevestigd: true })).toBe("ok");
    expect(o.wachtend.postMessage).toHaveBeenCalledTimes(1);
  });

  it("tijdens opslaan wordt niet bijgewerkt, ook niet na bevestigen", async () => {
    const o = opzet({ wachtend: true });
    o.st.mutaties = 1;
    await o.beheer.start();
    await rust();
    expect(await o.beheer.pasToe({ bevestigd: true })).toBe("bezig");
    expect(o.wachtend.postMessage).not.toHaveBeenCalled();
  });

  it("staat er in een ander tabblad invoer open, dan wordt niet bijgewerkt", async () => {
    const o = opzet({ wachtend: true });
    o.st.open = true;
    await o.beheer.start();
    await rust();
    o.st.open = false;
    const k = o.kanalen[0] as unknown as Doel & { postMessage: ReturnType<typeof vi.fn> };
    k.postMessage.mockImplementation((m: { type: string; id: string }) => { if (m.type === "vraag") k.stuur("message", { data: { type: "bezig", id: m.id } }); });
    expect(await o.beheer.pasToe()).toBe("ander_tabblad");
    expect(o.wachtend.postMessage).not.toHaveBeenCalled();
  });

  it("een tabblad met open invoer antwoordt 'bezig' op de vraag van een ander tabblad", async () => {
    const o = opzet();
    await o.beheer.start();
    const k = o.kanalen[0] as unknown as Doel & { postMessage: ReturnType<typeof vi.fn> };
    k.stuur("message", { data: { type: "vraag", id: "x" } });
    expect(k.postMessage).not.toHaveBeenCalled();
    o.st.open = true;
    k.stuur("message", { data: { type: "vraag", id: "y" } });
    expect(k.postMessage).toHaveBeenCalledWith({ type: "bezig", id: "y" });
  });

  it("geen herlaadlus: kort na een herlading wordt niet opnieuw vanzelf bijgewerkt", async () => {
    const o = opzet({ wachtend: true });
    o.st.opslag.set("tv_update_herladen_op", String(o.st.nu - 5_000));
    await o.beheer.start();
    await rust();
    expect(o.wachtend.postMessage).not.toHaveBeenCalled();
    expect(o.beheer.getStand().status).toBe("klaar");
    expect(await o.beheer.pasToe()).toBe("ok");
  });

  it("de eerste installatie en een update door een ander tabblad herladen niet ongevraagd bij open invoer", async () => {
    const eerste = opzet({ controller: false });
    await eerste.beheer.start();
    eerste.container.stuur("controllerchange");
    expect(eerste.herlaad).not.toHaveBeenCalled();

    const o = opzet();
    await o.beheer.start();
    o.st.open = true;
    o.container.stuur("controllerchange");
    expect(o.herlaad).not.toHaveBeenCalled();
    expect(o.beheer.getStand().status).toBe("klaar");
    // De gebruiker kiest zelf; pas na bevestigen wordt herladen.
    expect(await o.beheer.pasToe()).toBe("bevestig");
    expect(await o.beheer.pasToe({ bevestigd: true })).toBe("ok");
    expect(o.herlaad).toHaveBeenCalledTimes(1);
  });

  it("een update die midden in het gebruik wordt gevonden wacht op de gebruiker", async () => {
    const o = opzet();
    await o.beheer.start();
    await rust();
    o.st.nu += 5 * 60_000;
    const nieuw = new Werker(); nieuw.state = "installing";
    o.reg.installing = nieuw;
    o.reg.stuur("updatefound");
    nieuw.state = "installed"; o.reg.waiting = nieuw;
    nieuw.stuur("statechange");
    await rust();
    expect(o.beheer.getStand().status).toBe("klaar");
    expect(nieuw.postMessage).not.toHaveBeenCalled();
    // Later kiezen verbergt de melding; bij Profiel kan hij weer open.
    o.beheer.later();
    expect(o.beheer.getStand().uitgesteld).toBe(true);
    o.beheer.heropen();
    expect(o.beheer.getStand().uitgesteld).toBe(false);
    // Bij de volgende keer openen op een schone pagina gaat het vanzelf.
    o.doc.stuur("visibilitychange");
    await rust();
    expect(nieuw.postMessage).toHaveBeenCalledWith({ type: "SKIP_WAITING" });
  });

  it("controleert bij opstarten, terugkomen, online en handmatig, maar hooguit eens per minuut en nooit dubbel", async () => {
    const o = opzet();
    await o.beheer.start();
    await rust();
    expect(o.reg.update).toHaveBeenCalledTimes(1);
    o.venster.stuur("pageshow", { persisted: true });
    o.doc.stuur("visibilitychange");
    o.venster.stuur("online");
    await rust();
    expect(o.reg.update).toHaveBeenCalledTimes(1);
    await o.beheer.controleer();
    expect(o.reg.update).toHaveBeenCalledTimes(2);
    expect(o.beheer.getStand().laatstGecontroleerd).toBe(o.st.nu);
    o.st.nu += 61_000;
    o.venster.stuur("pageshow", { persisted: true });
    await rust();
    expect(o.reg.update).toHaveBeenCalledTimes(3);
    o.st.online = false; o.st.nu += 61_000;
    await o.beheer.controleer();
    expect(o.reg.update).toHaveBeenCalledTimes(3);
  });

  it("de periodieke controle loopt alleen terwijl de app zichtbaar is, met één timer die wordt opgeruimd", async () => {
    expect(CONTROLE_TUSSENTIJD).toBe(15 * 60 * 1000);
    const o = opzet();
    await o.beheer.start();
    await o.beheer.start();
    await rust();
    expect(o.intervallen.size).toBe(1);
    expect(o.container.register).toHaveBeenCalledTimes(1);
    o.st.zichtbaar = false;
    o.doc.stuur("visibilitychange");
    expect(o.intervallen.size).toBe(0);
    o.st.zichtbaar = true; o.st.nu += CONTROLE_TUSSENTIJD;
    o.doc.stuur("visibilitychange");
    expect(o.intervallen.size).toBe(1);
    o.beheer.stop();
    expect(o.intervallen.size).toBe(0);
    expect(o.venster.aantal() + o.doc.aantal() + o.container.aantal()).toBe(0);
  });

  it("een mislukte controle zegt dat eerlijk en claimt geen nieuwste versie", async () => {
    const o = opzet();
    o.reg.update.mockRejectedValue(new Error("netwerk"));
    await o.beheer.start();
    await rust();
    expect(o.beheer.getStand().status).toBe("fout");
    expect(o.beheer.getStand().laatstGecontroleerd).toBeNull();
  });
});

describe("veilig moment", () => {
  beforeEach(() => { document.body.innerHTML = ""; });

  it("alleen een schone overzichtspagina zonder venster, invoer of lopende opslag", () => {
    expect(isVeiligMoment({ pad: "/vandaag", mutaties: 0 })).toBe(true);
    expect(isVeiligMoment({ pad: "/planning", mutaties: 0 })).toBe(true);
    expect(isVeiligMoment({ pad: "/uren", mutaties: 0 })).toBe(false);
    expect(isVeiligMoment({ pad: "/stukwerk/abc", mutaties: 0 })).toBe(false);
    expect(isVeiligMoment({ pad: "/manager-planning", mutaties: 0 })).toBe(false);
    expect(isVeiligMoment({ pad: "/vandaag", mutaties: 1 })).toBe(false);
    document.body.innerHTML = '<div role="dialog"></div>';
    expect(isVeiligMoment({ pad: "/vandaag", mutaties: 0 })).toBe(false);
    document.body.innerHTML = '<input id="v" />';
    (document.getElementById("v") as HTMLInputElement).focus();
    expect(isVeiligMoment({ pad: "/vandaag", mutaties: 0 })).toBe(false);
  });

  it("een scherm met niet-opgeslagen invoer houdt herladen tegen tot het dat opheft", () => {
    expect(heeftOpenInvoer()).toBe(false);
    const klaar = meldBezig("proef");
    expect(heeftOpenInvoer()).toBe(true);
    expect(isVeiligMoment({ pad: "/vandaag", mutaties: 0 })).toBe(false);
    klaar();
    expect(heeftOpenInvoer()).toBe(false);
  });
});

describe("instellingen van de build", () => {
  const config = readFileSync("vite.config.ts", "utf8");
  it("de nieuwe versie wacht op de app en de plugin registreert niets zelf", () => {
    expect(config).toContain('registerType: "prompt"');
    expect(config).toContain("injectRegister: null");
    expect(config).not.toMatch(/skipWaiting:\s*true/);
    expect(config).not.toContain("autoUpdate");
  });
  it("geen antwoorden van de server in een gedeelde cache", () => {
    expect(config).not.toMatch(/runtimeCaching\s*:/);
    expect(config).not.toContain("rest\\/v1");
  });
  it("de app registreert de service worker alleen via de update-beheerder", () => {
    expect(readFileSync("src/main.tsx", "utf8")).not.toMatch(/serviceWorker|virtual:pwa/);
  });
});
