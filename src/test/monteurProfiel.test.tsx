import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const state = vi.hoisted(() => ({
  profiel: {} as Record<string, unknown>,
  updates: [] as Record<string, unknown>[],
  signOut: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => {
  const keten = (tabel: string) => {
    let patch: Record<string, unknown> | null = null;
    const k: any = {
      select: () => k, eq: () => k, neq: () => k, gte: () => k, lte: () => k, in: () => k, order: () => k, limit: () => k,
      update: (p: Record<string, unknown>) => { patch = p; return k; },
      single: () => Promise.resolve({ data: { ...state.profiel }, error: null }),
      then: (ok: (v: unknown) => unknown) => {
        if (patch) { state.updates.push(patch); Object.assign(state.profiel, patch); return Promise.resolve({ error: null }).then(ok); }
        return Promise.resolve({ data: tabel === "stukwerk_medewerkers" ? [{ opdrachtgever_id: "og-circet" }] : [], error: null }).then(ok);
      },
    };
    return k;
  };
  return { supabase: { from: keten, rpc: () => Promise.resolve({ data: [], error: null }), auth: { passkey: { list: () => Promise.resolve({ data: [], error: null }) } } } };
});
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1", email: "khalil@example.com" }, rolLabel: "Monteur", signOut: state.signOut, isManager: false, isUitvoerder: false }) }));
vi.mock("@/hooks/useProfile", () => ({ useProfile: () => ({ refetch: vi.fn(), profileId: "p1", profile: null }) }));
vi.mock("@/hooks/useNavBadges", () => ({ useNavBadges: () => ({ badges: { ongelezen: 0 } }) }));
vi.mock("@/hooks/usePasskeyStatus", () => ({ usePasskeyStatus: () => "beschikbaar" }));
vi.mock("@/hooks/useMonteurData", () => ({ useMijnPlanning: () => ({ data: { regels: [{ opdrachtgever_id: "og-circet", opdrachtgever_naam: "Circet" }] } }) }));
vi.mock("@/components/BottomNav", () => ({ BottomNav: () => null }));
vi.mock("@/components/InstallPrompt", () => ({ canShowInstallPrompt: () => false, triggerInstallPrompt: vi.fn() }));

import MonteurProfiel from "@/pages/monteur/MonteurProfiel";
import { useMijnStukwerkInstelling } from "@/hooks/useWeekproductie";

const toon = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={["/profiel"]}><MonteurProfiel /></MemoryRouter>
  </QueryClientProvider>,
);

beforeEach(() => {
  state.updates.length = 0;
  state.signOut.mockClear();
  state.profiel = { id: "p1", full_name: "Khalil Ragdou", telefoon: null, adres: null, geboortedatum: null, noodcontact_naam: null, noodcontact_tel: null, rijbewijs: false, vaste_vrije_dagen: [], account_status: "active", is_onderaannemer: false };
});

describe("Profiel en Planning delen de stukwerkinstelling", () => {
  function PlanningKant() { const q = useMijnStukwerkInstelling(); return <p data-testid="knop">{String(q.data)}</p>; }
  const metClient = (client: QueryClient, el: React.ReactNode) => render(<QueryClientProvider client={client}><MemoryRouter initialEntries={["/profiel"]}>{el}</MemoryRouter></QueryClientProvider>);

  it("Planning eerst, dan Profiel: het profiel loopt niet vast en toont het stukwerk", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const planning = metClient(client, <PlanningKant />);
    await waitFor(() => expect(screen.getByTestId("knop")).toHaveTextContent("true"));
    planning.unmount();
    metClient(client, <MonteurProfiel />);
    expect(await screen.findByText("Stukwerk voor Circet")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Productie" })).toBeInTheDocument();
  });

  it("Profiel eerst, dan Planning: de weekknop blijft", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const profiel = metClient(client, <MonteurProfiel />);
    expect(await screen.findByText("Stukwerk voor Circet")).toBeInTheDocument();
    profiel.unmount();
    metClient(client, <PlanningKant />);
    expect(screen.getByTestId("knop")).toHaveTextContent("true");
  });
});

describe("donker monteurprofiel", () => {
  it("toont de gele kaart met de ontbrekende gegevens en de labels", async () => {
    toon();
    expect(await screen.findByText("Nog 4 gegevens invullen")).toBeInTheDocument();
    expect(screen.getByText("Telefoonnummer, adres, geboortedatum, noodcontact")).toBeInTheDocument();
    expect(screen.getByText("Account actief")).toBeInTheDocument();
    expect(await screen.findByText("Stukwerk Circet")).toBeInTheDocument();
    expect(screen.getByText("Stukwerk voor Circet")).toBeInTheDocument();
    expect(document.body.classList.contains("monteur-dark")).toBe(true);
  });

  it("doorloopt de ontbrekende gegevens stap voor stap en bewaart alleen geldige invoer", async () => {
    toon();
    fireEvent.click(await screen.findByRole("button", { name: "Nu invullen" }));
    expect(screen.getByText("Stap 1 van 4")).toBeInTheDocument();
    const veld = screen.getByRole("textbox", { name: "Telefoonnummer" });
    fireEvent.change(veld, { target: { value: "abc" } });
    fireEvent.click(screen.getByRole("button", { name: "Opslaan en verder" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Vul een geldig telefoonnummer in");
    expect(state.updates).toHaveLength(0);
    fireEvent.change(veld, { target: { value: "0612345678" } });
    fireEvent.click(screen.getByRole("button", { name: "Opslaan en verder" }));
    expect(await screen.findByText("Stap 2 van 4")).toBeInTheDocument();
    expect(state.updates).toEqual([{ telefoon: "0612345678" }]);
    fireEvent.click(screen.getByRole("button", { name: "Later" }));
    expect(screen.getByText("Stap 3 van 4")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText("Nog 3 gegevens invullen")).toBeInTheDocument());
  });

  it("zonder ontbrekende gegevens is de gele kaart weg", async () => {
    Object.assign(state.profiel, { telefoon: "0612345678", adres: "Dorpsstraat 1", geboortedatum: "1997-03-02", noodcontact_naam: "Sara", noodcontact_tel: "0687654321" });
    toon();
    expect(await screen.findByText("Sara · 0687654321")).toBeInTheDocument();
    expect(screen.queryByText(/gegevens? invullen/)).toBeNull();
    expect(screen.queryByText("Toevoegen", { selector: "span.truncate" })).toBeNull();
  });

  it("uitloggen vraagt eerst om bevestiging", async () => {
    toon();
    fireEvent.click(await screen.findByRole("button", { name: "Uitloggen" }));
    expect(screen.getByText("Weet je zeker dat je wilt uitloggen?")).toBeInTheDocument();
    expect(state.signOut).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Annuleren" }));
    expect(screen.queryByText("Weet je zeker dat je wilt uitloggen?")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Uitloggen" }));
    const knoppen = screen.getAllByRole("button", { name: "Uitloggen" });
    fireEvent.click(knoppen[knoppen.length - 1]);
    expect(state.signOut).toHaveBeenCalledTimes(1);
  });

  it("rijbewijs is een schakelaar die het profiel bijwerkt", async () => {
    toon();
    const schakelaar = await screen.findByRole("switch", { name: /Rijbewijs B/ });
    expect(schakelaar).toHaveAttribute("aria-checked", "false");
    fireEvent.click(schakelaar);
    await waitFor(() => expect(screen.getByRole("switch", { name: /Rijbewijs B/ })).toHaveAttribute("aria-checked", "true"));
    expect(state.updates).toEqual([{ rijbewijs: true }]);
  });
});
