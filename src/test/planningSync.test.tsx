import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider, onlineManager } from "@tanstack/react-query";
import type { ReactNode } from "react";

// Nagebootste server met verzonnen gegevens; er gaat niets naar de echte backend.
const srv = vi.hoisted(() => ({
  userId: "u1", profileId: "p1", isManager: false,
  planning: [] as Record<string, unknown>[],
  revisies: [] as { datum: string; revisie: number; soort: string; gewijzigd_op: string }[],
  gezien: [] as { datum: string; revisie: number }[],
  faal: false,
  rpc: [] as { naam: string; args: Record<string, unknown> }[],
  gezienAntwoord: { ok: true } as Record<string, unknown>,
  overzicht: [] as Record<string, unknown>[],
  tabellen: [] as string[],
}));

vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: srv.userId ? { id: srv.userId } : null, loading: false, isManager: srv.isManager, isUitvoerder: false }) }));
vi.mock("@/hooks/useProfile", () => ({ useProfile: () => ({ profileId: srv.profileId }) }));
vi.mock("@/hooks/useActiveMedewerker", () => ({ useActiveMedewerker: () => ({ isOnderaannemer: false, team: [], activeProfileId: srv.profileId }) }));
vi.mock("@/integrations/supabase/client", () => {
  const bouwer = (tabel: string) => {
    const b: Record<string, unknown> = {};
    ["select", "eq", "gte", "lte", "order", "limit"].forEach((m) => { b[m] = () => b; });
    b.then = (ok: (v: unknown) => unknown, nee: (e: unknown) => unknown) => {
      srv.tabellen.push(tabel);
      const uit = srv.faal ? { data: null, error: { message: "server kapot" } }
        : { data: tabel === "planning_revisies" ? srv.revisies : tabel === "planning_gezien" ? srv.gezien : [], error: null };
      return Promise.resolve(uit).then(ok, nee);
    };
    return b;
  };
  return {
    supabase: {
      from: (t: string) => bouwer(t),
      rpc: (naam: string, args: Record<string, unknown> = {}) => {
        srv.rpc.push({ naam, args });
        if (srv.faal) return Promise.resolve({ data: null, error: { message: "server kapot" } });
        if (naam === "get_mijn_planning_v1") return Promise.resolve({ data: srv.planning, error: null });
        if (naam === "planning_dag_gezien_v1") return Promise.resolve({ data: srv.gezienAntwoord, error: null });
        if (naam === "planning_alles_gezien_v1") return Promise.resolve({ data: { ok: true, open: 0 }, error: null });
        if (naam === "get_app_status_overzicht_v1") return Promise.resolve({ data: srv.overzicht, error: null });
        return Promise.resolve({ data: null, error: null });
      },
    },
  };
});

import { useMijnPlanning, usePlanningGezien } from "@/hooks/useMonteurData";
import { wisAppStatusGeheugen } from "@/lib/appStatus";
import { AppStatusOverzicht } from "@/components/medewerkers/AppStatusOverzicht";
import { SyncBalk } from "@/components/monteur/SyncBalk";

const zetOnline = (v: boolean) => { Object.defineProperty(navigator, "onLine", { configurable: true, get: () => v }); window.dispatchEvent(new Event(v ? "online" : "offline")); onlineManager.setOnline(v); };
const regel = (id: string, datum: string) => ({ id, datum, project_naam: "Proefproject" });
function opzet() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 2 * 60 * 1000 } } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  return { qc, wrapper };
}
const meldingen = () => srv.rpc.filter((r) => r.naam === "meld_app_status_v1");

beforeEach(() => {
  localStorage.clear();
  wisAppStatusGeheugen();
  Object.assign(srv, { userId: "u1", profileId: "p1", isManager: false, faal: false, rpc: [], tabellen: [], gezien: [], overzicht: [], gezienAntwoord: { ok: true } });
  srv.planning = [regel("a", "2027-01-12")];
  srv.revisies = [{ datum: "2027-01-12", revisie: 7, soort: "gewijzigd", gewijzigd_op: "2027-01-04T08:00:00Z" }];
  zetOnline(true);
});
afterEach(() => { cleanup(); zetOnline(true); });

