import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { format } from "date-fns";
import type { BestekRegel, Bestekcode } from "@/lib/stukwerk/bestek";

// Verzonnen testgegevens; er gaat niets naar de backend.
// Bewaakt dat verversen op de achtergrond niet-opgeslagen invoer in het stukwerkformulier laat staan.
const state = vi.hoisted(() => ({ regels: [] as unknown[], opgehaaldOp: 1, opgeslagen: [] as unknown[] }));

vi.mock("@/hooks/useStukwerk", () => {
  const leeg = () => ({ data: [], isLoading: false, isError: false, refetch: vi.fn() });
  const mut = () => ({ isPending: false, mutate: vi.fn() });
  return { useMijnStukwerk: leeg, useMijnMeldingen: leeg, useStukwerkDoorgeven: () => ({ doorgeven: mut(), alsnogGemeld: mut() }) };
});
vi.mock("@/hooks/useBestek", () => {
  const q = (data: unknown, dataUpdatedAt = 0) => ({ data, isLoading: false, isError: false, refetch: vi.fn(), dataUpdatedAt });
  return {
    useMijnBestek: () => q(state.regels, state.opgehaaldOp),
    useBestekcodes: () => q(CODES), useMijnWeekstaten: () => q([]), useMijnPrijsstatus: () => q([]), useMijnBedragen: () => q([]),
    useBestekMonteurActies: () => ({ invullen: { isPending: false, mutate: (a: unknown, o?: { onSuccess?: () => void }) => { state.opgeslagen.push(a); o?.onSuccess?.(); } }, indienen: { isPending: false, mutate: vi.fn() } }),
  };
});
vi.mock("@/hooks/useProfile", () => ({ useProfile: () => ({ profileId: "m1" }) }));
vi.mock("@/hooks/useMonteurData", () => ({ useMijnPlanning: () => ({ data: { regels: [] }, isLoading: false, isError: false }) }));
vi.mock("@/components/monteur/MonteurShell", () => ({
  MonteurShell: ({ children, voet }: { children: React.ReactNode; voet?: React.ReactNode }) => <div>{children}<footer>{voet}</footer></div>,
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/integrations/supabase/client", () => {
  const nee = () => { throw new Error("geen backend in deze test"); };
  return { supabase: { from: nee, rpc: nee, storage: { from: nee } } };
});

const CODES: Bestekcode[] = [{ opdrachtgever_id: "og", code: "B410030", omschrijving: "LS-eindmof monteren", eenheid: "stuk", uitleg: null, volgorde: 1, actief: true }];

import StukwerkDoorgeven from "@/pages/monteur/StukwerkDoorgeven";
import { heeftOpenInvoer } from "@/lib/veiligMoment";

const ID = "00000000-0000-4000-8000-000000000001";
const VANDAAG = format(new Date(), "yyyy-MM-dd");
const regel = (o: Partial<BestekRegel> = {}): BestekRegel => ({
  id: "r1", planning_id: ID, medewerker_id: "m1", project_id: "p1", opdrachtgever_id: "og", datum: VANDAAG, code: "B410030", locatie: "Voorbeeldstraat 1", specificatie: "", bron: "kantoor",
  gepland: 6, uitgevoerd: null, reden_minder: null, afwijking: null, meerwerk_gemeld: null, meerwerk_gemeld_bij: null, meerwerk_status: "nvt", status: "gepland", goedgekeurd_aantal: null, correctie_toelichting: null, foto_pad: null, ...o,
});
const boom = () => <MemoryRouter initialEntries={[`/stukwerk/${ID}?datum=${VANDAAG}`]}><Routes><Route path="/stukwerk/:planningId" element={<StukwerkDoorgeven />} /></Routes></MemoryRouter>;
const veld = () => screen.getByLabelText(/Uitgevoerd \(stuks\) · gepland 6/) as HTMLInputElement;

beforeEach(() => { state.regels = [regel()]; state.opgehaaldOp = 1; state.opgeslagen = []; });
afterEach(cleanup);

describe("niet-opgeslagen stukwerkinvoer bij verversen", () => {
  it("blijft staan als de gegevens op de achtergrond opnieuw worden opgehaald, en houdt herladen tegen", () => {
    const { rerender, unmount } = render(boom());
    expect(heeftOpenInvoer()).toBe(false);
    fireEvent.change(veld(), { target: { value: "5" } });
    expect(heeftOpenInvoer()).toBe(true);
    // Een verversing levert dezelfde posten met een nieuw tijdstip (en zelfs een ander gepland aantal van kantoor).
    state.opgehaaldOp = 2;
    state.regels = [regel({ correctie_toelichting: "nagekeken" })];
    rerender(boom());
    state.opgehaaldOp = 3;
    rerender(boom());
    expect(veld().value).toBe("5");
    unmount();
    expect(heeftOpenInvoer()).toBe(false);
  });

  it("zonder eigen invoer volgt het formulier wel de nieuwe gegevens", () => {
    const { rerender } = render(boom());
    expect(veld().value).toBe("");
    state.opgehaaldOp = 2;
    state.regels = [regel({ uitgevoerd: 4, status: "ingevuld" })];
    rerender(boom());
    expect(veld().value).toBe("4");
    expect(heeftOpenInvoer()).toBe(false);
  });

  it("na opslaan toont het formulier de opgeslagen gegevens zodra die binnen zijn", () => {
    const { rerender } = render(boom());
    fireEvent.change(veld(), { target: { value: "6" } });
    fireEvent.click(screen.getByRole("button", { name: "Aantallen opslaan" }));
    expect(state.opgeslagen).toHaveLength(1);
    expect(heeftOpenInvoer()).toBe(false);
    state.opgehaaldOp = 2;
    state.regels = [regel({ uitgevoerd: 6, status: "ingevuld" })];
    rerender(boom());
    rerender(boom());
    expect(veld().value).toBe("6");
    expect(screen.getByRole("button", { name: "Wijzigingen opslaan" })).toBeInTheDocument();
  });
});
