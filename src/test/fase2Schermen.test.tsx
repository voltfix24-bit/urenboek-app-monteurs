import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { format, addDays } from "date-fns";
import type { StukwerkRij, Melding } from "@/lib/stukwerk/regels";
import type { KantoorKlus } from "@/hooks/useStukwerk";

// Verzonnen testgegevens; er gaat niets naar de backend.
const state = vi.hoisted(() => ({
  rijen: [] as unknown[], meldingen: [] as unknown[], kantoor: [] as unknown[],
  doorgeven: [] as unknown[], corrigeer: [] as unknown[], overig: 0,
}));

vi.mock("@/hooks/useStukwerk", () => {
  const mut = (lijst: unknown[] | null) => ({ isPending: false, mutate: (a: unknown, o?: { onSuccess?: () => void }) => { if (lijst) lijst.push(a); else state.overig++; o?.onSuccess?.(); } });
  return {
    useMijnStukwerk: () => ({ data: state.rijen, isLoading: false, isError: false, refetch: vi.fn() }),
    useMijnMeldingen: (ids: string[]) => ({ data: (state.meldingen as Melding[]).filter((m) => ids.includes(m.planning_id!)), isLoading: false, isError: false, refetch: vi.fn() }),
    useStukwerkDoorgeven: () => ({ doorgeven: mut(state.doorgeven), alsnogGemeld: mut(null) }),
    useStukwerkKantoor: () => ({ data: state.kantoor, isLoading: false, isError: false, refetch: vi.fn() }),
    useStukwerkKantoorActies: () => ({ akkoord: mut(null), meerwerk: mut(null), corrigeer: mut(state.corrigeer), overnemen: mut(null) }),
  };
});
vi.mock("@/hooks/useBestek", () => {
  // Geen bestekposten in deze test: de schermen vallen terug op de bestaande invoer per type.
  const leeg = () => ({ data: [], isLoading: false, isError: false, refetch: vi.fn(), dataUpdatedAt: 0 });
  return { useMijnBestek: leeg, useBestekcodes: leeg, useMijnWeekstaten: leeg, useMijnPrijsstatus: leeg, useMijnBedragen: leeg, useMijnStukwerkOrders: leeg, useMijnPrijslijst: leeg };
});
vi.mock("@/hooks/useMonteurData", () => ({ useMijnPlanning: () => ({ data: { regels: [] }, isLoading: false, isError: false }) }));
vi.mock("@/components/monteur/MonteurShell", () => ({
  MonteurShell: ({ children, voet, terug }: { children: React.ReactNode; voet?: React.ReactNode; terug?: string }) => <div>{children}<footer>{voet}</footer><a href={terug}>Terug</a></div>,
}));
vi.mock("@/components/PageShell", () => ({ PageShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.mock("@/components/stukwerk/KantoorWeekproductie", () => ({ KantoorWeekproductie: () => null }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/integrations/supabase/client", () => {
  const nee = () => { throw new Error("geen backend in deze test"); };
  return { supabase: { from: nee, rpc: nee } };
});

import StukwerkDoorgeven from "@/pages/monteur/StukwerkDoorgeven";
import StukwerkKantoor from "@/pages/StukwerkKantoor";
import { StukwerkKlusKaart } from "@/components/monteur/StukwerkKlusKaart";

const dag = (n: number) => format(addDays(new Date(), n), "yyyy-MM-dd");
const ddmm = (d: string) => `${d.slice(8, 10)}-${d.slice(5, 7)}`;
const ID = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const rij = (id: string, datum: string, notitie: string, o: Partial<StukwerkRij> = {}): StukwerkRij => ({ planning_id: id, datum, project_id: "p1", activiteit: "Montage", notitie, correcties: [], ...o });
const blokNotitie = (van: string, tot: string, rest: string) => `Koud werk LS | Bloktotaal (${ddmm(van)} t/m ${ddmm(tot)}, 2 geplande dagen; dagverdeling niet opgegeven): ${rest}`;

const toonKlus = (pad: string) => render(
  <MemoryRouter initialEntries={[pad]}><Routes><Route path="/stukwerk/:planningId" element={<StukwerkDoorgeven />} /></Routes></MemoryRouter>,
);

beforeEach(() => { state.rijen = []; state.meldingen = []; state.kantoor = []; state.doorgeven.length = 0; state.corrigeer.length = 0; state.overig = 0; });

describe("Aantallen doorgeven", () => {
  it("biedt twee keuzes; volgens planning bevestigt de geplande aantallen", () => {
    state.rijen = [rij(ID(1), dag(0), "Koud werk LS | 6 TEM-moffen; inschakelen volgens bronblok\nMofcodes: TEM 001")];
    toonKlus(`/stukwerk/${ID(1)}?datum=${dag(0)}`);
    expect(screen.getAllByRole("button", { pressed: false }).map((b) => b.textContent)).toEqual(expect.arrayContaining([expect.stringContaining("Volgens planning"), expect.stringContaining("Aantallen aanpassen")]));
    expect(screen.queryByText(/Minder dan gepland|Meer dan gepland/)).toBeNull();
    expect(screen.getByText("Overige werkzaamheden")).toBeInTheDocument();
    expect(screen.getByText("Inschakelen")).toBeInTheDocument();
    expect(screen.queryByText(/bronblok|telt niet als stuk/)).toBeNull();
    const knop = screen.getByRole("button", { name: "Aantallen doorgeven" });
    expect(knop).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: /Volgens planning/ }));
    fireEvent.click(knop);
    expect(state.doorgeven).toEqual([{ planningId: ID(1), regels: [{ type: "TEM", gepland: 6, uitgevoerd: 6 }], reden: "", gemeld: null, bijWie: "" }]);
  });

  it("5 in plaats van 6 TEM plus 1 extra eindmof: reden en melding samen, daarna pas doorgeven", () => {
    state.rijen = [rij(ID(1), dag(0), "Koud werk LS | 6 TEM-moffen")];
    toonKlus(`/stukwerk/${ID(1)}?datum=${dag(0)}`);
    fireEvent.click(screen.getByRole("button", { name: /Aantallen aanpassen/ }));
    fireEvent.click(screen.getByRole("button", { name: "Eén TEM-mof minder" }));
    fireEvent.click(screen.getByRole("button", { name: "+ Ander type toevoegen" }));
    const kies = screen.getByRole("group", { name: "Type toevoegen" });
    expect(within(kies).queryByRole("button", { name: "TEM-mof" })).toBeNull();
    expect(within(kies).getAllByRole("button")).toHaveLength(7);
    fireEvent.click(within(kies).getByRole("button", { name: "LS-eindmof" }));

    const verschil = screen.getByRole("region", { name: "Verschil met de planning" });
    expect(within(verschil).getByText("TEM-mof: 5 in plaats van 6 (1 minder)")).toBeInTheDocument();
    expect(within(verschil).getByText("LS-eindmof: 1, niet gepland (1 extra)")).toBeInTheDocument();
    // Beide verplichtingen staan tegelijk op het scherm.
    const reden = screen.getByLabelText("Waarom is er werk blijven liggen?");
    expect(screen.getByText(/Heb je het extra werk gemeld bij de uitvoerder/)).toBeInTheDocument();
    const knop = screen.getByRole("button", { name: "Aantallen doorgeven" });
    expect(knop).toBeDisabled();
    fireEvent.click(knop);
    expect(state.doorgeven).toHaveLength(0);

    fireEvent.change(reden, { target: { value: "Kabel niet vrijgegeven" } });
    expect(knop).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Ja" }));
    expect(knop).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Bij wie heb je het gemeld?"), { target: { value: "Uitvoerder Test" } });
    expect(knop).toBeEnabled();
    fireEvent.click(knop);
    expect(state.doorgeven).toEqual([{
      planningId: ID(1), reden: "Kabel niet vrijgegeven", gemeld: true, bijWie: "Uitvoerder Test",
      regels: [{ type: "TEM", gepland: 6, uitgevoerd: 5 }, { type: "EM", gepland: 0, uitgevoerd: 1 }],
    }]);
  });

  it("een toegevoegd type kan weer weg en later melden blijft mogelijk", () => {
    state.rijen = [rij(ID(1), dag(0), "Koud werk LS | 6 TEM-moffen")];
    toonKlus(`/stukwerk/${ID(1)}?datum=${dag(0)}`);
    fireEvent.click(screen.getByRole("button", { name: /Aantallen aanpassen/ }));
    fireEvent.click(screen.getByRole("button", { name: "+ Ander type toevoegen" }));
    fireEvent.click(screen.getByRole("button", { name: "TAM-mof" }));
    fireEvent.click(screen.getByRole("button", { name: "Eén TAM-mof minder" }));
    expect(screen.queryByRole("button", { name: "Eén TAM-mof minder" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Eén TEM-mof meer" }));
    fireEvent.click(screen.getByRole("button", { name: "Nee" }));
    fireEvent.click(screen.getByRole("button", { name: "Aantallen doorgeven" }));
    expect(state.doorgeven).toEqual([{ planningId: ID(1), regels: [{ type: "TEM", gepland: 6, uitgevoerd: 7 }], reden: "", gemeld: false, bijWie: "" }]);
  });

  it("na een beoordeling van kantoor kan er niets meer worden gewijzigd", () => {
    state.rijen = [rij(ID(1), dag(0), "Koud werk LS | 6 TEM-moffen")];
    state.meldingen = [{ id: "m", planning_id: ID(1), medewerker_id: "x", project_id: "p1", datum: dag(0), activiteit: null, reden_minder: null, extra_gemeld: null, gemeld_bij: null, doorgegeven_op: `${dag(0)}T15:00:00Z`, updated_at: `${dag(0)}T15:00:00Z`,
      regels: [{ id: "r", type: "TEM", gepland_bij_doorgeven: 6, gepland: 6, uitgevoerd: 6, akkoord: true, akkoord_aantal: 6, meerwerk_status: "nvt" }] }];
    toonKlus(`/stukwerk/${ID(1)}?datum=${dag(0)}`);
    expect(screen.getByText(/Wijzigen kan niet meer/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Wijzigen" })).toBeNull();
  });

  it("een dag in de toekomst en een onbekend aantal kunnen niet worden doorgegeven", () => {
    state.rijen = [rij(ID(1), dag(1), "Koud werk LS | 6 TEM-moffen"), rij(ID(2), dag(0), "Koud werk LS | LS-eindmof EM 111; niet nogmaals optellen\nMofcodes: EM 111")];
    const eerste = toonKlus(`/stukwerk/${ID(1)}?datum=${dag(1)}`);
    expect(screen.getByText("Aantallen doorgeven kan vanaf de werkdag zelf.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Aantallen doorgeven" })).toBeNull();
    eerste.unmount();
    toonKlus(`/stukwerk/${ID(2)}?datum=${dag(0)}`);
    expect(screen.getByText(/Het aantal is nog niet bekend/)).toBeInTheDocument();
    expect(screen.getByText("EM 111")).toBeInTheDocument();
    expect(screen.queryByText(/optellen/)).toBeNull();
    expect(screen.queryByRole("button", { name: "Aantallen doorgeven" })).toBeNull();
  });

  it("op een eerdere blokdag wijst de link naar precies de klus van de laatste dag, met de weg terug", () => {
    const n = blokNotitie(dag(-1), dag(0), "4 TEM-moffen");
    // Op de laatste dag staat op hetzelfde project ook een andere klus, die eerder sorteert.
    state.rijen = [rij(ID(0), dag(0), "Montage LS (warm) | 1 LS-eindmof"), rij(ID(3), dag(0), n), rij(ID(2), dag(-1), n)].reverse();
    toonKlus(`/stukwerk/${ID(2)}?datum=${dag(-1)}&van=productie&week=${dag(-1)}`);
    expect(screen.queryByRole("button", { name: "Aantallen doorgeven" })).toBeNull();
    expect(screen.getByRole("link", { name: /Open de klus van/ })).toHaveAttribute("href", expect.stringMatching(new RegExp(`^/stukwerk/${ID(3)}\\?datum=${dag(0)}&van=productie&week=${dag(-1)}`)));
  });
});

describe("Kluskaart in de planning", () => {
  const regel = { id: ID(2), datum: dag(-1), project_naam: "Testproject", opdrachtgever_naam: "Opdrachtgever", activiteit: "Montage", werklocatie: "Teststraat 1, Testdorp" } as never;
  it.each([["gewone volgorde", false], ["omgekeerde volgorde", true]])("het blok opent de juiste planningsregel op de laatste dag (%s)", (_n, om) => {
    const n = blokNotitie(dag(-1), dag(0), "4 TEM-moffen");
    const alle = [rij(ID(0), dag(0), "Montage LS (warm) | 1 LS-eindmof"), rij(ID(2), dag(-1), n), rij(ID(3), dag(0), n)];
    render(<MemoryRouter><StukwerkKlusKaart regel={regel} rij={alle[1]} alle={om ? [...alle].reverse() : alle} melding={null} index={0} totaal={1} vandaag={dag(0)} maand={null} /></MemoryRouter>);
    expect(screen.getByRole("link", { name: /één keer door/ })).toHaveAttribute("href", `/stukwerk/${ID(3)}?datum=${dag(0)}&dag=${dag(-1)}`);
  });
});

describe("Kantoor › klussen controleren", () => {
  const vandaag = dag(0);
  const klus = (id: string, notitie: string, o: Partial<KantoorKlus> = {}): KantoorKlus => ({
    sleutel: id, planning_id: id, datum: vandaag, medewerker_id: "m1", medewerker_naam: "Test Monteur", project_id: "p1", project_naam: "Testproject", locatie: `Locatie ${id}`, activiteit: "Montage",
    rij: { planning_id: id, datum: vandaag, project_id: "p1", medewerker_id: "m1", activiteit: "Montage", notitie, correcties: [] }, melding: null, ...o,
  });
  const toon = (pad = "/stukwerk") => render(<MemoryRouter initialEntries={[pad]}><Routes><Route path="/stukwerk" element={<StukwerkKantoor />} /></Routes></MemoryRouter>);

  beforeEach(() => {
    state.kantoor = [
      klus("a", "Koud werk LS | 2 TEM-moffen\nMofcodes: TEM 001 - TEM 002"),
      klus("b", "Koud werk LS | 2 LS-eindmoffen; eerst afstemmen\nBronnotitie: 2 LS-eindmoffen en 1 LS-eindsluiting (richting niet bevestigd)"),
      klus("c", "Koud werk LS | 6 TEM-moffen\nMofcodes: TEM 001 - TEM 002 - TEM 003 - TEM 004 - EM 005 - EM 006"),
      klus("d", "Montage LS (warm) | 1 LS-eindmof"),
    ];
  });

  it("toont het filter met tellingen, de oorzaak en de originele notitie", () => {
    toon();
    const filter = screen.getByRole("group", { name: "Klussen filteren" });
    expect(within(filter).getAllByRole("button").map((b) => b.textContent)).toEqual(["Alle klussen4", "Aantal controleren1", "Mofcodes nakijken2"]);
    fireEvent.click(within(filter).getByRole("button", { name: /Aantal controleren/ }));
    const klussen = screen.getAllByRole("region");
    expect(klussen).toHaveLength(1);
    expect(within(klussen[0]).getByText(/Notitie zegt: richting niet bevestigd/)).toBeInTheDocument();
    expect(within(klussen[0]).getByText(/Bronnotitie: 2 LS-eindmoffen en 1 LS-eindsluiting \(richting niet bevestigd\)/)).toBeVisible();
    // Corrigeren gaat via de bestaande manageractie.
    fireEvent.change(within(klussen[0]).getByLabelText("LS-eindmof"), { target: { value: "2" } });
    fireEvent.click(within(klussen[0]).getByRole("button", { name: "Gepland aantal vastleggen" }));
    expect(state.corrigeer).toEqual([{ planningId: "b", regels: [{ type: "EM", aantal: 2 }] }]);
  });

  it("mofcodes zijn een apart signaal dat niets blokkeert of verplaatst", () => {
    toon("/stukwerk?toon=mofcodes");
    const klussen = screen.getAllByRole("region");
    expect(klussen.map((k) => k.getAttribute("aria-label"))).toEqual([expect.stringContaining("Locatie c"), expect.stringContaining("Locatie d")]);
    expect(within(klussen[0]).getByRole("note")).toHaveTextContent("2 EM-codes zonder geplande LS-eindmof; 6 TEM-moffen gepland, 4 TEM-codes");
    expect(within(klussen[1]).getByRole("note")).toHaveTextContent("1 LS-eindmof zonder mofcode");
    // Het geplande aantal blijft staan en er is geen invulformulier.
    expect(within(klussen[0]).getByRole("row", { name: /TEM-mof/ })).toHaveTextContent("6");
    expect(within(klussen[0]).queryByRole("button", { name: "Gepland aantal vastleggen" })).toBeNull();
    expect(state.overig + state.corrigeer.length).toBe(0);
  });

  it("een blok dat gecontroleerd moet worden telt één keer, op de laatste dag", () => {
    const start = format(addDays(new Date(), 0), "yyyy-MM-dd");
    const week = (d: string) => format(addDays(new Date(d + "T12:00:00"), 0), "yyyy-MM-dd");
    // Twee dagen in dezelfde week: maandag en dinsdag van de huidige week.
    const ma = (() => { const d = new Date(start + "T12:00:00"); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return week(format(d, "yyyy-MM-dd")); })();
    const di = format(addDays(new Date(ma + "T12:00:00"), 1), "yyyy-MM-dd");
    const n = `Eindsluitingen MS | Bloktotaal (${ddmm(ma)} t/m ${ddmm(di)}, 2 geplande dagen; dagverdeling niet opgegeven): 2 MS-eindsluitingen\nBronnotitie: bronblok noemt ook 2 OVM`;
    state.kantoor = [klus("y", n, { datum: di }), klus("x", n, { datum: ma })].map((k) => ({ ...k, rij: { ...k.rij!, datum: k.datum } }));
    toon("/stukwerk?toon=controle");
    expect(screen.getByRole("button", { name: /Aantal controleren/ })).toHaveTextContent("1");
    expect(screen.getAllByRole("region").map((k) => k.getAttribute("aria-label"))).toEqual([expect.stringContaining("Locatie y")]);
  });
});