describe("planning ophalen: altijd eerst de server, eerlijk over mislukken", () => {
  it("haalt eerst de revisies en daarna de planning op, en meldt de geslaagde sync één keer", async () => {
    const { wrapper } = opzet();
    const { result } = renderHook(() => useMijnPlanning("2027-01-12", "2027-01-13"), { wrapper });
    await waitFor(() => expect(result.current.data).toBeTruthy());
    expect(result.current.data).toMatchObject({ offline: false, fout: false, revisies: { "2027-01-12": { revisie: 7, soort: "gewijzigd" } }, gezien: {} });
    expect(result.current.data!.bijgewerktOp).toBeGreaterThan(0);
    const volgorde = [...srv.tabellen, ...srv.rpc.map((r) => r.naam)];
    expect(volgorde.indexOf("planning_revisies")).toBeLessThan(volgorde.indexOf("get_mijn_planning_v1"));
    await act(async () => { await result.current.refetch(); });
    expect(meldingen()).toHaveLength(1);
    expect(meldingen()[0].args).toEqual({ _versie: "test", _planning_gesynct: true });
  });

  it("mislukt het ophalen met verbinding, dan blijft de laatste planning staan met de oude tijd en 'mislukt', nooit 'actueel'", async () => {
    const { wrapper } = opzet();
    const { result } = renderHook(() => useMijnPlanning("2027-01-12", "2027-01-13"), { wrapper });
    await waitFor(() => expect(result.current.data).toBeTruthy());
    const eerst = result.current.data!.bijgewerktOp;
    srv.faal = true;
    await act(async () => { await result.current.refetch(); });
    await waitFor(() => expect(result.current.data).toMatchObject({ fout: true, offline: false, bijgewerktOp: eerst }));
    expect(result.current.data!.regels.map((r) => r.id)).toEqual(["a"]);
    expect(meldingen()).toHaveLength(1);
  });

  it("offline toont de eerder geladen eigen planning; weer online komt de verwijderde dag niet terug", async () => {
    const { wrapper } = opzet();
    const { result } = renderHook(() => useMijnPlanning("2027-01-12", "2027-01-13"), { wrapper });
    await waitFor(() => expect(result.current.data).toBeTruthy());
    zetOnline(false);
    await act(async () => { await result.current.refetch(); });
    await waitFor(() => expect(result.current.data).toMatchObject({ offline: true, fout: false }));
    expect(result.current.data!.regels).toHaveLength(1);
    // Intussen is de dag op de server vervallen.
    srv.planning = [];
    srv.revisies = [{ datum: "2027-01-12", revisie: 9, soort: "vervallen", gewijzigd_op: "2027-01-05T08:00:00Z" }];
    zetOnline(true);
    await act(async () => { await result.current.refetch(); });
    await waitFor(() => expect(result.current.data).toMatchObject({ offline: false, fout: false, regels: [], revisies: { "2027-01-12": { revisie: 9, soort: "vervallen" } } }));
    zetOnline(false);
    await act(async () => { await result.current.refetch(); });
    await waitFor(() => expect(result.current.data).toMatchObject({ offline: true, regels: [] }));
  });

  it("zonder eerder geladen planning is er offline niets te tonen en geen vals resultaat", async () => {
    zetOnline(false);
    const { wrapper } = opzet();
    const { result } = renderHook(() => useMijnPlanning("2027-01-12", "2027-01-13"), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.data).toBeUndefined();
  });

  it("na een accountwissel wordt de offline-planning van het vorige account niet gebruikt", async () => {
    const a = opzet();
    const eerste = renderHook(() => useMijnPlanning("2027-01-12", "2027-01-13"), { wrapper: a.wrapper });
    await waitFor(() => expect(eerste.result.current.data).toBeTruthy());
    eerste.unmount();
    Object.assign(srv, { userId: "u2", profileId: "p2" });
    zetOnline(false);
    const b = opzet();
    const tweede = renderHook(() => useMijnPlanning("2027-01-12", "2027-01-13"), { wrapper: b.wrapper });
    await waitFor(() => expect(tweede.result.current.isError).toBe(true));
    expect(tweede.result.current.data).toBeUndefined();
  });
});

