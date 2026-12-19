import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, renderHook } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { plusDagen, vandaagNL } from "@/lib/datumNL";

// Verzonnen gegevens; er gaat niets naar de backend. Controleert dat de donkere schermen de bestaande werking houden.
const state = vi.hoisted(() => ({
  inserts: [] as { tabel: string; rij: Record<string, unknown> }[],
  updates: [] as { tabel: string; rij: Record<string, unknown> }[],
  tabellen: {} as Record<string, unknown[]>,
  ploeg: { isOnderaannemer: false, team: [] as { id: string; full_name: string; is_self: boolean }[], activeProfileId: "p1" as string | null },
}));

vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn() }) }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1" }, isManager: false, isUitvoerder: false }) }));
vi.mock("@/hooks/useProfile", () => ({ useProfile: () => ({ profileId: "p1", profile: { id: "p1", full_name: "Test Persoon", account_status: "active" }, loading: false, refetch: vi.fn() }) }));
vi.mock("@/hooks/useNavBadges", () => ({ useNavBadges: () => ({ badges: { ongelezen: 0, afgekeurdeUren: 0, nieuweOrders: 0 } }) }));
vi.mock("@/hooks/useActiveMedewerker", () => ({
  useActiveMedewerker: () => ({ ...state.ploeg, activeLid: state.ploeg.team.find((t) => t.id === state.ploeg.activeProfileId) ?? null, setActiveProfileId: vi.fn(), loading: false }),
}));
vi.mock("@/integrations/supabase/client", () => {
  const vraag = (tabel: string) => {
    const antwoord = { data: state.tabellen[tabel] ?? [], error: null };
    const k: Record<string, unknown> = {};
    for (const m of ["select", "eq", "neq", "in", "is", "order", "gte", "lte", "limit"]) k[m] = () => k;
    k.single = () => Promise.resolve({ data: (state.tabellen[tabel] ?? [])[0] ?? null, error: null });
    k.maybeSingle = k.single;
    k.insert = (rij: Record<string, unknown>) => { state.inserts.push({ tabel, rij }); return k; };
    k.update = (rij: Record<string, unknown>) => { state.updates.push({ tabel, rij }); return k; };
    k.then = (res: (v: unknown) => void) => res(antwoord);
    return k;
  };
  const kanaal: Record<string, unknown> = {};
  kanaal.on = () => kanaal; kanaal.subscribe = () => kanaal;
  return { supabase: { from: vraag, channel: () => kanaal, removeChannel: () => undefined } };
});

import ZiekMelden from "@/pages/ZiekMelden";
import MonteurZiekMelden from "@/pages/monteur/MonteurZiekMelden";
import MonteurVrijAanvragen from "@/pages/monteur/MonteurVrijAanvragen";
import MonteurBerichten from "@/pages/monteur/MonteurBerichten";
import { useDoelMedewerker } from "@/hooks/useMonteurData";

// De menubalk leest de stukwerkinstelling; daarvoor is een (lege) QueryClient per test nodig.
const toon = (el: React.ReactNode, pad = "/") => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter initialEntries={[pad]}>{el}</MemoryRouter></QueryClientProvider>);

beforeEach(() => {
  state.inserts.length = 0; state.updates.length = 0; state.tabellen = {};
  state.ploeg = { isOnderaannemer: false, team: [], activeProfileId: "p1" };
  Element.prototype.scrollTo = vi.fn();
});

describe("Ziek melden (donker)", () => {
  it("verstuurt de ziekmelding voor vandaag met opmerking en toont de bevestiging", async () => {
    toon(<MonteurZiekMelden />);
    expect(screen.getByRole("link", { name: /Bel TerreVolt/ })).toHaveAttribute("href", "tel:0624469136");
    fireEvent.change(screen.getByLabelText("Opmerking (niet verplicht)"), { target: { value: "Griep" } });
    fireEvent.click(screen.getByRole("button", { name: "Ziekmelding versturen" }));
    expect(await screen.findByText("Ziekmelding verstuurd")).toBeInTheDocument();
    const vandaag = vandaagNL();
    expect(state.inserts).toEqual([{ tabel: "beschikbaarheid", rij: { medewerker_id: "p1", type: "ziek", datum_van: vandaag, datum_tot: vandaag, reden: "Griep", status: "goedgekeurd" } }]);
  });
});

