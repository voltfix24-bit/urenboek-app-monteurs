import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, render, screen, fireEvent, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

// Verzonnen planning; er gaat niets naar de backend. Bewaakt dat alleen kijken niets als gelezen markeert.
const state = vi.hoisted(() => ({
  userId: "u1", profileId: "p1", isAnder: false,
  regels: [] as Record<string, unknown>[],
  gelezen: { gelezen_op: "2027-01-01T00:00:00Z" as string | null, laatst_gepubliceerd_op: "2027-01-10T08:00:00Z" as string | null },
  markeerAlles: vi.fn(async (_tot: string) => true),
  backend: 0,
}));

vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }) }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: state.userId }, profile: { full_name: "Test Persoon" }, isManager: false, isUitvoerder: false }) }));
vi.mock("@/hooks/useProfile", () => ({ useProfile: () => ({ profileId: state.profileId, profile: null, loading: false, refetch: vi.fn() }) }));
vi.mock("@/hooks/useNavBadges", () => ({ useNavBadges: () => ({ badges: { ongelezen: 0, afgekeurdeUren: 0, nieuweOrders: 0 } }) }));
vi.mock("@/hooks/useActiveMedewerker", () => ({ useActiveMedewerker: () => ({ isOnderaannemer: false, team: [], activeProfileId: state.profileId, activeLid: null, loading: false }) }));
vi.mock("@/hooks/useWeekproductie", () => ({ useMijnStukwerkInstelling: () => ({ data: false }), useMijnWeekproductie: () => ({ weekproductie: null, isError: false }) }));
vi.mock("@/hooks/useStukwerk", () => ({ useMijnStukwerk: () => ({ data: [], isError: false }), useMijnMeldingen: () => ({ data: [] }) }));
vi.mock("@/hooks/useMonteurData", async () => {
  const echt = await vi.importActual<typeof import("@/hooks/useMonteurData")>("@/hooks/useMonteurData");
  return {
    ...echt,
    useMijnPlanning: () => ({ data: { regels: state.regels, offline: false, bijgewerktOp: 0 }, isLoading: false, isError: false, refetch: vi.fn() }),
    useMijnVerlof: () => ({ data: [] }),
    useMijnBoekingen: () => ({ data: [] }),
    useCollegaNamen: () => ({ data: new Map() }),
    useDoelMedewerker: () => ({ id: state.isAnder ? "p9" : state.profileId, isAnder: state.isAnder, zonderPloeg: false }),
    useGelezenStatus: () => ({ data: state.gelezen, markeerAlles: state.markeerAlles }),
  };
});
vi.mock("@/integrations/supabase/client", () => {
  const nee = () => { state.backend++; throw new Error("geen backend in deze test"); };
  return { supabase: { from: nee, rpc: nee } };
});

import MonteurPlanningMaand from "@/pages/monteur/MonteurPlanningMaand";
import { gezienSleutel, leesGezien } from "@/lib/planningGezien";