describe("bekeken melden bij de server", () => {
  it("een geslaagde melding werkt alleen de eigen dag bij; een nieuwere versie blijft ongezien", async () => {
    const { wrapper, qc } = opzet();
    const { result } = renderHook(() => ({ plan: useMijnPlanning("2027-01-12", "2027-01-13"), gezien: usePlanningGezien() }), { wrapper });
    await waitFor(() => expect(result.current.plan.data).toBeTruthy());
    let uit = "";
    await act(async () => { uit = await result.current.gezien.markeerDag("2027-01-12", 7); });
    expect(uit).toBe("ok");
    expect(srv.rpc.find((r) => r.naam === "planning_dag_gezien_v1")?.args).toEqual({ _datum: "2027-01-12", _revisie: 7 });
    await waitFor(() => expect(result.current.plan.data!.gezien).toEqual({ "2027-01-12": 7 }));

    srv.gezienAntwoord = { ok: false, reden: "nieuwere_versie", revisie: 9 };
    srv.revisies = [{ datum: "2027-01-12", revisie: 9, soort: "gewijzigd", gewijzigd_op: "2027-01-05T08:00:00Z" }];
    await act(async () => { uit = await result.current.gezien.markeerDag("2027-01-12", 8); });
    expect(uit).toBe("nieuwer");
    await waitFor(() => expect(result.current.plan.data!.revisies["2027-01-12"].revisie).toBe(9));
    expect(result.current.plan.data!.gezien["2027-01-12"] ?? 0).toBeLessThan(9);
    expect(qc.isMutating()).toBe(0);
  });

  it("offline of bij een serverfout is er geen bevestiging", async () => {
    const { wrapper } = opzet();
    const { result } = renderHook(() => usePlanningGezien(), { wrapper });
    zetOnline(false);
    expect(await result.current.markeerDag("2027-01-12", 7)).toBe("fout");
    expect(srv.rpc.some((r) => r.naam === "planning_dag_gezien_v1")).toBe(false);
    zetOnline(true);
    srv.faal = true;
    expect(await result.current.markeerDag("2027-01-12", 7)).toBe("fout");
    expect((await result.current.markeerAlles(7)).ok).toBe(false);
  });

  it("wisselt het account tijdens de melding, dan wordt het antwoord niet gebruikt", async () => {
    const { wrapper, qc } = opzet();
    const { result, rerender } = renderHook(() => ({ plan: useMijnPlanning("2027-01-12", "2027-01-13"), gezien: usePlanningGezien() }), { wrapper });
    await waitFor(() => expect(result.current.plan.data).toBeTruthy());
    const bezig = result.current.gezien.markeerDag("2027-01-12", 7);
    Object.assign(srv, { userId: "u2", profileId: "p2" });
    rerender();
    expect(await bezig).toBe("fout");
    const oud = qc.getQueriesData<{ gezien: Record<string, number> }>({ queryKey: ["mijn-planning", "u1"] });
    expect(oud.every(([, d]) => !d || Object.keys(d.gezien).length === 0)).toBe(true);
  });
});

describe("regel met de laatste verversing", () => {
  it("valt de verbinding weg, dan staat er direct Offline in plaats van Bijgewerkt", () => {
    const { wrapper } = opzet();
    render(<SyncBalk bijgewerktOp={Date.now()} offline={false} fout={false} bezig={false} />, { wrapper });
    expect(screen.getByRole("status")).toHaveTextContent(/^Bijgewerkt/);
    act(() => zetOnline(false));
    expect(screen.getByRole("status")).toHaveTextContent(/^Offline · laatst bijgewerkt/);
  });
});

describe("overzicht App en planning bij Medewerkers", () => {
  const mensen = [{ id: "m1", naam: "Proefpersoon Een" }, { id: "m2", naam: "Proefpersoon Twee" }, { id: "m3", naam: "Proefpersoon Drie" }];
  it("is er alleen voor managers; anderen zien niets en er wordt niets opgevraagd", () => {
    const { wrapper } = opzet();
    render(<AppStatusOverzicht medewerkers={mensen} />, { wrapper });
    expect(screen.queryByText("App en planning")).not.toBeInTheDocument();
    expect(srv.rpc).toHaveLength(0);
  });

  it("toont per medewerker versie, laatste sync en onbekend, nog niet gezien of gezien", async () => {
    srv.isManager = true;
    srv.overzicht = [
      { medewerker_id: "m1", app_versie: "1.0.270112.1405", versie_gemeld_op: "2027-01-12T13:05:00Z", planning_sync_op: "2027-01-12T13:06:00Z", wijzigingen_open: 2, wijzigingen_totaal: 3, laatste_wijziging_op: "2027-01-12T12:00:00Z", laatst_gezien_op: null },
      { medewerker_id: "m2", app_versie: "1.0.270110.0900", versie_gemeld_op: "2027-01-10T08:00:00Z", planning_sync_op: "2027-01-12T07:00:00Z", wijzigingen_open: 0, wijzigingen_totaal: 1, laatste_wijziging_op: "2027-01-11T12:00:00Z", laatst_gezien_op: "2027-01-12T07:01:00Z" },
    ];
    const { wrapper } = opzet();
    render(<AppStatusOverzicht medewerkers={mensen} breed />, { wrapper });
    expect(srv.rpc).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "App en planning" }));
    // Tijdens het laden staat er nog geen "Onbekend": niets beweren zonder antwoord.
    expect(screen.queryByText("Onbekend")).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByText("Nog niet gezien · 2 dagen · laatste wijziging 12 jan 13:00")).toBeInTheDocument());
    expect(screen.getByText("Gezien op 12 jan 08:01")).toBeInTheDocument();
    expect(screen.getByText("v1.0.270112.1405 · gemeld 12 jan 14:05")).toBeInTheDocument();
    const drie = screen.getByRole("rowheader", { name: "Proefpersoon Drie" }).closest("tr")!;
    expect(drie).toHaveTextContent("OnbekendOnbekendOnbekend · geen wijziging vastgelegd vanaf vandaag");
    expect(srv.rpc.map((r) => r.naam)).toEqual(["get_app_status_overzicht_v1"]);
  });
});
