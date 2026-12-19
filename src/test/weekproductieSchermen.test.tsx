import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { berekenWeekproductie, vandaagNL, weekStartVan, verschuifWeek, type WeekInvoer } from "@/lib/stukwerk/weekproductie";
import type { Melding } from "@/lib/stukwerk/regels";

// Verzonnen testgegevens; er gaat niets naar de backend.
const state = vi.hoisted(() => ({ instelling: true as boolean, invoer: [] as unknown[], weken: [] as string[], mutaties: 0 }));

vi.mock("@/hooks/useWeekproductie", async () => {
  const lib = await vi.importActual<typeof import("@/lib/stukwerk/weekproductie")>("@/lib/stukwerk/weekproductie");
  const antwoord = (week: string, filter?: string | null) => ({
    weekproductie: lib.berekenWeekproductie((state.invoer as WeekInvoer[]).filter((r) => !filter || r.medewerker_id === filter), week),
    data: { opdrachtgevers: ["Circet"] }, isLoading: false, isError: false, refetch: vi.fn(),
  });
  return {
    useMijnStukwerkInstelling: () => ({ data: state.instelling, isError: false, refetch: vi.fn() }),
    useMijnStukwerkOpdrachtgevers: () => ({ data: state.instelling ? ["og-circet"] : [], isError: false, refetch: vi.fn() }),
    useMijnWeekproductie: (week: string, enabled = true) => { if (enabled) state.weken.push(week); return enabled ? antwoord(week, "khalil") : { weekproductie: null, data: undefined, isError: false, refetch: vi.fn() }; },
    useStukwerkMonteurs: () => ({ data: [{ id: "ander", naam: "Anna Voorbeeld" }, { id: "khalil", naam: "Khalil Ragdou" }], isLoading: false, isError: false, refetch: vi.fn() }),
    useKantoorWeekproductie: (week: string, id: string | null) => antwoord(week, id),
  };
});
vi.mock("@/hooks/useBestek", () => {
  // Geen bestekposten in deze test: de schermen vallen terug op de bestaande invoer per type.
  const leeg = () => ({ data: [], isLoading: false, isError: false, refetch: vi.fn(), dataUpdatedAt: 0 });
  return { useMijnBestek: leeg, useBestekcodes: leeg, useMijnWeekstaten: leeg, useMijnPrijsstatus: leeg, useMijnBedragen: leeg, useMijnStukwerkOrders: leeg, useMijnPrijslijst: leeg, useBestekMonteurActies: () => ({ indienen: { isPending: false, mutate: vi.fn() } }) };
});
vi.mock("@/hooks/useMonteurData", () => ({ useIsDesktop: () => true, useMijnPlanning: () => ({ data: { regels: [] }, isLoading: false, isError: false }) }));
vi.mock("@/integrations/supabase/client", () => {
  const nee = () => { state.mutaties++; throw new Error("geen backend in deze test"); };
  return { supabase: { from: nee, rpc: nee } };
});

import MijnWeekproductie from "@/pages/monteur/MijnWeekproductie";
import { WeekproductieKnop } from "@/components/monteur/WeekproductieKnop";
import { KantoorWeekproductie } from "@/components/stukwerk/KantoorWeekproductie";

const WEEK = weekStartVan(vandaagNL());
const melding = (regels: Melding["regels"], o: Partial<Melding> = {}): Melding =>
  ({ id: "m1", planning_id: "a", medewerker_id: "khalil", project_id: "p", datum: WEEK, activiteit: null, reden_minder: null, extra_gemeld: null, gemeld_bij: null, doorgegeven_op: `${WEEK}T15:00:00Z`, updated_at: `${WEEK}T15:00:00Z`, regels, ...o });
const rij = (id: string, o: Partial<WeekInvoer>): WeekInvoer =>
  ({ planning_id: id, medewerker_id: "khalil", datum: WEEK, project_id: "p", activiteit: "Montage", notitie: "Koud werk LS | 6 TEM-moffen\nMofcodes: TEM 011 - TEM 007", correcties: [], locatie: "Zijde 374", melding: null, ...o });

function Plek() { const l = useLocation(); return <p data-testid="plek">{l.pathname}{l.search}</p>; }
const toon = (pad: string, element: React.ReactNode) => render(
  <MemoryRouter initialEntries={[pad]}>
    <Routes>
      <Route path="/mijn-weekproductie" element={<>{element}<Plek /></>} />
      <Route path="/stukwerk" element={<>{element}<Plek /></>} />
      <Route path="/planning" element={<><p>Planningpagina</p>{element}</>} />
    </Routes>
  </MemoryRouter>,
);

