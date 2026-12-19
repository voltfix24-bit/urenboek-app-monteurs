import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Bestekcode, BestekRegel, ExportDocument, Weekstaat } from "@/lib/stukwerk/bestek";

// Verzonnen testgegevens en fantasiebedragen; er gaat niets naar de backend en er wordt niemand ingelogd.
const state = vi.hoisted(() => ({
  manager: false,
  vrij: [] as string[], bedragen: [] as unknown[], verseBedragen: [] as unknown[], orders: [] as unknown[], prijslijst: [] as unknown[], prijslijstVragen: 0,
  contracten: [] as unknown[], documenten: [] as unknown[], acties: [] as { naam: string; args: unknown }[],
  kantoor: { regels: [], bedragen: [], weekstaten: [], orders: [], orderRegels: [] } as Record<string, unknown[]>,
}));

vi.mock("@/hooks/useBestek", () => {
  const q = (data: unknown) => ({ data, isLoading: false, isError: false, refetch: vi.fn(), dataUpdatedAt: 0 });
  const mut = (naam: string) => ({ isPending: false, mutate: (args: unknown, o?: { onSuccess?: () => void }) => { state.acties.push({ naam, args }); o?.onSuccess?.(); } });
  return {
    useMijnPrijsstatus: () => q(state.vrij),
    // Zoals de server: zonder vrijgave komt er niets terug, wat er ook in de database staat.
    useMijnBedragen: (_v: string, _t: string, aan: boolean) => q(aan ? state.bedragen : undefined),
    useMijnStukwerkOrders: (aan: boolean) => q(aan ? state.orders : undefined),
    // Zoals de server: de prijslijst wordt alleen gevraagd als ze aan staat, en geeft zonder vrijgave niets terug.
    useMijnPrijslijst: (aan: boolean) => { if (aan) state.prijslijstVragen++; return q(aan ? (state.vrij.length ? state.prijslijst : []) : undefined); },
    laadMijnBedragen: async () => state.verseBedragen,
    laadMijnStukwerkOrders: async () => state.orders,
    useBestekMonteurActies: () => ({ invullen: mut("invullen"), indienen: mut("indienen") }),
    uploadKlusFoto: vi.fn(), fotoLink: vi.fn(),
    useStukwerkContracten: (id: string | null) => q(id ? state.contracten : undefined),
    useStukwerkContractActies: () => ({ koppelen: mut("koppelen"), verwijderen: mut("verwijderen"), prijzenTonen: mut("prijzenTonen"), openen: vi.fn() }),
    useKantoorBestek: () => q(state.kantoor),
    useKantoorNamen: () => q({ projecten: new Map([["p1", { nummer: "1234", naam: "Voorbeeldwijk", opdrachtgever_id: "og" }]]), medewerkers: new Map([["m1", "Test Monteur"]]), opdrachtgevers: new Map([["og", "Opdrachtgever X"]]) }),
    useBestekcodes: () => q(CODES),
    useBestekKantoorActies: () => Object.fromEntries(["regelOpslaan", "regelVerwijderen", "meerwerk", "beoordelen", "weekstaat", "orderMaken", "orderVrijgeven", "orderStatus"].map((n) => [n, mut(n)])),
  };
});
vi.mock("@/lib/stukwerk/bestekExport", () => ({
  exportPdf: async (d: unknown) => { state.documenten.push(d); }, exportExcel: async (d: unknown) => { state.documenten.push(d); },
}));
vi.mock("@/hooks/useProfile", () => ({ useProfile: () => ({ profileId: "m1", profile: { id: "m1", full_name: "Test Monteur" } }) }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ isManager: state.manager, user: { id: "u1" } }) }));
vi.mock("@/components/monteur/MonteurShell", () => ({ MonteurShell: ({ children, voet }: { children: React.ReactNode; voet?: React.ReactNode }) => <div>{children}<footer>{voet}</footer></div> }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/integrations/supabase/client", () => { const nee = () => { throw new Error("geen backend in deze test"); }; return { supabase: { from: nee, rpc: nee, storage: { from: nee } } }; });

const CODES: Bestekcode[] = [
  { opdrachtgever_id: "og", code: "B410030", omschrijving: "LS-eindmof monteren", eenheid: "stuk", uitleg: null, volgorde: 1, actief: true },
  { opdrachtgever_id: "og", code: "B411010", omschrijving: "Huisaansluiting overzetten (HAS) t/m 3×80 A", eenheid: "stuk", uitleg: "Inclusief eindmof en aftakmof.", volgorde: 2, actief: true },
];

import { BestekWeekstaat } from "@/components/monteur/BestekWeekstaat";
import { BestekKlus } from "@/components/monteur/BestekKlus";
import { StukwerkContractBlok } from "@/components/stukwerk/StukwerkContractBlok";
import { KantoorWeekstaten } from "@/components/stukwerk/KantoorWeekstaten";

const WEEK = "2027-01-18";
const regel = (o: Partial<BestekRegel> = {}): BestekRegel => ({
  id: "r1", planning_id: "00000000-0000-4000-8000-000000000001", medewerker_id: "m1", project_id: "p1", opdrachtgever_id: "og", datum: "2027-01-21", code: "B410030", locatie: "Voorbeeldstraat 1", specificatie: "", bron: "kantoor",
  gepland: 6, uitgevoerd: 6, reden_minder: null, afwijking: null, meerwerk_gemeld: null, meerwerk_gemeld_bij: null, meerwerk_status: "nvt", status: "ingevuld", goedgekeurd_aantal: null, correctie_toelichting: null, foto_pad: null, ...o,
});
const order = { id: "o1", nummer: "SW-2027-0001", week_start: WEEK, vrijgegeven_op: "2027-01-25T10:00:00Z", regels: [{ datum: "2027-01-21", project_nummer: "1234", project_naam: "Voorbeeldwijk", locatie: null, code: "B410030", omschrijving: "LS-eindmof monteren", specificatie: "", eenheid: "stuk", aantal: 6, tarief: 7, bedrag: 42 }] };
const weekstaat = (status: Weekstaat["status"]): Weekstaat => ({ id: "w1", medewerker_id: "m1", opdrachtgever_id: "og", week_start: WEEK, status, ingediend_op: "2027-01-24T16:00:00Z", beoordeeld_op: null, toelichting: null });
const toonWeek = (regels: BestekRegel[] = [regel()], ws: Weekstaat | null = null) => render(
  <MemoryRouter><BestekWeekstaat weekStart={WEEK} opdrachtgeverId="og" opdrachtgeverNaam="Opdrachtgever X" regels={regels} codes={CODES} weekstaat={ws} planning={[]} zonderPosten={0} herkomst={{}} /></MemoryRouter>,
);
const laatste = () => state.documenten.at(-1) as ExportDocument;

beforeEach(() => {
  Object.assign(state, { manager: false, vrij: [], bedragen: [], verseBedragen: [], orders: [], contracten: [], kantoor: { regels: [], bedragen: [], weekstaten: [], orders: [], orderRegels: [] } });
  state.documenten.length = 0; state.acties.length = 0;
});

describe("rechtenmatrix monteur: prijzen en orders", () => {
  it("standaard uit: aantallen wel, nergens een bedrag, geen order, export zonder bedragen", async () => {
    // Zelfs als er tarieven en een vrijgegeven order bestaan, komt er zonder vrijgave niets van op het scherm.
    state.bedragen = [{ regel_id: "r1", tarief: 7, bedrag: 42 }]; state.orders = [order];
    const { container } = toonWeek();
    expect(screen.getByText(/1 van 1 posten ingevuld/)).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/€|Verdiensten|Inkooporder/);
    expect(screen.getByText("Download je eigen weekstaat, zonder bedragen")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /PDF/ }));
    await waitFor(() => expect(state.documenten).toHaveLength(1));
    expect(laatste().metBedragen).toBe(false);
    expect(JSON.stringify(laatste())).not.toMatch(/Tarief|Regeltotaal|42/);
    fireEvent.click(screen.getByRole("button", { name: /Excel/ }));
    await waitFor(() => expect(state.documenten).toHaveLength(2));
    expect(laatste().kolommen).toHaveLength(7);
  });

  it("na vrijgave: eigen inkoopprijs, verdiensten en de vrijgegeven order; export met bedragen", async () => {
    state.vrij = ["og"]; state.bedragen = [{ regel_id: "r1", tarief: 7, bedrag: 42 }]; state.verseBedragen = state.bedragen; state.orders = [order];
    const { container } = toonWeek();
    expect(container.textContent).toMatch(/Verdiensten deze week/);
    expect(container.textContent).toMatch(/€\s?42,00/);
    expect(screen.getByText("Inkooporder SW-2027-0001")).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/verkoop|marge/i);
    fireEvent.click(screen.getByRole("button", { name: /^PDF/ }));
    await waitFor(() => expect(state.documenten).toHaveLength(1));
    expect(laatste().metBedragen).toBe(true);
    expect(laatste().totaal?.[8]).toBe(42);
  });

  it("vrijgave voor een andere opdrachtgever geeft hier niets vrij", () => {
    state.vrij = ["andere-opdrachtgever"]; state.bedragen = [{ regel_id: "r1", tarief: 7, bedrag: 42 }]; state.orders = [order];
    expect(toonWeek().container.textContent).not.toMatch(/€|Inkooporder/);
  });

  it("intrekken terwijl het scherm openstaat: de download vraagt opnieuw en bevat geen bedragen meer", async () => {
    state.vrij = ["og"]; state.bedragen = [{ regel_id: "r1", tarief: 7, bedrag: 42 }]; state.orders = [order];
    toonWeek();
    // Kantoor zet het vinkje uit of vervangt het contract: de server geeft vanaf nu niets meer terug.
    state.verseBedragen = []; state.orders = [];
    fireEvent.click(screen.getByRole("button", { name: "Inkooporder SW-2027-0001 downloaden" }));
    await waitFor(() => expect(screen.queryByText("Inkooporder SW-2027-0001")).toBeNull());
    expect(state.documenten).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: /^PDF/ }));
    await waitFor(() => expect(state.documenten).toHaveLength(1));
    expect(laatste().metBedragen).toBe(false);
  });

  it("alleen de posten van deze opdrachtgever tellen; een post zonder tarief wordt genoemd en geeft geen prijskolommen als er geen enkel tarief is", async () => {
    state.vrij = ["og"];
    state.bedragen = [{ regel_id: "r1", tarief: null, bedrag: null }, { regel_id: "andere-klant", tarief: 9, bedrag: 99 }]; state.verseBedragen = state.bedragen;
    const { container } = toonWeek();
    expect(container.textContent).not.toMatch(/99/);
    expect(screen.getByRole("note").textContent).toMatch(/1 post heeft nog geen tarief/);
    fireEvent.click(screen.getByRole("button", { name: /^PDF/ }));
    await waitFor(() => expect(state.documenten).toHaveLength(1));
    expect(laatste().metBedragen).toBe(false);
  });

  it("weekstaat: indienen kan pas als alles is ingevuld, vraagt bevestiging en kan daarna niet nog eens", () => {
    const { unmount } = toonWeek([regel(), regel({ id: "r2", uitgevoerd: null, status: "gepland" })]);
    expect(screen.getByRole("button", { name: "Weekstaat indienen" })).toBeDisabled();
    unmount();
    const tweede = toonWeek();
    fireEvent.click(screen.getByRole("button", { name: "Weekstaat indienen" }));
    fireEvent.click(screen.getByRole("button", { name: "Indienen" }));
    expect(state.acties).toEqual([{ naam: "indienen", args: { opdrachtgeverId: "og", weekStart: WEEK } }]);
    tweede.unmount();
    toonWeek([regel()], weekstaat("ingediend"));
    expect(screen.queryByRole("button", { name: "Weekstaat indienen" })).toBeNull();
    expect(screen.getByText("Ingediend")).toBeInTheDocument();
  });
});