describe("Ziek melden: eerste werkdag", () => {
  it("slaat de dag vóór de eerste werkdag op en toont vooraf de exacte afwezigheid", async () => {
    toon(<MonteurZiekMelden />);
    const vandaag = vandaagNL();
    expect(screen.getByRole("status")).toHaveTextContent(/Je staat alleen vandaag \(.+\) als ziek in de planning\./);
    const veld = screen.getByLabelText("Eerste dag dat je weer werkt (niet verplicht)");
    expect(veld).toHaveAttribute("min", plusDagen(vandaag, 1));
    fireEvent.change(veld, { target: { value: plusDagen(vandaag, 3) } });
    expect(screen.getByRole("status")).toHaveTextContent(/Je staat van .+ t\/m .+ als ziek in de planning\. Op .+ sta je weer als beschikbaar\./);
    fireEvent.click(screen.getByRole("button", { name: "Ziekmelding versturen" }));
    expect(await screen.findByText("Ziekmelding verstuurd")).toBeInTheDocument();
    expect(state.inserts).toEqual([{ tabel: "beschikbaarheid", rij: { medewerker_id: "p1", type: "ziek", datum_van: vandaag, datum_tot: plusDagen(vandaag, 2), reden: null, status: "goedgekeurd" } }]);
  });

  it("houdt vandaag of een dag in het verleden als eerste werkdag tegen", () => {
    toon(<MonteurZiekMelden />);
    const vandaag = vandaagNL();
    for (const terug of [vandaag, plusDagen(vandaag, -1)]) {
      fireEvent.change(screen.getByLabelText("Eerste dag dat je weer werkt (niet verplicht)"), { target: { value: terug } });
      expect(screen.getByRole("alert")).toHaveTextContent("Kies een dag na vandaag");
      expect(screen.getByRole("button", { name: "Ziekmelding versturen" })).toBeDisabled();
    }
    expect(state.inserts).toEqual([]);
  });

  it("het lichte kantoorscherm gebruikt dezelfde regel", async () => {
    toon(<ZiekMelden />);
    const vandaag = vandaagNL();
    fireEvent.change(screen.getByLabelText("Eerste dag dat je weer werkt"), { target: { value: plusDagen(vandaag, 1) } });
    fireEvent.click(screen.getByRole("button", { name: /Ziekmelding versturen/ }));
    await waitFor(() => expect(state.inserts).toHaveLength(1));
    expect(state.inserts[0].rij).toMatchObject({ datum_van: vandaag, datum_tot: vandaag });
  });
});

describe("Vrij aanvragen (donker)", () => {
  it("kan pas versturen als er een periode is gekozen", () => {
    toon(<MonteurVrijAanvragen />);
    expect(screen.getByRole("button", { name: "Aanvraag versturen" })).toBeDisabled();
    expect(screen.getByRole("radio", { name: "Vakantie" })).toHaveAttribute("aria-checked", "true");
    fireEvent.click(screen.getByRole("radio", { name: "Verlof" }));
    expect(screen.getByRole("radio", { name: "Verlof" })).toHaveAttribute("aria-checked", "true");
    expect(state.inserts).toHaveLength(0);
  });
});

describe("Berichten (donker)", () => {
  it("opent een gesprek en verstuurt een bericht in dat gesprek", async () => {
    state.tabellen = {
      gesprekken: [{ id: "g1", medewerker_id: "p1", onderwerp: "Vraag over adres", laatste_bericht_op: "2027-01-20T08:00:00Z", laatste_bericht_preview: "Welke straat?", created_at: "2027-01-20T08:00:00Z" }],
      chat_berichten: [],
      profiles_public: [{ id: "p1", full_name: "Test Persoon" }],
    };
    toon(<MonteurBerichten />, "/mededelingen");
    fireEvent.click(await screen.findByRole("button", { name: /Vraag over adres/ }));
    const veld = await screen.findByLabelText("Bericht");
    fireEvent.change(veld, { target: { value: "Het is de Kabelstraat" } });
    fireEvent.click(screen.getByRole("button", { name: "Bericht versturen" }));
    await waitFor(() => expect(state.inserts).toContainEqual({ tabel: "chat_berichten", rij: { gesprek_id: "g1", afzender_id: "p1", inhoud: "Het is de Kabelstraat" } }));
    await waitFor(() => expect(state.updates.some((u) => u.tabel === "gesprekken" && u.rij.laatste_bericht_preview === "Het is de Kabelstraat")).toBe(true));
  });

  it("toont een lege toestand zonder gesprekken", async () => {
    toon(<MonteurBerichten />, "/mededelingen");
    expect(await screen.findByText("Nog geen gesprekken")).toBeInTheDocument();
  });
});

describe("voor wie planning en uren gelden", () => {
  it("een monteur ziet en boekt altijd voor zichzelf", () => {
    const { result } = renderHook(() => useDoelMedewerker());
    expect(result.current).toEqual({ id: "p1", isAnder: false, zonderPloeg: false });
  });

  it("een onderaannemer werkt namens het gekozen ploeglid", () => {
    state.ploeg = { isOnderaannemer: true, activeProfileId: "p2", team: [{ id: "p1", full_name: "Ik", is_self: true }, { id: "p2", full_name: "Ploeglid", is_self: false }] };
    const { result } = renderHook(() => useDoelMedewerker());
    expect(result.current).toEqual({ id: "p2", isAnder: true, zonderPloeg: false });
  });

  it("een onderaannemer zonder gekoppelde monteurs ziet en boekt niets", () => {
    state.ploeg = { isOnderaannemer: true, activeProfileId: "p1", team: [{ id: "p1", full_name: "Ik", is_self: true }] };
    const { result } = renderHook(() => useDoelMedewerker());
    expect(result.current).toEqual({ id: null, isAnder: false, zonderPloeg: true });
  });
});
