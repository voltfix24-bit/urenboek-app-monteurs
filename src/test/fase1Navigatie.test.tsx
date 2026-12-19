import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, renderHook, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

// Verzonnen accounts en gegevens; er gaat niets naar de backend.
const state = vi.hoisted(() => ({
  userId: "u1" as string | null,
  profileId: "p1" as string | null,
  onderaannemer: false,
  /** medewerker → actieve opdrachtgevers */
  instellingen: { p1: ["og-b", "og-a"], p2: [] } as Record<string, string[]>,
  vragen: [] as string[],
  schrijfacties: 0,
  badges: { ongelezen: 0, afgekeurdeUren: 0, nieuweOrders: 0 },
}));

vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: state.userId ? { id: state.userId } : null, isManager: false, isUitvoerder: false }) }));
vi.mock("@/hooks/useProfile", () => ({ useProfile: () => ({ profileId: state.profileId, profile: null, loading: false, refetch: vi.fn() }) }));
vi.mock("@/hooks/useNavBadges", () => ({ useNavBadges: () => ({ badges: state.badges }) }));
vi.mock("@/hooks/useActiveMedewerker", () => ({ useActiveMedewerker: () => ({ isOnderaannemer: state.onderaannemer, team: [], activeProfileId: state.profileId, activeLid: null, loading: false }) }));
vi.mock("@/integrations/supabase/client", () => {
  const from = (tabel: string) => {
    let medewerker = "";
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const k: any = {
      select: () => k, limit: () => { throw new Error("de instelling mag niet op één rij worden afgekapt"); },
      eq: (kolom: string, waarde: string) => { if (kolom === "medewerker_id") medewerker = waarde; return k; },
      upsert: () => { state.schrijfacties++; return k; }, insert: () => { state.schrijfacties++; return k; }, update: () => { state.schrijfacties++; return k; },
      then: (ok: (v: unknown) => unknown) => {
        state.vragen.push(`${tabel}:${medewerker}`);
        return Promise.resolve({ data: tabel === "stukwerk_medewerkers" ? (state.instellingen[medewerker] ?? []).map((id) => ({ opdrachtgever_id: id })) : [], error: null }).then(ok);
      },
    };
    return k;
  };
  return { supabase: { from, rpc: () => Promise.resolve({ data: [], error: null }) } };
});

import { mijnStukwerkSleutel, useMijnStukwerkInstelling, useMijnStukwerkOpdrachtgevers } from "@/hooks/useWeekproductie";
import { MonteurNav, monteurTabs, tabActief, tabDoel } from "@/components/monteur/MonteurShell";
import { klusPad, klusTerugPad, leesPlanningContext, leesWeek, planningPad, productiePad, weekVoorPlanning } from "@/lib/monteurNavigatie";
import { geldigeDatum, vandaagNL } from "@/lib/datumNL";
import { weekNummerVan } from "@/lib/stukwerk/weekproductie";

const nieuweClient = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });
const omhulsel = (client: QueryClient) => ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;

beforeEach(() => {
  state.userId = "u1"; state.profileId = "p1"; state.onderaannemer = false;
  state.instellingen = { p1: ["og-b", "og-a"], p2: [] };
  state.vragen.length = 0; state.schrijfacties = 0;
  state.badges = { ongelezen: 0, afgekeurdeUren: 0, nieuweOrders: 0 };
});

describe("één bron voor de eigen stukwerkinstelling", () => {
  it("eerst Planning (ja/nee), daarna Profiel (lijst): dezelfde cache, elk zijn eigen vorm", async () => {
    const client = nieuweClient();
    const planning = renderHook(() => useMijnStukwerkInstelling(), { wrapper: omhulsel(client) });
    await waitFor(() => expect(planning.result.current.data).toBe(true));
    planning.unmount();
    const profiel = renderHook(() => useMijnStukwerkOpdrachtgevers(), { wrapper: omhulsel(client) });
    expect(profiel.result.current.data).toEqual(["og-a", "og-b"]);
    expect(Array.isArray(client.getQueryData(mijnStukwerkSleutel("u1", "p1")))).toBe(true);
  });

  it("eerst Profiel (lijst), daarna Planning (ja/nee): de weekknop valt niet weg", async () => {
    const client = nieuweClient();
    const profiel = renderHook(() => useMijnStukwerkOpdrachtgevers(), { wrapper: omhulsel(client) });
    await waitFor(() => expect(profiel.result.current.data).toEqual(["og-a", "og-b"]));
    profiel.unmount();
    const planning = renderHook(() => useMijnStukwerkInstelling(), { wrapper: omhulsel(client) });
    expect(planning.result.current.data).toBe(true);
    // Eén vraag aan de backend voor beide schermen, voor alle opdrachtgevers.
    expect(state.vragen).toEqual(["stukwerk_medewerkers:p1"]);
  });

  it("na een accountwissel komt er nooit gegevens van het vorige account terug", async () => {
    const client = nieuweClient();
    const h = renderHook(() => ({ ja: useMijnStukwerkInstelling(), lijst: useMijnStukwerkOpdrachtgevers() }), { wrapper: omhulsel(client) });
    await waitFor(() => expect(h.result.current.ja.data).toBe(true));
    state.userId = "u2"; state.profileId = "p2";
    h.rerender();
    expect(h.result.current.ja.data).toBeUndefined();
    expect(h.result.current.lijst.data).toBeUndefined();
    await waitFor(() => expect(h.result.current.ja.data).toBe(false));
    expect(h.result.current.lijst.data).toEqual([]);
    state.userId = null; state.profileId = null;
    h.rerender();
    expect(h.result.current.ja.data).toBeUndefined();
    expect(h.result.current.ja.fetchStatus).toBe("idle");
  });

  it("houdt laden en fout zichtbaar", async () => {
    const h = renderHook(() => useMijnStukwerkInstelling(), { wrapper: omhulsel(nieuweClient()) });
    expect(h.result.current.isLoading).toBe(true);
    await waitFor(() => expect(h.result.current.isSuccess).toBe(true));
    expect(h.result.current.isError).toBe(false);
  });
});

