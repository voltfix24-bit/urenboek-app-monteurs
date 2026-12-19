import { describe, it, expect, vi, afterEach } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { PasToeUitkomst, UpdateBeheer, UpdateStand } from "@/lib/appUpdate";

vi.mock("@/lib/appUpdateApp", () => ({ appUpdate: { subscribe: () => () => undefined, getStand: () => ({ status: "uit", laatstGecontroleerd: null, uitgesteld: false }), start: async () => undefined }, koppelMutaties: () => undefined }));

import { UpdateMelding } from "@/components/UpdateMelding";
import { AppVersieBlok } from "@/components/AppVersieBlok";

function nepBeheer(begin: Partial<UpdateStand>, uitkomsten: PasToeUitkomst[] = ["ok"]) {
  let stand: UpdateStand = { status: "actueel", laatstGecontroleerd: null, uitgesteld: false, ...begin };
  const l = new Set<() => void>();
  const zet = (d: Partial<UpdateStand>) => { stand = { ...stand, ...d }; l.forEach((f) => f()); };
  const beheer = {
    start: vi.fn(async () => undefined), stop: vi.fn(),
    pasToe: vi.fn(async (_o?: { bevestigd?: boolean }) => uitkomsten.shift() ?? "ok"),
    controleer: vi.fn(async () => { zet({ laatstGecontroleerd: new Date(2027, 0, 12, 14, 32).getTime() }); }),
    later: vi.fn(() => zet({ uitgesteld: true })), heropen: vi.fn(() => zet({ uitgesteld: false })), meldHerladenNodig: vi.fn(),
    getStand: () => stand, subscribe: (f: () => void) => { l.add(f); return () => { l.delete(f); }; },
  };
  return { beheer: beheer as unknown as UpdateBeheer, ruw: beheer, zet };
}
const toon = (ui: React.ReactNode) => render(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>);
afterEach(cleanup);

describe("melding Nieuwe versie beschikbaar", () => {
  it("staat er niet zolang er geen nieuwe versie is, en start het bijwerken één keer", () => {
    const n = nepBeheer({ status: "actueel" });
    toon(<UpdateMelding beheer={n.beheer} />);
    expect(screen.queryByText("Nieuwe versie beschikbaar")).not.toBeInTheDocument();
    expect(n.ruw.start).toHaveBeenCalledTimes(1);
  });

  it("blijft staan tot je kiest: Nu bijwerken of Later; het is geen venster dat invoer blokkeert", async () => {
    const n = nepBeheer({ status: "klaar" });
    toon(<UpdateMelding beheer={n.beheer} />);
    expect(screen.getByText("Nieuwe versie beschikbaar")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Nu bijwerken" })); });
    expect(n.ruw.pasToe).toHaveBeenCalledWith({ bevestigd: false });
    fireEvent.click(screen.getByRole("button", { name: "Later" }));
    expect(screen.queryByText("Nieuwe versie beschikbaar")).not.toBeInTheDocument();
  });

  it("bij niet-opgeslagen invoer wordt eerst gewaarschuwd; pas 'Toch bijwerken' gaat door", async () => {
    const n = nepBeheer({ status: "klaar" }, ["bevestig", "ok"]);
    toon(<UpdateMelding beheer={n.beheer} />);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Nu bijwerken" })); });
    expect(screen.getByText(/niet-opgeslagen invoer verloren/)).toBeInTheDocument();
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Toch bijwerken" })); });
    expect(n.ruw.pasToe).toHaveBeenLastCalledWith({ bevestigd: true });
  });

  it("tijdens opslaan of met invoer in een ander tabblad wordt niet bijgewerkt", async () => {
    const n = nepBeheer({ status: "klaar" }, ["bezig", "ander_tabblad"]);
    toon(<UpdateMelding beheer={n.beheer} />);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Nu bijwerken" })); });
    expect(screen.getByText("Er wordt nog iets opgeslagen. Probeer het zo opnieuw.")).toBeInTheDocument();
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Nu bijwerken" })); });
    expect(screen.getByText(/ander tabblad/)).toBeInTheDocument();
  });
});

describe("versie bij Profiel", () => {
  it("toont de versie en controleert op verzoek op updates", async () => {
    const n = nepBeheer({ status: "actueel" });
    toon(<AppVersieBlok donker beheer={n.beheer} />);
    expect(screen.getByText("Versie vtest · 2026-01-01")).toBeInTheDocument();
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Controleer op updates" })); });
    expect(n.ruw.controleer).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("status")).toHaveTextContent("Je hebt de nieuwste versie · gecontroleerd om 14:32");
  });

  it("een uitgestelde update kan hier altijd alsnog worden geïnstalleerd", async () => {
    const n = nepBeheer({ status: "klaar", uitgesteld: true });
    toon(<><UpdateMelding beheer={n.beheer} /><AppVersieBlok beheer={n.beheer} /></>);
    expect(screen.queryByText("Nieuwe versie beschikbaar")).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Er staat een nieuwe versie klaar.");
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Nu bijwerken" })); });
    expect(n.ruw.heropen).toHaveBeenCalled();
    expect(n.ruw.pasToe).toHaveBeenCalledWith({ bevestigd: false });
  });

  it("zegt eerlijk dat controleren mislukte en biedt in de voorvertoning geen knop", () => {
    const n = nepBeheer({ status: "fout" });
    const { unmount } = toon(<AppVersieBlok beheer={n.beheer} />);
    expect(screen.getByRole("status")).toHaveTextContent(/Controleren is niet gelukt/);
    unmount();
    const uit = nepBeheer({ status: "uit" });
    toon(<AppVersieBlok beheer={uit.beheer} />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});