describe("invullen per klus", () => {
  const klus = (regels: BestekRegel[], o: { ws?: Weekstaat | null; vrij?: boolean; datum?: string } = {}) => render(
    <MemoryRouter><BestekKlus planningId="00000000-0000-4000-8000-000000000001" datum={o.datum ?? "2026-12-01"} regels={regels} codes={CODES} weekstaat={o.ws ?? null} sub="" terug="/planning" opdrachtgever="Opdrachtgever X" prijzenVrij={!!o.vrij} /></MemoryRouter>,
  );
  it("5 in plaats van 6 plus een extra post: reden en melding samen, zonder bedragen in beeld", () => {
    state.bedragen = [{ regel_id: "r1", tarief: 7, bedrag: null }];
    const { container } = klus([regel({ uitgevoerd: null, status: "gepland" })]);
    const opslaan = screen.getByRole("button", { name: "Aantallen opslaan" });
    expect(opslaan).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/Uitgevoerd \(stuks\) · gepland 6/), { target: { value: "5" } });
    fireEvent.change(screen.getByLabelText("Meer gedaan dan gepland? Voeg een extra post toe."), { target: { value: "B411010" } });
    fireEvent.click(screen.getByRole("button", { name: "Toevoegen" }));
    fireEvent.change(screen.getByLabelText("Uitgevoerd (stuks)"), { target: { value: "1" } });
    expect(opslaan).toBeDisabled();
    expect(screen.getByRole("note").textContent).toMatch(/losse mof/);
    fireEvent.change(screen.getByLabelText("Waarom minder dan gepland?"), { target: { value: "kabel niet vrij" } });
    expect(opslaan).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Ja, gemeld" }));
    fireEvent.change(screen.getByLabelText("Bij wie heb je het gemeld?"), { target: { value: "Jan" } });
    expect(opslaan).toBeEnabled();
    fireEvent.click(opslaan);
    expect(state.acties[0]).toEqual({ naam: "invullen", args: { planningId: "00000000-0000-4000-8000-000000000001", gemeld: true, bijWie: "Jan", regels: [
      { id: "r1", uitgevoerd: "5", reden_minder: "kabel niet vrij", afwijking: "", foto_pad: "" },
      { code: "B411010", specificatie: "", uitgevoerd: "1", reden_minder: "", afwijking: "", foto_pad: "" },
    ] } });
    expect(container.textContent).not.toMatch(/€/);
  });
  it("met vrijgave staat alleen de eigen stukprijs bij de post", () => {
    state.bedragen = [{ regel_id: "r1", tarief: 7, bedrag: null }];
    expect(klus([regel({ uitgevoerd: null, status: "gepland" })], { vrij: true }).container.textContent).toMatch(/€\s?7,00 per stuk/);
  });
  it("na indienen van de weekstaat, na een besluit van kantoor en in de toekomst kan er niets worden opgeslagen", () => {
    const a = klus([regel()], { ws: weekstaat("ingediend") });
    expect(screen.queryByRole("button", { name: /opslaan/ })).toBeNull();
    expect(screen.getByText(/Je weekstaat is ingediend/)).toBeInTheDocument();
    a.unmount();
    const b = klus([regel({ status: "goedgekeurd", goedgekeurd_aantal: 6 })]);
    expect(screen.queryByRole("button", { name: /opslaan/ })).toBeNull();
    b.unmount();
    klus([regel({ uitgevoerd: null, status: "gepland" })], { datum: "2999-01-01" });
    expect(screen.queryByRole("button", { name: /opslaan/ })).toBeNull();
    expect(screen.getByText(/Invullen kan vanaf de werkdag zelf/)).toBeInTheDocument();
  });
});

