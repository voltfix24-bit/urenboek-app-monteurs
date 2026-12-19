import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, render, screen, fireEvent, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

// Verzonnen planning; er gaat niets naar de backend. Bewaakt dat alleen het zelf openen van een eigen dag die dag als bekeken meldt.
type Rev = { revisie: number; soort: "gewijzigd" | "vervallen"; gewijzigd_op: string };
const state = vi.hoisted(() => ({
  userId: "u1", profileId: "p1", isAnder: false,
  regels: [] as Record<string, unknown>[],
  revisies: {} as Record<string, { revisie: number; soort: "gewijzigd" | "vervallen"; gewijzigd_op: string }>,
  gezien: {} as Record<string, number>,
  offline: false, fout: false,
  gelezen: { gelezen_op: null as string | null, laatst_gepubliceerd_op: null as string | null },
  oudMarkeerAlles: vi.fn(async (_tot: string) => true),
  markeerDag: vi.fn(async (_dag: string, _revisie: number) => "ok" as "ok" | "nieuwer" | "fout"),
  markeerAlles: vi.fn(async (_tot: number) => ({ ok: true, open: 0 })),
  hoogsteRevisie: vi.fn(async (_m: string) => 12 as number | null),
  backend: 0,
}));

vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }) }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: state.userId }, profile: { full_name: "Test Persoon" }, isManager: false, isUitvoerder: false }) }));
vi.mock("@/hooks/useProfile", () => ({ useProfile: () => ({ profileId: state.profileId, profile: null, loading: false, refetch: vi.fn() }) }));
vi.mock("@/hooks/useNavBadges", () => ({ useNavBadges: () => ({ badges: { ongelezen: 0, afgekeurdeUren: 0, nieuweOrders: 0 } }) }));
vi.mock("@/hooks/useActiveMedewerker", () => ({ useActiveMedewerker: () => ({ isOnderaannemer: false, team: [], activeProfileId: state.profileId, activeLid: null, loading: false }) }));
vi.mock("@/hooks/useWeekproductie", () => ({ useMijnStukwerkInstelling: () => ({ data: false }), useMijnWeekproductie: () => ({ weekproductie: null, isError: false }) }));
vi.mock("@/hooks/useStukwerk", () => ({ useMijnStukwerk: () => ({ data: [], isError: false }), useMijnMeldingen: () => ({ data: [] }) }));
vi.mock("@/hooks/useBestek", () => ({ useMijnBestek: () => ({ data: [] }), useBestekcodes: () => ({ data: [] }) }));
vi.mock("@/hooks/useMonteurData", async () => {
  const echt = await vi.importActual<typeof import("@/hooks/useMonteurData")>("@/hooks/useMonteurData");
  return {
    ...echt,
    useMijnPlanning: () => ({ data: { regels: state.regels, revisies: state.revisies, gezien: state.gezien, offline: state.offline, fout: state.fout, bijgewerktOp: Date.now() }, isLoading: false, isError: false, isFetching: false, refetch: vi.fn() }),
    useMijnVerlof: () => ({ data: [] }),
    useMijnBoekingen: () => ({ data: [] }),
    useCollegaNamen: () => ({ data: new Map() }),
    useDoelMedewerker: () => ({ id: state.isAnder ? "p9" : state.profileId, isAnder: state.isAnder, zonderPloeg: false }),
    useGelezenStatus: () => ({ data: state.gelezen, markeerAlles: state.oudMarkeerAlles }),
    usePlanningGezien: () => ({ markeerDag: state.markeerDag, markeerAlles: state.markeerAlles, hoogsteRevisie: state.hoogsteRevisie }),
  };
});
vi.mock("@/integrations/supabase/client", () => {
  const nee = () => { state.backend++; throw new Error("geen backend in deze test"); };
  return { supabase: { from: nee, rpc: nee } };
});

import MonteurPlanningMaand from "@/pages/monteur/MonteurPlanningMaand";

