import { describe, it, expect, vi } from "vitest";
import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { LIVE_SLEUTELS, TIK, maakSync, type SyncOmgeving } from "@/lib/sync/sync";

class Doel {
  l = new Map<string, Set<() => void>>();
  addEventListener(t: string, f: () => void) { if (!this.l.has(t)) this.l.set(t, new Set()); this.l.get(t)!.add(f); }
  removeEventListener(t: string, f: () => void) { this.l.get(t)?.delete(f); }
  stuur(t: string) { [...(this.l.get(t) ?? [])].forEach((f) => f()); }
  aantal() { return [...this.l.values()].reduce((s, x) => s + x.size, 0); }
}

function opzet() {
  const st = { nu: 1_000_000, online: true, zichtbaar: true, bezig: false };
  const qc = new QueryClient({ defaultOptions: { queries: { staleTime: 2 * 60 * 1000, retry: false } } });
  const venster = new Doel(), doc = new Doel();
  const intervallen = new Map<number, () => void>(), timers = new Map<number, () => void>();
  const bezigLuisteraars = new Set<() => void>();
  let nr = 0;
  const omg: SyncOmgeving = {
    queryClient: qc, nu: () => st.nu, online: () => st.online, zichtbaar: () => st.zichtbaar, bezig: () => st.bezig,
    opBezigWijziging: (l) => { bezigLuisteraars.add(l); return () => { bezigLuisteraars.delete(l); }; },
    venster: venster as never, document: doc as never,
    zetInterval: (f) => { intervallen.set(++nr, f); return nr; }, wisInterval: (id) => { intervallen.delete(id); },
    zetTimer: (f) => { timers.set(++nr, f); return nr; }, wisTimer: (id) => { timers.delete(id); },
  };
  const sync = maakSync(omg);
  const haal = vi.fn(async () => "planning");
  const open = new QueryObserver(qc, { queryKey: ["mijn-planning", "u1"], queryFn: haal });
  const stop = open.subscribe(() => undefined);
  const loopTimers = () => { const fs = [...timers.values()]; timers.clear(); fs.forEach((f) => f()); };
  const zetBezig = (v: boolean) => { st.bezig = v; bezigLuisteraars.forEach((l) => l()); };
  return { st, qc, sync, venster, doc, intervallen, timers, haal, stop, loopTimers, zetBezig };
}
const rust = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };

describe("centrale synchronisatie", () => {
  it("terug in beeld ververst het open scherm direct, ook binnen de bewaartijd van twee minuten", async () => {
    const o = opzet();
    await rust();
    expect(o.haal).toHaveBeenCalledTimes(1);
    o.sync.start();
    o.st.nu += 30_000;
    o.venster.stuur("focus");
    await rust();
    expect(o.haal).toHaveBeenCalledTimes(2);
    o.stop();
  });

  it("gesloten schermen worden gemarkeerd en halen pas bij openen opnieuw op", async () => {
    const o = opzet();
    await rust();
    const andere = vi.fn(async () => 1);
    await o.qc.fetchQuery({ queryKey: ["mijn-weekstaten", "u1"], queryFn: andere });
    await o.qc.fetchQuery({ queryKey: ["kantoor-bestek"], queryFn: async () => 1 });
    o.st.nu += 30_000;
    await o.sync.ververs("handmatig");
    expect(andere).toHaveBeenCalledTimes(1);
    expect(o.qc.getQueryState(["mijn-weekstaten", "u1"])?.isInvalidated).toBe(true);
    // Gegevens buiten de monteursapp blijven ongemoeid.
    expect(o.qc.getQueryState(["kantoor-bestek"])?.isInvalidated).toBe(false);
    o.stop();
  });

  it("alle eigen stukwerk-, order- en prijsgegevens doen mee, met dezelfde afgeschermde vragen", () => {
    ["mijn-planning", "mijn-boekingen", "mijn-stukwerk", "mijn-weekproductie", "mijn-bestek", "mijn-weekstaten", "mijn-bestek-bedragen", "mijn-prijsstatus", "mijn-prijslijst", "mijn-stukwerk-orders", "mijn-stukwerk-opdrachtgevers"]
      .forEach((k) => expect(LIVE_SLEUTELS.has(k)).toBe(true));
    expect([...LIVE_SLEUTELS].every((k) => k.startsWith("mijn-") || k === "planning-gelezen")).toBe(true);
  });

  it("elke minuut zolang de app zichtbaar is, met één timer; verborgen wordt er niets opgehaald", async () => {
    expect(TIK).toBe(60_000);
    const o = opzet();
    await rust();
    o.sync.start();
    o.sync.start();
    expect(o.intervallen.size).toBe(1);
    o.st.nu += 60_000;
    [...o.intervallen.values()][0]();
    await rust();
    expect(o.haal).toHaveBeenCalledTimes(2);
    o.st.zichtbaar = false;
    o.doc.stuur("visibilitychange");
    expect(o.intervallen.size).toBe(0);
    o.st.nu += 10 * 60_000;
    expect(await o.sync.ververs("tik")).toBe(false);
    expect(o.haal).toHaveBeenCalledTimes(2);
    o.st.zichtbaar = true;
    o.doc.stuur("visibilitychange");
    await rust();
    expect(o.intervallen.size).toBe(1);
    expect(o.haal).toHaveBeenCalledTimes(3);
    o.sync.stop();
    expect(o.intervallen.size).toBe(0);
    expect(o.venster.aantal() + o.doc.aantal()).toBe(0);
    o.stop();
  });

  it("offline wordt niets opgehaald; weer online volgt direct een verversing", async () => {
    const o = opzet();
    await rust();
    o.sync.start();
    o.st.online = false; o.st.nu += 30_000;
    expect(await o.sync.ververs("handmatig")).toBe(false);
    o.venster.stuur("focus");
    await rust();
    expect(o.haal).toHaveBeenCalledTimes(1);
    o.st.online = true;
    o.venster.stuur("online");
    await rust();
    expect(o.haal).toHaveBeenCalledTimes(2);
    o.stop();
  });

  it("een storm van signalen en gebeurtenissen wordt één verversing", async () => {
    const o = opzet();
    await rust();
    o.sync.start();
    o.st.nu += 30_000;
    for (let i = 0; i < 25; i++) o.sync.signaal();
    expect(o.timers.size).toBe(1);
    o.loopTimers();
    await rust();
    expect(o.haal).toHaveBeenCalledTimes(2);
    // Direct daarna nog meer gebeurtenissen: uitgesteld tot na de rusttijd, en dan één keer.
    o.venster.stuur("focus"); o.venster.stuur("pageshow"); o.doc.stuur("visibilitychange"); o.sync.signaal();
    await rust();
    expect(o.haal).toHaveBeenCalledTimes(2);
    expect(o.timers.size).toBe(1);
    o.st.nu += 6_000;
    o.loopTimers();
    await rust();
    expect(o.haal).toHaveBeenCalledTimes(3);
    o.stop();
  });

  it("met open invoer wordt niet ververst; na opslaan of sluiten volgt de uitgestelde verversing", async () => {
    const o = opzet();
    await rust();
    o.sync.start();
    o.st.nu += 30_000;
    o.zetBezig(true);
    o.venster.stuur("focus");
    [...o.intervallen.values()][0]();
    o.sync.signaal(); o.loopTimers();
    await rust();
    expect(o.haal).toHaveBeenCalledTimes(1);
    expect(o.qc.getQueryState(["mijn-planning", "u1"])?.isInvalidated).toBe(false);
    expect(o.sync.heeftUitgesteld()).toBe(true);
    o.st.nu += 10_000;
    o.zetBezig(false);
    await rust();
    expect(o.haal).toHaveBeenCalledTimes(2);
    expect(o.sync.heeftUitgesteld()).toBe(false);
    o.stop();
  });

  it("handmatig verversen werkt altijd direct en loopt nooit dubbel", async () => {
    const o = opzet();
    await rust();
    const a = o.sync.ververs("handmatig"), b = o.sync.ververs("handmatig");
    expect(await a).toBe(true);
    expect(await b).toBe(true);
    expect(o.haal).toHaveBeenCalledTimes(2);
    o.stop();
  });

  it("tellers buiten de gedeelde voorraad lopen mee en kunnen zich afmelden", async () => {
    const o = opzet();
    await rust();
    const teller = vi.fn();
    const af = o.sync.opVerversen(teller);
    await o.sync.ververs("handmatig");
    expect(teller).toHaveBeenCalledWith("handmatig");
    af();
    o.st.nu += 10_000;
    await o.sync.ververs("handmatig");
    expect(teller).toHaveBeenCalledTimes(1);
    o.stop();
  });
});