describe("menubalk", () => {
  const labels = (oa: boolean, stuk: boolean) => monteurTabs(oa, { afgekeurdeUren: 1, nieuweOrders: 2, ongelezen: 3 }, stuk).map((t) => t.label);

  it("alleen de eigen stukwerkmonteur krijgt Productie; de rest houdt zijn menu", () => {
    expect(labels(false, true)).toEqual(["Vandaag", "Planning", "Productie", "Berichten", "Profiel"]);
    expect(labels(false, false)).toEqual(["Vandaag", "Planning", "Uren", "Profiel"]);
    expect(labels(true, false)).toEqual(["Planning", "Orders", "Berichten", "Profiel"]);
    expect(labels(true, true)).toEqual(["Planning", "Orders", "Berichten", "Profiel"]);
  });

  it("afgekeurde uren en nieuwe orders blijven zichtbaar op Productie, en Uren valt eronder", () => {
    const productie = monteurTabs(false, { afgekeurdeUren: 1, nieuweOrders: 2 }, true).find((t) => t.label === "Productie")!;
    expect(productie.badge).toBe(3);
    expect(tabActief(productie, "/uren")).toBe(true);
    expect(tabActief(productie, "/mijn-weekproductie")).toBe(true);
    expect(tabActief(productie, "/planning")).toBe(false);
  });

  it("toont vijf tabbladen met één duidelijk actief tabblad", async () => {
    render(<QueryClientProvider client={nieuweClient()}><MemoryRouter initialEntries={["/mijn-weekproductie"]}><MonteurNav /></MemoryRouter></QueryClientProvider>);
    await screen.findByRole("link", { name: "Productie" });
    const links = screen.getAllByRole("link");
    expect(links.map((l) => l.textContent)).toEqual(["Vandaag", "Planning", "Productie", "Berichten", "Profiel"]);
    expect(links.filter((l) => l.getAttribute("aria-current") === "page").map((l) => l.textContent)).toEqual(["Productie"]);
    expect(state.schrijfacties).toBe(0);
  });

  it("een urenmonteur ziet Uren en geen Productie", async () => {
    state.profileId = "p2";
    render(<QueryClientProvider client={nieuweClient()}><MemoryRouter initialEntries={["/uren"]}><MonteurNav /></MemoryRouter></QueryClientProvider>);
    await waitFor(() => expect(state.vragen).toContain("stukwerk_medewerkers:p2"));
    expect(screen.getAllByRole("link").map((l) => l.textContent)).toEqual(["Vandaag", "Planning", "Uren", "Profiel"]);
  });
});