describe("contract en vinkje op het medewerkersaccount", () => {
  const stand = (contract: unknown) => [{ opdrachtgever_id: "og", opdrachtgever_naam: "Opdrachtgever X", contract }];
  const metBestand = (prijzen_tonen: boolean) => ({ medewerker_id: "m1", opdrachtgever_id: "og", bestand_pad: "m1/og/x.pdf", bestand_naam: "contract.pdf", getekend_op: "2026-12-01", geupload_op: "2026-12-01T10:00:00Z", prijzen_tonen });
  it("een niet-manager ziet het blok niet", () => {
    state.contracten = stand(metBestand(true));
    expect(render(<StukwerkContractBlok medewerkerId="m1" />).container).toBeEmptyDOMElement();
  });
  it("zonder actieve stukwerkkoppeling is er geen blok", () => {
    state.manager = true; state.contracten = [];
    expect(render(<StukwerkContractBlok medewerkerId="m1" />).container).toBeEmptyDOMElement();
  });
  it("zonder bestand: vinkje uit en niet aan te zetten", () => {
    state.manager = true; state.contracten = stand(null);
    render(<StukwerkContractBlok medewerkerId="m1" />);
    const vink = screen.getByRole("checkbox", { name: /Eigen stukprijzen tonen/ });
    expect(vink).not.toBeChecked();
    expect(vink).toBeDisabled();
    expect(screen.getByRole("button", { name: "Getekend contract uploaden" })).toBeInTheDocument();
    expect(screen.getByText(/Werkboek tekent niets digitaal/)).toBeInTheDocument();
  });
  it("met bestand: vinkje staat nog uit en gaat pas aan na een bewuste klik", () => {
    state.manager = true; state.contracten = stand(metBestand(false));
    render(<StukwerkContractBlok medewerkerId="m1" />);
    const vink = screen.getByRole("checkbox", { name: /Eigen stukprijzen tonen/ });
    expect(vink).not.toBeChecked();
    expect(vink).toBeEnabled();
    expect(state.acties).toEqual([]);
    fireEvent.click(vink);
    expect(state.acties).toEqual([{ naam: "prijzenTonen", args: { opdrachtgeverId: "og", aan: true } }]);
  });
  it("intrekken en verwijderen zijn losse, bewuste acties", () => {
    state.manager = true; state.contracten = stand(metBestand(true));
    render(<StukwerkContractBlok medewerkerId="m1" />);
    fireEvent.click(screen.getByRole("checkbox", { name: /Eigen stukprijzen tonen/ }));
    fireEvent.click(screen.getByRole("button", { name: "Verwijderen" }));
    expect(state.acties).toEqual([{ naam: "prijzenTonen", args: { opdrachtgeverId: "og", aan: false } }, { naam: "verwijderen", args: { opdrachtgeverId: "og" } }]);
  });
});