const regel = (id: string, datum: string) => ({
  id, datum, starttijd: "07:00", eindtijd: "16:00", project_id: "pr1", project_naam: "Proefproject", project_nummer: "001",
  straat: "Proefstraat 1", postcode: "1234 AB", stad: "Testdorp", adres: null, werklocatie: null, contactpersoon: null, contact_telefoon: null,
  activiteit: "Monteren", collega_ids: [], updated_at: "2027-01-04T08:00:00Z", opdrachtgever_id: "og1", opdrachtgever_naam: "Proefklant", opdrachtgever_rang: 0,
});
const rev = (revisie: number, soort: Rev["soort"] = "gewijzigd"): Rev => ({ revisie, soort, gewijzigd_op: "2027-01-04T08:00:00Z" });
const boom = (pad: string) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={[pad]}><MonteurPlanningMaand /></MemoryRouter>
  </QueryClientProvider>
);
const toon = (pad = "/planning?maand=2027-01-01") => render(boom(pad));
const dagKnop = (naam: RegExp) => screen.getByRole("button", { name: naam });
const zetZichtbaar = (v: "visible" | "hidden") => { Object.defineProperty(document, "visibilityState", { configurable: true, get: () => v }); document.dispatchEvent(new Event("visibilitychange")); };

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2027-01-05T10:00:00Z"));
  localStorage.clear();
  Object.assign(state, { userId: "u1", profileId: "p1", isAnder: false, backend: 0, offline: false, fout: false, gezien: {} });
  [state.markeerDag, state.markeerAlles, state.oudMarkeerAlles, state.hoogsteRevisie].forEach((f) => f.mockClear());
  state.markeerDag.mockImplementation(async () => "ok");
  state.markeerAlles.mockImplementation(async () => ({ ok: true, open: 0 }));
  state.gelezen = { gelezen_op: null, laatst_gepubliceerd_op: null };
  state.regels = [regel("a", "2027-01-12"), regel("b", "2027-01-14")];
  state.revisies = { "2027-01-12": rev(7), "2027-01-14": rev(9) };
});
afterEach(() => { cleanup(); zetZichtbaar("visible"); vi.useRealTimers(); });