describe("week, dag en maand tussen Planning en Productie", () => {
  const VANDAAG = "2026-12-19"; // zaterdag in week 51

  it("opent de ISO-week van de gekozen dag, niet de huidige week", () => {
    const week = weekVoorPlanning({ dag: "2027-01-21", maand: "2027-01-01" }, VANDAAG);
    expect(week).toBe("2027-01-18");
    expect(weekNummerVan(week)).toBe(3);
    expect(weekNummerVan(weekVoorPlanning({ dag: null, maand: null }, VANDAAG))).toBe(51);
  });

  it("na een maandwissel zonder dag: de week van de 1e van die maand; in de huidige maand de huidige week", () => {
    expect(weekVoorPlanning({ dag: null, maand: "2027-05-01" }, VANDAAG)).toBe("2027-04-26");
    expect(weekVoorPlanning({ dag: null, maand: "2026-12-01" }, VANDAAG)).toBe("2026-12-14");
    // Een dag uit de volgende maand die in het raster van mei staat houdt zijn eigen week.
    expect(weekVoorPlanning({ dag: "2027-06-02", maand: "2027-05-01" }, VANDAAG)).toBe("2027-05-31");
  });

  it("heen en terug bewaren dag, maand en week in de URL", () => {
    const heen = productiePad({ week: "2027-05-31", dag: "2027-06-02", maand: "2027-05-01" });
    expect(heen).toBe("/mijn-weekproductie?week=2027-05-31&maand=2027-05-01&dag=2027-06-02");
    const params = new URLSearchParams(heen.split("?")[1]);
    expect(leesWeek(params, VANDAAG)).toBe("2027-05-31");
    expect(planningPad(leesPlanningContext(params))).toBe("/planning?maand=2027-05-01&dag=2027-06-02");
  });

  it("de menubalk neemt dezelfde context mee", () => {
    const [, planning, productie] = monteurTabs(false, {}, true);
    expect(tabDoel(productie, "/planning", "?maand=2027-01-01&dag=2027-01-21", VANDAAG)).toBe("/mijn-weekproductie?week=2027-01-18&maand=2027-01-01&dag=2027-01-21");
    expect(tabDoel(productie, "/planning", "", VANDAAG)).toBe("/mijn-weekproductie");
    expect(tabDoel(productie, "/vandaag", "?dag=2027-01-21", VANDAAG)).toBe("/mijn-weekproductie");
    expect(tabDoel(planning, "/mijn-weekproductie", "?week=2027-01-18&maand=2027-01-01&dag=2027-01-21", VANDAAG)).toBe("/planning?maand=2027-01-01&dag=2027-01-21");
    // Na bladeren naar een andere week is de dag losgelaten: terug naar de maand van die week.
    expect(tabDoel(planning, "/mijn-weekproductie", "?week=2027-02-08", VANDAAG)).toBe("/planning?maand=2027-02-08");
    expect(tabDoel(planning, "/mijn-weekproductie", "", VANDAAG)).toBe("/planning");
  });

  it("de klus onthoudt waar je vandaan kwam en komt daar weer uit", () => {
    const uitProductie = klusPad("abc", "2027-01-21", { van: "productie", week: "2027-01-18", dag: "2027-01-21", maand: "2027-01-01" });
    expect(klusTerugPad(new URLSearchParams(uitProductie.split("?")[1]))).toBe("/mijn-weekproductie?week=2027-01-18&maand=2027-01-01&dag=2027-01-21");
    const uitPlanning = klusPad("abc", "2027-06-02", { maand: "2027-05-01" });
    expect(uitPlanning).toBe("/stukwerk/abc?datum=2027-06-02&maand=2027-05-01");
    expect(klusTerugPad(new URLSearchParams(uitPlanning.split("?")[1]))).toBe("/planning?maand=2027-05-01&dag=2027-06-02");
  });

  it("vanuit een eerdere blokdag kom je terug op de dag waar je was, niet op een lege dag in een andere maand", () => {
    const pad = klusPad("abc", "2027-02-03", { maand: "2027-01-01", dag: "2027-01-28" });
    expect(klusTerugPad(new URLSearchParams(pad.split("?")[1]))).toBe("/planning?maand=2027-01-01&dag=2027-01-28");
  });

  it("ongeldige of vreemde zoekparameters leiden nooit ergens anders heen", () => {
    expect(geldigeDatum("2027-02-31")).toBeNull();
    expect(geldigeDatum("2027-1-5")).toBeNull();
    expect(geldigeDatum("https://voorbeeld.test")).toBeNull();
    expect(leesPlanningContext(new URLSearchParams("dag=//kwaad.test&maand=2027-13-01"))).toEqual({ dag: null, maand: null });
    expect(leesWeek(new URLSearchParams("week=javascript:alert(1)"), VANDAAG)).toBe("2026-12-14");
    const terug = klusTerugPad(new URLSearchParams("datum=2027-01-21&van=https://kwaad.test&week=//kwaad.test&terug=https://kwaad.test"));
    expect(terug).toBe("/planning?dag=2027-01-21");
    expect(klusTerugPad(new URLSearchParams("datum=2027-01-21&van=productie&week=//kwaad.test&dag=x"))).toBe("/mijn-weekproductie?week=2027-01-18");
    expect(klusPad("../../login", "2027-01-21")).toBe("/stukwerk/..%2F..%2Flogin?datum=2027-01-21");
  });
});

describe("vandaag is de Nederlandse kalenderdag", () => {
  it("om 00:30 in de winter en in de zomertijd", () => {
    expect(vandaagNL(new Date("2027-01-14T23:30:00Z"))).toBe("2027-01-15"); // 00:30 wintertijd
    expect(vandaagNL(new Date("2027-07-14T22:30:00Z"))).toBe("2027-07-15"); // 00:30 zomertijd
    expect(vandaagNL(new Date("2027-07-14T21:30:00Z"))).toBe("2027-07-14"); // 23:30 zomertijd
    expect(vandaagNL(new Date("2027-03-28T00:30:00Z"))).toBe("2027-03-28"); // nacht van de zomertijdwissel
  });
});