beforeEach(() => {
  state.instelling = true; state.weken.length = 0; state.mutaties = 0;
  state.invoer = [
    rij("a", { melding: melding([{ id: "r1", type: "TEM", gepland_bij_doorgeven: 6, gepland: 6, uitgevoerd: 5, akkoord: false, akkoord_aantal: null, meerwerk_status: "nvt" }], { reden_minder: "Kabel niet vrijgegeven" }) }),
    rij("b", { notitie: "Montage MS (warm) | 2 MS-verbindingsmoffen", locatie: "Watertoren" }),
    rij("c", { medewerker_id: "ander", notitie: "Koud werk LS | 9 LS-eindmoffen", locatie: "Elders" }),
  ];
});

describe("Mijn weekproductie (monteur)", () => {
  it("toont de huidige week met voortgang, groepen en let op", () => {
    toon("/mijn-weekproductie", <MijnWeekproductie />);
    expect(screen.getByRole("heading", { name: "Mijn weekproductie" })).toBeInTheDocument();
    expect(screen.getByText("1 van 2 klussen")).toBeInTheDocument();
    expect(screen.getByText("0 van 5 stuks")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Laagspanning (LS)" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Middenspanning (MS)" })).toBeInTheDocument();
    expect(screen.getByText("1 minder · 5 nog niet akkoord")).toBeInTheDocument();
    expect(screen.getByText("2 nog niet doorgegeven")).toBeInTheDocument();
    expect(screen.queryByText(/Elders/)).not.toBeInTheDocument();
    expect(state.weken).toContain(WEEK);
  });

  it("de pijlen gaan naar de vorige en volgende week, ook als die leeg is", () => {
    toon("/mijn-weekproductie", <MijnWeekproductie />);
    fireEvent.click(screen.getByRole("button", { name: "Volgende week" }));
    expect(screen.getByTestId("plek")).toHaveTextContent(`week=${verschuifWeek(WEEK, 1)}`);
    expect(screen.getByText("Geen stukwerk gepland in deze week")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Vorige week" }));
    fireEvent.click(screen.getByRole("button", { name: "Vorige week" }));
    expect(screen.getByTestId("plek")).toHaveTextContent(`week=${verschuifWeek(WEEK, -1)}`);
  });

  it("een type opent het detail met reden en mofcodes; terug behoudt de week", () => {
    toon(`/mijn-weekproductie?week=${WEEK}`, <MijnWeekproductie />);
    fireEvent.click(screen.getByRole("button", { name: "TEM-mof, details" }));
    expect(screen.getByRole("heading", { name: "TEM-mof" })).toBeInTheDocument();
    expect(screen.getByText("1 minder. Reden: Kabel niet vrijgegeven")).toBeInTheDocument();
    expect(screen.getByText("Gepland 6 · uitgevoerd 5 · akkoord 0")).toBeInTheDocument();
    expect(within(screen.getByLabelText("Mofcodes")).getByText("TEM 011")).toBeInTheDocument();
    expect(screen.getByText("Nog niet akkoord")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Terug naar de week" }));
    expect(screen.getByTestId("plek")).toHaveTextContent(`/mijn-weekproductie?week=${WEEK}`);
    expect(screen.getByRole("heading", { name: "Mijn weekproductie" })).toBeInTheDocument();
  });

  it("zonder stukwerkinstelling: geen overzicht en geen knop", () => {
    state.instelling = false;
    toon("/mijn-weekproductie", <MijnWeekproductie />);
    expect(screen.getByText("Planningpagina")).toBeInTheDocument();
    expect(screen.queryByText("Mijn weekproductie")).not.toBeInTheDocument();
    expect(state.weken).toEqual([]);
  });

  it("de knop bij de planning toont de stand van de huidige week", () => {
    toon("/planning", <WeekproductieKnop />);
    const knop = screen.getByRole("link", { name: /Mijn weekproductie/ });
    expect(knop).toHaveAttribute("href", `/mijn-weekproductie?week=${WEEK}`);
    expect(knop).toHaveTextContent(/Week \d+ · 1 van 2 klussen doorgegeven/);
  });

  it("de knop opent de week van de gekozen dag en neemt dag en maand mee", () => {
    toon("/planning", <WeekproductieKnop dag="2027-01-21" maand="2027-01-01" />);
    const knop = screen.getByRole("link", { name: /Mijn weekproductie/ });
    expect(knop).toHaveAttribute("href", "/mijn-weekproductie?week=2027-01-18&maand=2027-01-01&dag=2027-01-21");
    expect(knop).toHaveTextContent("Week 3 · geen klussen gepland");
    expect(state.weken).toEqual(["2027-01-18"]);
  });

  it("toont de klussen van de week met status en opent de juiste klus, met de weg terug", () => {
    toon(`/mijn-weekproductie?week=${WEEK}&maand=2027-05-01&dag=${WEEK}`, <MijnWeekproductie />);
    const lijst = screen.getByRole("region", { name: "Klussen deze week" });
    const links = within(lijst).getAllByRole("link");
    expect(links.map((l) => l.getAttribute("href"))).toEqual(["a", "b"].map((id) => `/stukwerk/${id}?datum=${WEEK}&van=productie&week=${WEEK}&dag=${WEEK}&maand=2027-05-01`));
    expect(within(links[0]).getByText("Nog niet akkoord")).toBeInTheDocument();
    expect(within(links[0]).getByText("Gepland 6 · uitgevoerd 5 · akkoord 0")).toBeInTheDocument();
    expect(within(links[1]).getByText("Nog niet doorgegeven")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Terug naar planning" })).toHaveAttribute("href", `/planning?maand=2027-05-01&dag=${WEEK}`);
    // Bladeren naar een andere week laat de dag uit Planning los.
    fireEvent.click(screen.getByRole("button", { name: "Volgende week" }));
    expect(screen.getByTestId("plek")).toHaveTextContent(`/mijn-weekproductie?week=${verschuifWeek(WEEK, 1)}`);
    expect(screen.queryByRole("link", { name: "Terug naar planning" })).not.toBeInTheDocument();
    expect(state.mutaties).toBe(0);
  });

  it("Uren blijft bereikbaar vanuit Productie en er staat geen urenbalk", () => {
    toon("/mijn-weekproductie", <MijnWeekproductie />);
    expect(screen.getByRole("button", { name: /Uren en orders/ })).toBeInTheDocument();
    expect(screen.queryByText(/0:00/)).not.toBeInTheDocument();
    expect(screen.getByText("Werkdagen")).toBeInTheDocument();
  });
});

describe("Kantoor › Weekproductie", () => {
  it("filtert op monteur, toont dezelfde telling en alleen leesbare inhoud", () => {
    toon("/stukwerk?tab=week&monteur=khalil", <KantoorWeekproductie weekStart={WEEK} />);
    const filter = screen.getByRole("combobox", { name: "Monteur" });
    expect(within(filter).getAllByRole("option").map((o) => o.textContent)).toEqual(["Anna Voorbeeld", "Khalil Ragdou"]);
    const wp = berekenWeekproductie((state.invoer as WeekInvoer[]).filter((r) => r.medewerker_id === "khalil"), WEEK);
    expect(screen.getByText(`${wp.klussenDoorgegeven} van ${wp.klussenTotaal}`)).toBeInTheDocument();
    expect(screen.getByText("1 minder · 5 nog niet akkoord")).toBeInTheDocument();
    // Op een breed scherm staat het eerste type met een afwijking rechts open.
    const detail = screen.getByRole("complementary", { name: "Details per type" });
    expect(within(detail).getByRole("heading", { name: "TEM-mof" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /MS-verbindingsmof/ }));
    expect(screen.getByTestId("plek")).toHaveTextContent("type=VMM");
    expect(within(detail).getByText("Gepland 2 · nog niet doorgegeven")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^(akkoord|goedgekeurd|afgewezen|besluit|gepland aantal opslaan|nieuw aantal overnemen)/i })).not.toBeInTheDocument();
    expect(state.mutaties).toBe(0);
  });

  it("een andere monteur kiezen toont diens stukwerk", () => {
    toon("/stukwerk?tab=week&monteur=khalil", <KantoorWeekproductie weekStart={WEEK} />);
    fireEvent.change(screen.getByRole("combobox", { name: "Monteur" }), { target: { value: "ander" } });
    expect(screen.getByTestId("plek")).toHaveTextContent("monteur=ander");
    expect(screen.getByText("9 nog niet doorgegeven")).toBeInTheDocument();
  });
});