describe("bekeken planningswijzigingen", () => {
  it("alleen de kalender bekijken, van maand wisselen of een tijd open laten staan meldt niets", () => {
    toon();
    expect(dagKnop(/^dinsdag 12 januari, werk, gewijzigd$/)).toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(5 * 60_000); });
    fireEvent.click(screen.getByRole("button", { name: "Volgende maand" }));
    fireEvent.click(screen.getByRole("button", { name: "Vorige maand" }));
    act(() => { vi.advanceTimersByTime(5 * 60_000); });
    expect(state.markeerDag).not.toHaveBeenCalled();
    expect(state.markeerAlles).not.toHaveBeenCalled();
    expect(state.backend).toBe(0);
    expect(dagKnop(/^dinsdag 12 januari, werk, gewijzigd$/)).toBeInTheDocument();
  });

  it("een dag openen meldt alleen die dag, met precies de versie die getoond wordt", () => {
    toon();
    fireEvent.click(dagKnop(/^dinsdag 12 januari/));
    expect(state.markeerDag).toHaveBeenCalledTimes(1);
    expect(state.markeerDag).toHaveBeenCalledWith("2027-01-12", 7);
    // Het label blijft staan zolang de dag open is; de andere dag blijft ongezien.
    expect(screen.getByText("Gewijzigd")).toBeInTheDocument();
    expect(dagKnop(/^donderdag 14 januari, werk, gewijzigd$/)).toBeInTheDocument();
    expect(state.markeerAlles).not.toHaveBeenCalled();
  });

  it("een al bekeken versie wordt niet opnieuw gemeld en toont geen stip", () => {
    state.gezien = { "2027-01-12": 7 };
    toon();
    expect(dagKnop(/^dinsdag 12 januari, werk$/)).toBeInTheDocument();
    fireEvent.click(dagKnop(/^dinsdag 12 januari/));
    expect(state.markeerDag).not.toHaveBeenCalled();
  });

  it("een nieuwere versie die binnenkomt terwijl de dag open staat wordt niet vanzelf gemeld; je bevestigt hem zelf", async () => {
    const { rerender } = toon("/planning?maand=2027-01-01&dag=2027-01-12");
    expect(state.markeerDag).toHaveBeenCalledWith("2027-01-12", 7);
    state.gezien = { "2027-01-12": 7 };
    state.revisies = { ...state.revisies, "2027-01-12": rev(15) };
    rerender(boom("/planning?maand=2027-01-01&dag=2027-01-12"));
    expect(state.markeerDag).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/zojuist opnieuw gewijzigd/)).toBeInTheDocument();
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Ik heb het gezien" })); });
    expect(state.markeerDag).toHaveBeenLastCalledWith("2027-01-12", 15);
  });

  it("zonder verbinding, na een mislukte keer ophalen of met een verborgen scherm wordt niets gemeld", () => {
    state.offline = true;
    toon("/planning?maand=2027-01-01&dag=2027-01-12");
    expect(state.markeerDag).not.toHaveBeenCalled();
    cleanup();
    state.offline = false; state.fout = true;
    toon("/planning?maand=2027-01-01&dag=2027-01-12");
    expect(state.markeerDag).not.toHaveBeenCalled();
    cleanup();
    state.fout = false;
    zetZichtbaar("hidden");
    toon("/planning?maand=2027-01-01&dag=2027-01-12");
    expect(state.markeerDag).not.toHaveBeenCalled();
    // Terug in beeld met de dag nog open: nu heeft de gebruiker hem voor zich.
    act(() => zetZichtbaar("visible"));
    expect(state.markeerDag).toHaveBeenCalledWith("2027-01-12", 7);
  });

  it("een vervallen dag is zichtbaar op de kalender en in de dag zelf", () => {
    state.regels = [regel("b", "2027-01-14")];
    state.revisies = { "2027-01-12": rev(11, "vervallen"), "2027-01-14": rev(9) };
    toon();
    fireEvent.click(dagKnop(/^dinsdag 12 januari, vervallen$/));
    expect(screen.getByText("Vervallen")).toBeInTheDocument();
    expect(screen.getByText("Deze dag is vervallen. Je staat niet meer ingepland.")).toBeInTheDocument();
    expect(state.markeerDag).toHaveBeenCalledWith("2027-01-12", 11);
  });

  it("dagen in het verleden vragen geen actie meer", () => {
    state.regels = [regel("z", "2027-01-04")];
    state.revisies = { "2027-01-04": rev(3) };
    toon("/planning?maand=2027-01-01&dag=2027-01-04");
    expect(screen.queryByText("Gewijzigd")).not.toBeInTheDocument();
    expect(state.markeerDag).not.toHaveBeenCalled();
  });

  it("bij de planning van een ploeglid wordt niets getoond of gemeld", () => {
    state.isAnder = true;
    toon("/planning?maand=2027-01-01&dag=2027-01-12");
    expect(screen.queryByText("Gewijzigd")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Alles als gelezen markeren" })).not.toBeInTheDocument();
    expect(state.markeerDag).not.toHaveBeenCalled();
  });

  it("alles als gelezen markeren gebeurt alleen na bevestiging en tot de versie die bij het vragen bekend was", async () => {
    toon();
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Alles als gelezen markeren" })); });
    expect(state.hoogsteRevisie).toHaveBeenCalledWith("p1");
    expect(state.markeerAlles).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Annuleren" }));
    expect(state.markeerAlles).not.toHaveBeenCalled();
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Alles als gelezen markeren" })); });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Ja, alles is gelezen" })); });
    expect(state.markeerAlles).toHaveBeenCalledTimes(1);
    expect(state.markeerAlles).toHaveBeenCalledWith(12);
    expect(state.oudMarkeerAlles).not.toHaveBeenCalled();
  });

  it("komt er intussen een nieuwere wijziging bij, dan wordt de oude gelezen-status niet gezet", async () => {
    state.gelezen = { gelezen_op: "2027-01-01T00:00:00Z", laatst_gepubliceerd_op: "2027-01-04T08:00:00Z" };
    state.markeerAlles.mockImplementation(async () => ({ ok: true, open: 1 }));
    toon();
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Alles als gelezen markeren" })); });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Ja, alles is gelezen" })); });
    expect(state.oudMarkeerAlles).not.toHaveBeenCalled();
    cleanup();
    state.markeerAlles.mockImplementation(async () => ({ ok: true, open: 0 }));
    toon();
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Alles als gelezen markeren" })); });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Ja, alles is gelezen" })); });
    expect(state.oudMarkeerAlles).toHaveBeenCalledWith("2027-01-04T08:00:00Z");
  });

  it("toont wanneer de planning voor het laatst is opgehaald en zegt het eerlijk bij offline", () => {
    toon();
    expect(screen.getByRole("status")).toHaveTextContent(/^Bijgewerkt \d\d:\d\d$/);
    expect(screen.getByRole("button", { name: "Planning verversen" })).toBeInTheDocument();
    cleanup();
    state.offline = true;
    toon();
    expect(screen.getByRole("status")).toHaveTextContent(/^Offline · laatst bijgewerkt/);
  });

  it("een ongeldige datum in de URL laat het scherm niet vastlopen", () => {
    toon("/planning?maand=geen-datum&dag=2027-02-31");
    expect(screen.getByRole("button", { name: "Volgende maand" })).toBeInTheDocument();
  });
});