const regel = (id: string, datum: string, updated_at: string) => ({
  id, datum, starttijd: "07:00", eindtijd: "16:00", project_id: "pr1", project_naam: "Proefproject", project_nummer: "001",
  straat: "Proefstraat 1", postcode: "1234 AB", stad: "Testdorp", adres: null, werklocatie: null, contactpersoon: null, contact_telefoon: null,
  activiteit: "Monteren", collega_ids: [], updated_at, opdrachtgever_id: "og1", opdrachtgever_naam: "Proefklant", opdrachtgever_rang: 0,
});
const toon = (pad = "/planning?maand=2027-01-01") => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={[pad]}><MonteurPlanningMaand /></MemoryRouter>
  </QueryClientProvider>,
);
const dagKnop = (naam: RegExp) => screen.getByRole("button", { name: naam });
const opslag = () => leesGezien(gezienSleutel(state.userId, state.profileId));

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  state.userId = "u1"; state.profileId = "p1"; state.isAnder = false; state.backend = 0;
  state.markeerAlles.mockClear();
  state.gelezen = { gelezen_op: "2027-01-01T00:00:00Z", laatst_gepubliceerd_op: "2027-01-10T08:00:00Z" };
  state.regels = [regel("a", "2027-01-12", "2027-01-10T08:00:00Z"), regel("b", "2027-01-14", "2027-01-10T08:00:00Z")];
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe("gelezen-status van de planning", () => {
  it("alleen de kalender bekijken of van maand wisselen markeert niets, ook niet na een tijdje", () => {
    toon();
    expect(dagKnop(/^dinsdag 12 januari, werk, gewijzigd$/)).toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(60_000); });
    fireEvent.click(screen.getByRole("button", { name: "Volgende maand" }));
    fireEvent.click(screen.getByRole("button", { name: "Vorige maand" }));
    act(() => { vi.advanceTimersByTime(60_000); });
    expect(state.markeerAlles).not.toHaveBeenCalled();
    expect(state.backend).toBe(0);
    expect(opslag()).toEqual({});
    expect(dagKnop(/^dinsdag 12 januari, werk, gewijzigd$/)).toBeInTheDocument();
  });

  it("een dag openen markeert alleen die dag en die versie, lokaal", () => {
    toon();
    fireEvent.click(dagKnop(/^dinsdag 12 januari/));
    expect(opslag()).toEqual({ "2027-01-12": "2027-01-10T08:00:00Z" });
    // Het label blijft staan zolang de dag open is; de andere dag blijft ongezien.
    expect(screen.getByText("Gewijzigd")).toBeInTheDocument();
    expect(dagKnop(/^donderdag 14 januari, werk, gewijzigd$/)).toBeInTheDocument();
    expect(state.markeerAlles).not.toHaveBeenCalled();
    expect(state.backend).toBe(0);
    cleanup();
    toon();
    expect(dagKnop(/^dinsdag 12 januari, werk$/)).toBeInTheDocument();
    expect(dagKnop(/^donderdag 14 januari, werk, gewijzigd$/)).toBeInTheDocument();
  });

  it("een nieuwere wijziging van dezelfde dag is weer ongezien", () => {
    toon("/planning?maand=2027-01-01&dag=2027-01-12");
    expect(opslag()).toEqual({ "2027-01-12": "2027-01-10T08:00:00Z" });
    cleanup();
    state.regels = [regel("a", "2027-01-12", "2027-01-11T07:00:00Z"), regel("b", "2027-01-14", "2027-01-10T08:00:00Z")];
    state.gelezen = { gelezen_op: "2027-01-01T00:00:00Z", laatst_gepubliceerd_op: "2027-01-11T07:00:00Z" };
    toon();
    expect(dagKnop(/^dinsdag 12 januari, werk, gewijzigd$/)).toBeInTheDocument();
  });

  it("markeringen zijn gebonden aan het account", () => {
    toon("/planning?maand=2027-01-01&dag=2027-01-12");
    cleanup();
    state.userId = "u2"; state.profileId = "p2";
    toon();
    expect(dagKnop(/^dinsdag 12 januari, werk, gewijzigd$/)).toBeInTheDocument();
    expect(opslag()).toEqual({});
  });

  it("bij de planning van een ploeglid wordt niets getoond of gemarkeerd", () => {
    state.isAnder = true;
    toon("/planning?maand=2027-01-01&dag=2027-01-12");
    expect(screen.queryByText("Gewijzigd")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Alles als gelezen markeren" })).not.toBeInTheDocument();
    expect(localStorage.length).toBe(0);
  });

  it("alles als gelezen markeren gebeurt alleen na een bewuste bevestiging, tot de geziene publicatie", async () => {
    toon();
    fireEvent.click(screen.getByRole("button", { name: "Alles als gelezen markeren" }));
    expect(state.markeerAlles).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Annuleren" }));
    expect(state.markeerAlles).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Alles als gelezen markeren" }));
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Ja, alles is gelezen" })); });
    expect(state.markeerAlles).toHaveBeenCalledTimes(1);
    expect(state.markeerAlles).toHaveBeenCalledWith("2027-01-10T08:00:00Z");
  });

  it("een ongeldige datum in de URL laat het scherm niet vastlopen", () => {
    toon("/planning?maand=geen-datum&dag=2027-02-31");
    expect(screen.getByRole("button", { name: "Volgende maand" })).toBeInTheDocument();
  });
});