describe("kantoor: weekstaat, order, productiestaat en marge", () => {
  const goed = regel({ status: "goedgekeurd", goedgekeurd_aantal: 6 });
  const orderRij = { order_id: "x", datum: "2027-01-21", project_nummer: "1234", project_naam: "Voorbeeldwijk", locatie: null, code: "B410030", omschrijving: "LS-eindmof monteren", specificatie: "", eenheid: "stuk", aantal: 6 };
  const basisOrder = { weekstaat_id: "w1", medewerker_id: "m1", opdrachtgever_id: "og", week_start: WEEK, vrijgegeven_op: null, verzonden_op: null, besluit_op: null, afwijs_reden: null, inkoopordernummer_opdrachtgever: null, factuur_referentie: null, gefactureerd_op: null, aangemaakt_op: "2027-01-25T09:00:00Z" };
  const toon = () => render(<KantoorWeekstaten weekStart={WEEK} weekEind="2027-01-24" />);

  it("goedkeuren kan pas als alle posten zijn beoordeeld; order en productiestaat pas na goedkeuring", () => {
    state.kantoor = { regels: [regel()], bedragen: [], weekstaten: [weekstaat("ingediend")], orders: [], orderRegels: [] };
    const a = toon();
    expect(screen.getByRole("button", { name: "Weekstaat goedkeuren" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: /Inkooporder voor de monteur maken/ })).toBeNull();
    a.unmount();
    state.kantoor = { regels: [goed], bedragen: [{ regel_id: "r1", inkoop_tarief: 7, verkoop_tarief: 10 }], weekstaten: [weekstaat("goedgekeurd")], orders: [], orderRegels: [] };
    toon();
    fireEvent.click(screen.getByRole("button", { name: "Inkooporder voor de monteur maken" }));
    fireEvent.click(screen.getByRole("button", { name: "Productiestaat voor Opdrachtgever X maken" }));
    expect(state.acties).toEqual([{ naam: "orderMaken", args: { weekstaatId: "w1", soort: "inkoop" } }, { naam: "orderMaken", args: { weekstaatId: "w1", soort: "productiestaat" } }]);
    const marge = within(screen.getByRole("table", { name: "Per monteur" }));
    expect(marge.getByRole("row", { name: /Test Monteur/ }).textContent).toMatch(/€\s?60,00.*€\s?42,00.*€\s?18,00.*30%/);
  });

  it("een bestaand document kan niet nog eens worden gemaakt; de productiestaat bevat alleen verkoop en volgt de vaste volgorde", async () => {
    state.kantoor = {
      regels: [goed], bedragen: [{ regel_id: "r1", inkoop_tarief: 7, verkoop_tarief: 10 }], weekstaten: [weekstaat("goedgekeurd")],
      orders: [{ ...basisOrder, id: "o1", soort: "inkoop", nummer: "SW-2027-0001", status: "concept" }, { ...basisOrder, id: "o2", soort: "productiestaat", nummer: "PS-2027-0001", status: "verzonden", verzonden_op: "2027-01-25T10:00:00Z" }],
      orderRegels: [{ ...orderRij, order_id: "o1", tarief: 7, bedrag: 42 }, { ...orderRij, order_id: "o2", tarief: 10, bedrag: 60 }],
    };
    toon();
    expect(screen.queryByRole("button", { name: /maken$/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Terugzetten naar de monteur" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Facturatie registreren" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Inkooporder ontvangen" })).toBeNull();
    // Akkoord vraagt geen ordernummer: dat stuurt de opdrachtgever later.
    fireEvent.click(screen.getByRole("button", { name: "Akkoord registreren" }));
    expect(screen.queryByLabelText("Ontvangen inkoopordernummer")).toBeNull();
    expect(state.acties.at(-1)).toEqual({ naam: "orderStatus", args: { orderId: "o2", status: "akkoord", referentie: "", toelichting: "" } });
    const staat = screen.getByText(/Productiestaat/, { selector: "p" }).closest("div")!.parentElement!;
    fireEvent.click(within(staat).getByRole("button", { name: "PDF" }));
    await waitFor(() => expect(state.documenten).toHaveLength(1));
    expect(laatste().titel).toBe("Productiestaat PS-2027-0001");
    expect(laatste().totaal?.[8]).toBe(60);
    expect(JSON.stringify(laatste())).not.toMatch(/42|inkoop|marge|Toelichting/i);
    fireEvent.click(screen.getByRole("button", { name: "Vrijgeven aan de monteur" }));
    expect(state.acties.at(-1)).toEqual({ naam: "orderVrijgeven", args: { orderId: "o1", aan: true } });
  });
});

describe("kantoor: akkoord en inkooporder ontvangen zijn twee stappen", () => {
  const goed = regel({ status: "goedgekeurd", goedgekeurd_aantal: 6 });
  const orderRij = { order_id: "o2", datum: "2027-01-21", project_nummer: "1234", project_naam: "Voorbeeldwijk", locatie: null, code: "B410030", omschrijving: "LS-eindmof monteren", specificatie: "", eenheid: "stuk", aantal: 6, tarief: 10, bedrag: 60 };
  const order = (status: string, extra: Record<string, unknown> = {}) => ({ id: "o2", soort: "productiestaat", nummer: "PS-2027-0001", weekstaat_id: "w1", medewerker_id: "m1", opdrachtgever_id: "og", week_start: WEEK, vrijgegeven_op: null, verzonden_op: "2027-01-25T10:00:00Z", besluit_op: null, afwijs_reden: null, inkoopordernummer_opdrachtgever: null, factuur_referentie: null, gefactureerd_op: null, aangemaakt_op: "2027-01-25T09:00:00Z", status, ...extra });
  const toon = (o: unknown) => { state.kantoor = { regels: [goed], bedragen: [{ regel_id: "r1", inkoop_tarief: 7, verkoop_tarief: 10 }], weekstaten: [weekstaat("goedgekeurd")], orders: [o], orderRegels: [orderRij] }; return render(<KantoorWeekstaten weekStart={WEEK} weekEind="2027-01-24" />); };

  it("na akkoord kan alleen het ontvangen ordernummer worden vastgelegd, nog geen facturatie", () => {
    toon(order("akkoord"));
    expect(screen.getByText("Akkoord opdrachtgever")).toBeInTheDocument();
    expect(screen.getByText(/wacht op het inkoopordernummer van de opdrachtgever/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Facturatie registreren" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Inkooporder ontvangen" }));
    const vastleggen = screen.getByRole("button", { name: "Vastleggen" });
    expect(vastleggen).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Ontvangen inkoopordernummer"), { target: { value: "PO-TEST-1" } });
    fireEvent.click(vastleggen);
    expect(state.acties.at(-1)).toEqual({ naam: "orderStatus", args: { orderId: "o2", status: "inkooporder_ontvangen", referentie: "PO-TEST-1", toelichting: "" } });
  });
  it("pas met een ordernummer kan de facturatie worden geregistreerd", () => {
    toon(order("inkooporder_ontvangen", { inkoopordernummer_opdrachtgever: "PO-TEST-1" }));
    expect(screen.getByText("Inkooporder ontvangen")).toBeInTheDocument();
    expect(screen.getByText(/inkoopordernummer PO-TEST-1/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Facturatie registreren" }));
    fireEvent.change(screen.getByLabelText("Factuurreferentie"), { target: { value: "F-TEST-9" } });
    fireEvent.click(screen.getByRole("button", { name: "Vastleggen" }));
    expect(state.acties.at(-1)).toEqual({ naam: "orderStatus", args: { orderId: "o2", status: "gefactureerd", referentie: "F-TEST-9", toelichting: "" } });
  });
});

describe("monteur: eigen prijslijst", () => {
  const lijst = [
    { opdrachtgever_id: "og", code: "B410030", omschrijving: "LS-eindmof monteren", eenheid: "stuk", volgorde: 5, tarief: 7, geldig_vanaf: "2027-01-01" },
    { opdrachtgever_id: "og", code: "B416010", omschrijving: "Kabel verwijderen en verschroten", eenheid: "meter", volgorde: 17, tarief: null, geldig_vanaf: null },
    { opdrachtgever_id: "ander", code: "B410030", omschrijving: "Andere opdrachtgever", eenheid: "stuk", volgorde: 5, tarief: 99, geldig_vanaf: "2027-01-01" },
  ];
  const toon = () => render(<MemoryRouter><BestekWeekstaat weekStart={WEEK} opdrachtgeverId="og" opdrachtgeverNaam="Opdrachtgever X" regels={[]} codes={CODES} weekstaat={null} planning={[]} zonderPosten={0} herkomst={{}} /></MemoryRouter>);

  it("zonder vrijgave is er geen prijslijst en wordt er niets opgevraagd", () => {
    state.vrij = []; state.prijslijst = lijst; state.prijslijstVragen = 0;
    toon();
    expect(screen.queryByRole("button", { name: /Mijn stukprijzen/ })).toBeNull();
    expect(state.prijslijstVragen).toBe(0);
    expect(document.body.textContent).not.toMatch(/€/);
  });
  it("na vrijgave toont de lijst alle eigen posten, ook zonder ingeplande posten, en noemt een post zonder prijs", () => {
    state.vrij = ["og"]; state.prijslijst = lijst; state.prijslijstVragen = 0;
    toon();
    expect(state.prijslijstVragen).toBe(0);
    fireEvent.click(screen.getByRole("button", { name: /Mijn stukprijzen/ }));
    const rijen = within(screen.getByRole("list", { name: "Mijn stukprijzen" })).getAllByRole("listitem");
    expect(rijen).toHaveLength(2);
    expect(rijen[0].textContent).toMatch(/B410030.*LS-eindmof monteren.*€\s?7,00.*per stuk/);
    expect(rijen[1].textContent).toMatch(/B416010.*nog geen prijs/);
    expect(document.body.textContent).not.toMatch(/99|Andere opdrachtgever/);
  });
  it("na intrekken verdwijnt de lijst, ook als ze open stond", () => {
    state.vrij = ["og"]; state.prijslijst = lijst;
    const a = toon();
    fireEvent.click(screen.getByRole("button", { name: /Mijn stukprijzen/ }));
    expect(screen.getByRole("list", { name: "Mijn stukprijzen" })).toBeInTheDocument();
    state.vrij = [];
    a.rerender(<MemoryRouter><BestekWeekstaat weekStart={WEEK} opdrachtgeverId="og" opdrachtgeverNaam="Opdrachtgever X" regels={[]} codes={CODES} weekstaat={null} planning={[]} zonderPosten={0} herkomst={{}} /></MemoryRouter>);
    expect(screen.queryByRole("button", { name: /Mijn stukprijzen/ })).toBeNull();
    expect(document.body.textContent).not.toMatch(/€/);
  });
});

describe("geen lek tussen accounts", () => {
  const hook = readFileSync(join(process.cwd(), "src/hooks/useBestek.ts"), "utf8");
  it("eigen gegevens worden op het eigen profiel gevraagd en de cache is per account", () => {
    expect(hook).toMatch(/queryKey: \["mijn-bestek", user\?\.id \?\? null, profileId \?\? null, van, tot\]/);
    expect(hook).toMatch(/from\("stukwerk_bestek_regels"\)\.select\(BESTEK_KOLOMMEN\)\.eq\("medewerker_id", profileId\)/);
    for (const sleutel of ["mijn-prijsstatus", "mijn-bestek-bedragen", "mijn-stukwerk-orders", "mijn-weekstaten"]) expect(hook).toMatch(new RegExp(`\\["${sleutel}", user\\?\\.id \\?\\? null`));
  });
  it("de monteur vraagt nooit een financiële tabel op; dat doen alleen de kantoorfuncties", () => {
    const monteur = hook.slice(hook.indexOf("// ── Monteur"), hook.indexOf("// ── Kantoor"));
    expect(monteur).not.toMatch(/stukwerk_bestek_tarieven|stukwerk_bestek_bedragen|stukwerk_orders|stukwerk_order_regels|stukwerk_contracten/);
    for (const bestand of ["src/components/monteur/BestekKlus.tsx", "src/components/monteur/BestekWeekstaat.tsx", "src/pages/monteur/MijnWeekproductie.tsx", "src/pages/monteur/StukwerkDoorgeven.tsx"]) {
      expect(readFileSync(join(process.cwd(), bestand), "utf8")).not.toMatch(/useKantoorBestek|useBestekTarieven|useStukwerkContracten|verkoop/);
    }
  });
});
