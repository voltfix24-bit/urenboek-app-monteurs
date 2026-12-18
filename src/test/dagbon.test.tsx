import { describe, it, expect, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { getPermissies } from "@/lib/permissions";
import { ROUTE_ACCESS } from "@/lib/routeAccess";
import {
  LEGE_STATE, PROEF_DAGEN, PROEF_KAARTEN, TEST_MEERDAAGS_BLOK, blokDagAantal, dienIn, geplandInPeriode,
  geplandOpDag, groepeerPerPost, isOrderklaar, kaartenVoorDag, keurGoed, parseAantal, regelStatus, telling,
  zetInvoer, zetNotitie, zichtbareAfhankelijkheid, type DagbonKaart,
} from "@/lib/dagbon";

vi.mock("@/components/PageShell", () => ({ PageShell: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
import DagbonProef from "@/pages/DagbonProef";

const [wo, do21, watertoren] = PROEF_KAARTEN;

describe("toegang tot /proef/dagbon", () => {
  const mag = (roles: string[]) => ROUTE_ACCESS["/proef/dagbon"](getPermissies(roles));
  it("alleen managers", () => expect(mag(["manager"])).toBe(true));
  it.each([["monteur"], ["schakelmonteur"], ["uitvoerder"], ["wv"], ["onderaannemer"], []])("geweigerd voor %j", (...roles) => {
    expect(mag(roles.filter(Boolean) as string[])).toBe(false);
  });
});

describe("kaarten uit de bron", () => {
  it("20 jan: één locatie, koud MS, 2 MS-eindsluitingen; aarding telt niet mee", () => {
    const k = kaartenVoorDag("2027-01-20");
    expect(k).toHaveLength(1);
    expect(k[0]).toMatchObject({ locatie: "Zijde 374", spanning: "MS", methode: "koud", teControleren: ["Aarding"] });
    expect(groepeerPerPost(k[0])).toMatchObject([{ post: "MS-eindsluitingen", gepland: 2 }]);
    expect(geplandOpDag("2027-01-20")).toBe(2);
  });
  it("21 jan: twee gescheiden locaties, 6 TEM-codes, 6 LS-eindsluitingen en 1 LS-eindmof", () => {
    const k = kaartenVoorDag("2027-01-21");
    expect(k.map((x) => x.locatie)).toEqual(["Zijde 374", "Watertoren"]);
    expect(k.every((x) => x.spanning === "LS" && x.methode === "koud")).toBe(true);
    const [temGroep, eindsluitingen] = groepeerPerPost(k[0]);
    expect(temGroep.gepland).toBe(6);
    expect(temGroep.regels.map((r) => r.code)).toEqual(["TEM 011", "TEM 007", "TEM 013", "TEM 005", "TEM 002", "TEM 009"]);
    expect(eindsluitingen).toMatchObject({ post: "LS-eindsluitingen", gepland: 6 });
    expect(groepeerPerPost(k[1])).toMatchObject([{ post: "LS-eindmof", gepland: 1, regels: [{ code: "EM 026" }] }]);
    expect(geplandOpDag("2027-01-21")).toBe(13);
  });
  it("regel-id's zijn uniek", () => {
    const ids = PROEF_KAARTEN.flatMap((k) => k.regels.map((r) => r.id));
    expect(new Set(ids).size).toBe(ids.length);
  });
  it("schakelen: alleen een bevestigde afhankelijkheid wordt getoond", () => {
    const basis: DagbonKaart = { ...wo, afhankelijkheid: { partij: "Netbeheerder", omschrijving: "schakelen", bevestigd: false } };
    expect(zichtbareAfhankelijkheid(basis)).toBeNull();
    expect(zichtbareAfhankelijkheid({ ...basis, afhankelijkheid: { ...basis.afhankelijkheid!, bevestigd: true } })?.partij).toBe("Netbeheerder");
    expect(PROEF_KAARTEN.every((k) => zichtbareAfhankelijkheid(k) === null)).toBe(true);
  });
});

describe("testfixture meerdaags blok: geen verdeling, geen dubbeltelling", () => {
  const blok = TEST_MEERDAAGS_BLOK;
  it("heeft geen dagaantal en verandert de dagtotalen niet", () => {
    for (const d of PROEF_DAGEN) expect(blokDagAantal(blok, d)).toBeNull();
    expect(geplandOpDag("2027-01-20")).toBe(2);
    expect(geplandOpDag("2027-01-21")).toBe(13);
  });
  it("telt over de periode precies één keer, ook als het twee keer wordt aangeleverd", () => {
    expect(geplandInPeriode(PROEF_DAGEN, PROEF_KAARTEN, [blok])).toBe(15 + 10);
    expect(geplandInPeriode(PROEF_DAGEN, PROEF_KAARTEN, [blok, blok])).toBe(25);
    expect(geplandInPeriode(["2027-01-20"], PROEF_KAARTEN, [blok])).toBe(2 + 10);
  });
  it("zit niet in de drie echte kaarten", () => {
    expect(JSON.stringify(PROEF_KAARTEN)).not.toContain("fictief");
  });
});

describe("invoer, indienen en goedkeuren", () => {
  it("leeg, nul en ongeldig zijn verschillend", () => {
    expect(parseAantal("")).toBeNull();
    expect(parseAantal(undefined)).toBeNull();
    expect(parseAantal("0")).toBe(0);
    expect(parseAantal(" 6 ")).toBe(6);
    for (const fout of ["-1", "1,5", "1.5", "abc", "1000"]) expect(parseAantal(fout)).toBe("ongeldig");
  });
  it("niets ingevuld of ongeldig: niets wordt ingediend", () => {
    expect(dienIn(LEGE_STATE, wo)).toMatchObject({ state: LEGE_STATE, gewijzigd: 0 });
    expect(dienIn(LEGE_STATE, wo).fout).toBeTruthy();
    const s = zetInvoer(LEGE_STATE, wo.regels[0].id, "twee");
    expect(dienIn(s, wo).state).toBe(s);
    expect(dienIn(s, wo).fout).toContain("MS-eindsluitingen");
  });
  it("expliciete 0 wordt ingediend; lege regels blijven gepland", () => {
    let s = zetInvoer(LEGE_STATE, do21.regels[0].id, "0");
    s = dienIn(s, do21).state;
    expect(s.ingediend).toEqual({ [do21.regels[0].id]: 0 });
    expect(regelStatus(s, do21.regels[0].id)).toBe("ingediend");
    expect(regelStatus(s, do21.regels[1].id)).toBe("gepland");
    expect(telling(s, do21)).toMatchObject({ gepland: 12, ingediend: 0, regelsIngediend: 1, regelsGoedgekeurd: 0 });
  });
  it("indienen is idempotent op regel-id", () => {
    let s = zetNotitie(zetInvoer(LEGE_STATE, wo.regels[0].id, "2"), wo.id, "  kabel te kort ");
    const eerste = dienIn(s, wo);
    expect(eerste.gewijzigd).toBe(1);
    const tweede = dienIn(eerste.state, wo);
    expect(tweede.state).toBe(eerste.state);
    expect(tweede.gewijzigd).toBe(0);
    expect(Object.keys(tweede.state.ingediend)).toHaveLength(1);
    expect(tweede.state.ingediendeNotitie[wo.id]).toBe("kabel te kort");
    s = tweede.state;
    expect(telling(s, wo).ingediend).toBe(2);
  });
  it("goedkeuren staat los van indienen, is idempotent en keurt niets ongezien goed", () => {
    expect(keurGoed(LEGE_STATE, wo)).toMatchObject({ state: LEGE_STATE, gewijzigd: 0 });
    let s = dienIn(zetInvoer(LEGE_STATE, wo.regels[0].id, "1"), wo).state;
    expect(s.goedgekeurd).toEqual({});
    const a = keurGoed(s, wo);
    expect(a.state.goedgekeurd).toEqual({ [wo.regels[0].id]: 1 });
    expect(keurGoed(a.state, wo).state).toBe(a.state);
    expect(telling(a.state, wo)).toMatchObject({ gepland: 2, ingediend: 1, goedgekeurd: 1 });
    // goedkeuren op de ene locatie raakt de andere niet
    s = dienIn(zetInvoer(a.state, watertoren.regels[0].id, "1"), watertoren).state;
    expect(regelStatus(s, watertoren.regels[0].id)).toBe("ingediend");
  });
  it("een gewijzigd aantal na goedkeuring vervangt het oude en moet opnieuw goedgekeurd worden", () => {
    let s = keurGoed(dienIn(zetInvoer(LEGE_STATE, wo.regels[0].id, "2"), wo).state, wo).state;
    s = dienIn(zetInvoer(s, wo.regels[0].id, "1"), wo).state;
    expect(s.ingediend[wo.regels[0].id]).toBe(1);
    expect(regelStatus(s, wo.regels[0].id)).toBe("ingediend");
  });
  it("zonder afgesproken tarief is niets orderklaar", () => {
    expect(isOrderklaar("goedgekeurd")).toBe(false);
    expect(isOrderklaar("ingediend", 10)).toBe(false);
    expect(isOrderklaar("goedgekeurd", 10)).toBe(true);
  });
});

describe("proef schrijft nergens heen", () => {
  it.each(["src/lib/dagbon.ts", "src/pages/DagbonProef.tsx"])("%s gebruikt geen backend, netwerk of opslag", (pad) => {
    const bron = readFileSync(resolve(process.cwd(), pad), "utf8");
    for (const verboden of ["supabase", "fetch(", "localStorage", "sessionStorage", "indexedDB", "useMutation", "useQuery", "XMLHttpRequest", "sendBeacon", "€"]) {
      expect(bron).not.toContain(verboden);
    }
  });
});

describe("scherm", () => {
  const open = (pad = "/proef/dagbon") => render(<MemoryRouter initialEntries={[pad]}><DagbonProef /></MemoryRouter>);
  const kaart = (id: string) => within(screen.getByTestId(`dagbon-kaart-${id}`));

  it("toont de proefmarkering en eerst één locatie, daarna twee", () => {
    open();
    expect(screen.getByText("Proef • alleen testgegevens • niets wordt opgeslagen")).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(["Zijde 374"]);
    expect(screen.getByText(/Te controleren: Aarding/)).toBeInTheDocument();
    expect(screen.getByTestId("dag-samenvatting")).toHaveTextContent("2 stuks gepland op 1 locatie");
    fireEvent.click(screen.getByRole("button", { name: /do 21 jan/i }));
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(["Zijde 374", "Watertoren"]);
    expect(screen.getByTestId("dag-samenvatting")).toHaveTextContent("13 stuks gepland op 2 locaties");
    for (const code of ["TEM 011", "TEM 007", "TEM 013", "TEM 005", "TEM 002", "TEM 009"]) {
      expect(kaart(do21.id).getByLabelText(`Werkelijk aantal ${code}`)).toHaveValue("");
    }
    expect(kaart(watertoren.id).getByText("EM 026")).toBeInTheDocument();
    expect(screen.queryByTestId("dagbon-fixture")).toBeNull();
  });

  it("indienen en goedkeuren blijven gescheiden en twee keer indienen telt niet dubbel", () => {
    open();
    const k = kaart(wo.id);
    fireEvent.click(k.getByRole("button", { name: "Dien in" }));
    expect(k.getByRole("status")).toHaveTextContent("Vul minstens één aantal in");
    fireEvent.change(k.getByLabelText("Werkelijk aantal MS-eindsluitingen"), { target: { value: "0" } });
    fireEvent.click(k.getByRole("button", { name: "Dien in" }));
    expect(k.getByTestId("telling-ingediend")).toHaveTextContent("0");
    expect(k.getByTestId("telling-goedgekeurd")).toHaveTextContent("–");
    fireEvent.click(k.getByRole("button", { name: "Dien in" }));
    expect(k.getByRole("status")).toHaveTextContent("Al ingediend · niets gewijzigd.");
    expect(k.getByTestId("telling-ingediend")).toHaveTextContent("0");
    expect(k.queryByText(/Niet orderklaar/)).toBeNull();
    fireEvent.click(k.getByRole("button", { name: "Keur ingediende aantallen goed" }));
    expect(k.getByTestId("telling-goedgekeurd")).toHaveTextContent("0");
    expect(k.getByText("Niet orderklaar · geen afgesproken tarief")).toBeInTheDocument();
  });

  it("de testfixture staat apart gemarkeerd en verandert het dagtotaal niet", () => {
    open("/proef/dagbon?dag=2027-01-21&fixture=1");
    const f = within(screen.getByTestId("dagbon-fixture"));
    expect(f.getByText("Testfixture · fictief · geen echte opdracht")).toBeInTheDocument();
    expect(f.getByText(/geen verdeling bekend/)).toBeInTheDocument();
    expect(screen.getByTestId("dag-samenvatting")).toHaveTextContent("13 stuks gepland op 2 locaties");
  });
});
