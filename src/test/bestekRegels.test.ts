import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import {
  aantalOk, bestekKlusStatus, bestekSignalen, invoerHints, klusAfgehandeld, leesAantal, maakExport, magGoedkeuren, magMeerwerk, margeOverzicht, naarServerRegels, orderExport,
  standaardAkkoord, volgendeStappen, weekLabel, weekVoortgang, zonderBestek,
  type BestekRegel, type ExportBron, type InvoerPost,
} from "@/lib/stukwerk/bestek";
import { weekStartVan } from "@/lib/stukwerk/weekproductie";
import { tariefOp } from "@/components/stukwerk/KantoorTarieven";

// Verzonnen testgegevens. De bedragen hieronder zijn fantasiegetallen, geen echte prijzen.
const regel = (o: Partial<BestekRegel> = {}): BestekRegel => ({
  id: "r1", planning_id: "pl1", medewerker_id: "m1", project_id: "p1", opdrachtgever_id: "og", datum: "2027-01-21", code: "B410030", locatie: "Voorbeeldstraat 1", specificatie: "", bron: "kantoor",
  gepland: 4, uitgevoerd: null, reden_minder: null, afwijking: null, meerwerk_gemeld: null, meerwerk_gemeld_bij: null, meerwerk_status: "nvt", status: "gepland", goedgekeurd_aantal: null, correctie_toelichting: null, foto_pad: null, ...o,
});
const post = (o: Partial<InvoerPost> = {}): InvoerPost => ({ id: "r1", code: "B410030", eenheid: "stuk", gepland: 4, tekst: "4", reden: "", afwijking: "", specificatie: "", fotoPad: null, ...o });

describe("aantallen: hele stuks en sets, meters met decimalen", () => {
  it("stuks en sets zijn hele getallen; meters mogen twee decimalen", () => {
    expect(aantalOk("stuk", 3)).toBe(true);
    expect(aantalOk("stuk", 2.5)).toBe(false);
    expect(aantalOk("set", 1.5)).toBe(false);
    expect(aantalOk("meter", 12.75)).toBe(true);
    expect(aantalOk("meter", 12.755)).toBe(false);
    expect(aantalOk("stuk", 1000)).toBe(false);
    expect(aantalOk("stuk", -1)).toBe(false);
  });
  it("leest komma en punt; leeg of onzin wordt nooit stilzwijgend nul", () => {
    expect(leesAantal("12,5", "meter")).toBe(12.5);
    expect(leesAantal("0", "stuk")).toBe(0);
    expect(leesAantal("", "stuk")).toBeNull();
    expect(leesAantal("2,5", "stuk")).toBeNull();
    expect(leesAantal("abc", "meter")).toBeNull();
  });
});

describe("invullen door de monteur", () => {
  it("nul mag, maar alleen met een reden", () => {
    expect(invoerHints({ posten: [post({ tekst: "0" })], gemeld: null, bijWie: "" })).toEqual(["Vul bij elke post met minder werk kort de reden in."]);
    expect(invoerHints({ posten: [post({ tekst: "0", reden: "kabel niet vrijgegeven" })], gemeld: null, bijWie: "" })).toEqual([]);
  });
  it("een lege post blokkeert: elke geplande post krijgt een aantal", () => {
    expect(invoerHints({ posten: [post({ tekst: "" })], gemeld: null, bijWie: "" })[0]).toMatch(/ook als het nul is \(B410030\)/);
  });
  it("minder én meer tegelijk vragen reden én melding bij de uitvoerder met naam", () => {
    const posten = [post({ tekst: "3" }), post({ id: null, code: "B411010", gepland: null, tekst: "1" })];
    expect(invoerHints({ posten, gemeld: null, bijWie: "" })).toEqual(["Vul bij elke post met minder werk kort de reden in.", "Geef aan of je het extra werk bij de uitvoerder hebt gemeld."]);
    expect(invoerHints({ posten: [{ ...posten[0], reden: "tijd" }, posten[1]], gemeld: true, bijWie: "" })).toEqual(["Vul in bij wie je het extra werk hebt gemeld."]);
    expect(invoerHints({ posten: [{ ...posten[0], reden: "tijd" }, posten[1]], gemeld: false, bijWie: "" })).toEqual([]);
  });
  it("een extra post met nul of een dubbele code kan niet", () => {
    expect(invoerHints({ posten: [post(), post({ id: null, code: "B411010", gepland: null, tekst: "0" })], gemeld: true, bijWie: "Jan" })).toContain("Een extra post heeft een aantal groter dan nul. Haal de post anders weg.");
    expect(invoerHints({ posten: [post(), post({ id: null, gepland: null, tekst: "1" })], gemeld: true, bijWie: "Jan" })).toContain("Een bestekcode staat dubbel. Tel de aantallen op of vul een specificatie in.");
  });
  it("stuurt bestaande posten met id en extra posten met code naar de server", () => {
    expect(naarServerRegels([post({ tekst: "3", reden: " tijd " }), post({ id: null, code: "B416010", eenheid: "meter", gepland: null, tekst: "12,5", specificatie: " noordzijde " })])).toEqual([
      { id: "r1", uitgevoerd: "3", reden_minder: "tijd", afwijking: "", foto_pad: "" },
      { code: "B416010", specificatie: "noordzijde", uitgevoerd: "12.5", reden_minder: "", afwijking: "", foto_pad: "" },
    ]);
  });
  it("status van een klus en de vergrendeling na een besluit van kantoor", () => {
    expect(bestekKlusStatus([regel()])).toBe("invullen");
    expect(bestekKlusStatus([regel({ uitgevoerd: 4, status: "ingevuld" })])).toBe("ingevuld");
    expect(bestekKlusStatus([regel({ uitgevoerd: 6, status: "ingevuld", meerwerk_status: "open", meerwerk_gemeld: false })])).toBe("melding_open");
    expect(bestekKlusStatus([regel({ uitgevoerd: 4, status: "goedgekeurd" })])).toBe("beoordeeld");
    expect(klusAfgehandeld([regel({ uitgevoerd: 4, status: "ingevuld" })])).toBe(false);
    expect(klusAfgehandeld([regel({ uitgevoerd: 6, status: "ingevuld", meerwerk_status: "afgewezen" })])).toBe(true);
  });
});

describe("signalen bij de catalogus", () => {
  it("losse mof naast een overgezette aansluiting geeft een waarschuwing, geen blokkade", () => {
    expect(bestekSignalen([{ code: "B411010" }, { code: "B410030" }])[0]).toMatch(/losse mof/);
    expect(bestekSignalen([{ code: "B411010" }])).toEqual([]);
  });
  it("gat boren alleen aanvullend op kabel invoeren", () => {
    expect(bestekSignalen([{ code: "B418030" }])[0]).toMatch(/alleen aanvullend/);
    expect(bestekSignalen([{ code: "B418030" }, { code: "B418020" }])).toEqual([]);
  });
});

describe("beoordelen door kantoor", () => {
  it("meerwerk eerst: akkoord kan pas na het meerwerkbesluit, en het besluit pas na de melding", () => {
    const extra = regel({ uitgevoerd: 6, status: "ingevuld", meerwerk_status: "open", meerwerk_gemeld: false });
    expect(magGoedkeuren(extra)).toBe(false);
    expect(magMeerwerk(extra)).toBe(false);
    expect(magMeerwerk({ ...extra, meerwerk_gemeld: true })).toBe(true);
    expect(magGoedkeuren({ ...extra, meerwerk_status: "goedgekeurd" })).toBe(true);
  });
  it("afgewezen meerwerk: alleen het geplande aantal telt", () => {
    expect(standaardAkkoord(regel({ uitgevoerd: 6, meerwerk_status: "afgewezen" }))).toBe(4);
    expect(standaardAkkoord(regel({ uitgevoerd: 6, meerwerk_status: "goedgekeurd" }))).toBe(6);
    expect(standaardAkkoord(regel({ uitgevoerd: 3 }))).toBe(3);
    expect(standaardAkkoord(regel({ gepland: null, uitgevoerd: 2, meerwerk_status: "afgewezen" }))).toBe(0);
  });
});

describe("weekstaat (ISO-week, ma t/m zo)", () => {
  it("21 januari 2027 valt in week 3 van 2027 en begint op maandag 18 januari", () => {
    expect(weekStartVan("2027-01-21")).toBe("2027-01-18");
    expect(weekLabel("2027-01-18")).toBe("Week 3 2027");
    expect(weekLabel(weekStartVan("2027-01-03"))).toBe("Week 53 2026");
  });
  it("indienen kan pas als elke post een aantal heeft, en maar één keer", () => {
    const half = [regel({ uitgevoerd: 4, status: "ingevuld" }), regel({ id: "r2", planning_id: "pl2" })];
    expect(weekVoortgang(half, null)).toMatchObject({ posten: 2, ingevuld: 1, klussen: 2, klussenKlaar: 1, kanIndienen: false, reden: "Vul eerst alle geplande posten van deze week in." });
    const vol = half.map((r) => ({ ...r, uitgevoerd: 4, status: "ingevuld" as const }));
    expect(weekVoortgang(vol, null).kanIndienen).toBe(true);
    expect(weekVoortgang(vol, { status: "teruggezet" }).kanIndienen).toBe(true);
    expect(weekVoortgang(vol, { status: "ingediend" })).toMatchObject({ kanIndienen: false, reden: "Deze weekstaat is ingediend." });
    expect(weekVoortgang(vol, { status: "goedgekeurd" }).kanIndienen).toBe(false);
    expect(weekVoortgang([], null)).toMatchObject({ kanIndienen: false, reden: "Er staan deze week geen bestekposten." });
  });
});

describe("exports", () => {
  const bron: ExportBron[] = [
    { regel: regel({ uitgevoerd: 4, status: "goedgekeurd", goedgekeurd_aantal: 4 }), project: "1234 Voorbeeldwijk", omschrijving: "LS-eindmof monteren", eenheid: "stuk" },
    { regel: regel({ id: "r2", code: "B416010", uitgevoerd: 12.5, status: "ingevuld" }), project: "1234 Voorbeeldwijk", omschrijving: "Kabel verwijderen en verschroten", eenheid: "meter" },
  ];
  it("zonder vrijgave bestaat er geen tarief-, bedrag- of totaalkolom", () => {
    const doc = maakExport({ titel: "Weekstaat", regels: [] }, bron, null);
    expect(doc.kolommen).toEqual(["Datum", "Project / referentie", "Locatie", "Bestekcode", "Omschrijving", "Hoeveelheid", "Eenheid"]);
    expect(doc.metBedragen).toBe(false);
    expect(doc.totaal).toBeNull();
    doc.rijen.forEach((r) => expect(r).toHaveLength(7));
    expect(JSON.stringify(doc)).not.toMatch(/Tarief|Regeltotaal|Totaal/);
    expect(doc.rijen[1].slice(3)).toEqual(["B416010", "Kabel verwijderen en verschroten", 12.5, "meter"]);
  });
  it("met vrijgave staan tarief, regeltotaal en totaal erin; een ontbrekend tarief blijft leeg", () => {
    const doc = maakExport({ titel: "Weekstaat", regels: [] }, bron, [{ regel_id: "r1", tarief: 10, bedrag: 40 }, { regel_id: "r2", tarief: null, bedrag: null }]);
    expect(doc.kolommen.slice(-2)).toEqual(["Tarief", "Regeltotaal"]);
    expect(doc.rijen[0].slice(-2)).toEqual([10, 40]);
    expect(doc.rijen[1].slice(-2)).toEqual(["", ""]);
    expect(doc.totaal?.[8]).toBe(40);
  });
  it("laat open posten en hun bedragen weg, neemt ingevulde nul wel mee en laat akkoord boven uitgevoerd gaan", () => {
    const invoer: ExportBron[] = [
      { regel: regel({ id: "open", code: "B410010", gepland: 4, uitgevoerd: null }), project: "", omschrijving: "Open", eenheid: "stuk" },
      { regel: regel({ id: "nul", code: "B410020", gepland: 4, uitgevoerd: 0, status: "ingevuld" }), project: "", omschrijving: "Nul", eenheid: "stuk" },
      { regel: regel({ id: "akkoord", code: "B410030", gepland: 4, uitgevoerd: 5, status: "goedgekeurd", goedgekeurd_aantal: 3 }), project: "", omschrijving: "Akkoord", eenheid: "stuk" },
    ];
    const doc = maakExport({ titel: "Weekstaat", regels: [] }, invoer, [
      { regel_id: "open", tarief: 10, bedrag: 40 }, { regel_id: "nul", tarief: 10, bedrag: 0 }, { regel_id: "akkoord", tarief: 10, bedrag: 30 },
    ]);
    expect(doc.rijen.map((r) => r[3])).toEqual(["B410020", "B410030"]);
    expect(doc.rijen.map((r) => r[5])).toEqual([0, 3]);
    expect(doc.totaal?.[8]).toBe(30);
    expect(doc.regels).toContain("1 van 3 posten is nog niet ingevuld. Alleen ingevulde posten staan in deze export en tellen mee in de totalen.");
    expect(JSON.stringify(doc.rijen)).not.toContain('"Open"');
  });
  it("waarschuwt als alle posten open zijn en maakt dan geen schijnbaar nultotaal", () => {
    const invoer: ExportBron[] = [
      { regel: regel({ id: "open-1" }), project: "", omschrijving: "Open een", eenheid: "stuk" },
      { regel: regel({ id: "open-2" }), project: "", omschrijving: "Open twee", eenheid: "stuk" },
    ];
    const doc = maakExport({ titel: "Weekstaat", regels: [] }, invoer, [{ regel_id: "open-1", tarief: 10, bedrag: 40 }]);
    expect(doc.rijen).toEqual([]);
    expect(doc.totaal).toBeNull();
    expect(doc.regels).toContain("Let op: alle 2 posten zijn nog niet ingevuld. Deze export bevat geen productieregels of totalen.");
  });
  it("noemt TerreVolt als afzender in weekstaten en orderdocumenten", () => {
    const week = maakExport({ titel: "Weekstaat", regels: ["Week 3 2027", "Opdrachtgever: Test"] }, bron, null);
    expect(week.regels.slice(0, 3)).toEqual(["TerreVolt", "Week 3 2027", "Opdrachtgever: Test"]);
    const o = { datum: "2027-01-21", project_nummer: null, project_naam: null, locatie: null, code: "B410030", omschrijving: "LS-eindmof monteren", specificatie: "", eenheid: "stuk" as const, aantal: 4, tarief: 10, bedrag: 40 };
    expect(orderExport({ titel: "Order", regels: ["Week 3 2027"] }, [o]).regels[0]).toBe("TerreVolt");
  });
  it("een order telt elke regel één keer", () => {
    const o = { datum: "2027-01-21", project_nummer: "1234", project_naam: "Voorbeeldwijk", locatie: null, code: "B410030", omschrijving: "LS-eindmof monteren", specificatie: "", eenheid: "stuk" as const, aantal: 4, tarief: 10, bedrag: 40 };
    expect(orderExport({ titel: "Order", regels: [] }, [o, { ...o, code: "B411010", aantal: 2, bedrag: 20 }]).totaal?.[8]).toBe(60);
  });
});

describe("omzet, inkoop en brutomarge (alleen management)", () => {
  const regels = [
    regel({ id: "a", status: "goedgekeurd", uitgevoerd: 4, goedgekeurd_aantal: 4 }),
    regel({ id: "b", medewerker_id: "m2", project_id: "p2", status: "goedgekeurd", uitgevoerd: 2, goedgekeurd_aantal: 2 }),
    regel({ id: "c", status: "goedgekeurd", uitgevoerd: 1, goedgekeurd_aantal: 1 }),
    regel({ id: "d", status: "afgewezen", uitgevoerd: 5, goedgekeurd_aantal: 0 }),
    regel({ id: "e", status: "ingevuld", uitgevoerd: 5 }),
  ];
  const bedragen = [{ regel_id: "a", inkoop_tarief: 6, verkoop_tarief: 10 }, { regel_id: "b", inkoop_tarief: 6, verkoop_tarief: 10 }, { regel_id: "d", inkoop_tarief: 6, verkoop_tarief: 10 }, { regel_id: "e", inkoop_tarief: 6, verkoop_tarief: 10 }];
  it("telt alleen goedgekeurde posten, elk één keer, per monteur en per project", () => {
    const m = margeOverzicht(regels, bedragen, (r) => ({ sleutel: r.medewerker_id, naam: r.medewerker_id }));
    expect(m.rijen).toEqual([
      { sleutel: "m1", naam: "m1", omzet: 40, inkoop: 24, marge: 16, margePct: 40, posten: 1 },
      { sleutel: "m2", naam: "m2", omzet: 20, inkoop: 12, marge: 8, margePct: 40, posten: 1 },
    ]);
    expect(m.totaal).toMatchObject({ omzet: 60, inkoop: 36, marge: 24, margePct: 40, posten: 2 });
    expect(margeOverzicht(regels, bedragen, (r) => ({ sleutel: r.project_id, naam: r.project_id })).rijen.map((r) => r.sleutel)).toEqual(["p1", "p2"]);
  });
  it("een goedgekeurde post zonder vastgelegd tarief telt niet als nul mee maar wordt gemeld", () => {
    expect(margeOverzicht(regels, bedragen, (r) => ({ sleutel: "x", naam: "x" })).zonderTarief).toBe(1);
  });
  it("tarief per ingangsdatum: de werkdatum bepaalt welke regel geldt; zonder regel is er geen tarief", () => {
    const t = [
      { id: "1", opdrachtgever_id: "og", medewerker_id: null, code: "B410030", geldig_vanaf: "2026-10-01", tarief: 10 },
      { id: "2", opdrachtgever_id: "og", medewerker_id: null, code: "B410030", geldig_vanaf: "2027-02-01", tarief: 12 },
      { id: "3", opdrachtgever_id: "og", medewerker_id: "m1", code: "B410030", geldig_vanaf: "2026-10-01", tarief: 6 },
    ];
    expect(tariefOp(t, "B410030", null, "2027-01-21")?.tarief).toBe(10);
    expect(tariefOp(t, "B410030", null, "2027-02-01")?.tarief).toBe(12);
    expect(tariefOp(t, "B410030", "m1", "2027-03-01")?.tarief).toBe(6);
    expect(tariefOp(t, "B410030", "m2", "2027-03-01")).toBeNull();
    expect(tariefOp(t, "B410030", null, "2026-09-30")).toBeNull();
  });
});

describe("productiestaat: vaste volgorde", () => {
  it("verzonden, dan akkoord (met inkoopordernummer) of afgewezen (met reden), dan gefactureerd (met referentie)", () => {
    expect(volgendeStappen("concept").map((s) => s.status)).toEqual(["verzonden"]);
    expect(volgendeStappen("verzonden").map((s) => [s.status, s.vraagt])).toEqual([["akkoord", null], ["afgewezen", "toelichting"]]);
    expect(volgendeStappen("afgewezen").map((s) => s.status)).toEqual(["verzonden"]);
    expect(volgendeStappen("akkoord").map((s) => [s.status, s.vraagt, s.veld])).toEqual([["inkooporder_ontvangen", "referentie", "Ontvangen inkoopordernummer"]]);
    expect(volgendeStappen("inkooporder_ontvangen").map((s) => [s.status, s.vraagt, s.veld])).toEqual([["gefactureerd", "referentie", "Factuurreferentie"]]);
    expect(volgendeStappen("gefactureerd")).toEqual([]);
  });
});

describe("geen dubbele telling", () => {
  const r = (planning_id: string | null, notitie: string, project_id = "p1") => ({ planning_id, project_id, notitie, medewerker_id: "m1" });
  it("een klus met bestekposten valt uit de telling per type", () => {
    expect(zonderBestek([r("a", "6 TEM"), r("b", "6 TEM"), r(null, "")], new Set(["a"])).map((x) => x.planning_id)).toEqual(["b", null]);
  });
  it("bij een bloktotaal valt het hele blok weg, ook de eerdere dagen; een ander blok en een losse klus blijven", () => {
    const blok = "Koud werk | Bloktotaal (18-01 t/m 20-01, 3 geplande dagen): 6 TEM";
    const rijen = [r("d1", blok), r("d2", blok), r("d3", blok), r("x", blok, "p2"), r("y", "2 EM")];
    expect(zonderBestek(rijen, new Set(["d3"])).map((x) => x.planning_id)).toEqual(["x", "y"]);
    expect(zonderBestek(rijen, new Set()).length).toBe(5);
  });
  it("indienen wacht op de melding van extra werk bij de uitvoerder", () => {
    const extra = regel({ uitgevoerd: 6, status: "ingevuld", meerwerk_status: "open", meerwerk_gemeld: false });
    expect(weekVoortgang([extra], null)).toMatchObject({ kanIndienen: false, reden: "Meld eerst het extra werk bij de uitvoerder en vul bij de klus in bij wie." });
    expect(weekVoortgang([{ ...extra, meerwerk_gemeld: true }], null).kanIndienen).toBe(true);
  });
  it("een export met bedragen noemt posten zonder tarief en telt ze niet als nul mee", () => {
    const bron: ExportBron[] = [{ regel: regel({ uitgevoerd: 4 }), project: "", omschrijving: "x", eenheid: "stuk" }, { regel: regel({ id: "r2", uitgevoerd: 2 }), project: "", omschrijving: "y", eenheid: "stuk" }];
    const doc = maakExport({ titel: "t", regels: ["kop"] }, bron, [{ regel_id: "r1", tarief: 10, bedrag: 40 }, { regel_id: "r2", tarief: null, bedrag: null }]);
    expect(doc.regels).toEqual(["TerreVolt", "kop", "1 post heeft nog geen tarief en telt niet mee in het totaal."]);
    expect(doc.totaal?.[8]).toBe(40);
  });
});

describe("aanvullende databasewijzigingen: rechten, orderstappen en eigen prijslijst", () => {
  const map = join(process.cwd(), "drizzle/migrations");
  const lees = (deel: string) => readFileSync(join(map, readdirSync(map).find((f) => f.includes(deel))!), "utf8");
  const TABELLEN = ["stukwerk_bestekcodes", "stukwerk_bestek_tarieven", "stukwerk_contracten", "stukwerk_bestek_regels", "stukwerk_bestek_bedragen", "stukwerk_orders", "stukwerk_order_regels", "stukwerk_weekstaten"];

  it("alle rechten op de acht tabellen zijn ingetrokken; alleen lezen komt terug, en toevoegen of verwijderen alleen bij de prijslijst", () => {
    const sql = lees("stukwerk_bestek_rechten_aanscherpen");
    const [intrekken, lezen, schrijven] = sql.split(";").map((s) => s.trim());
    expect(intrekken).toMatch(/^REVOKE ALL ON /);
    expect(intrekken).toMatch(/FROM PUBLIC, anon, authenticated$/);
    expect(lezen).toMatch(/^GRANT SELECT ON .* TO authenticated$/);
    for (const t of TABELLEN) { expect(intrekken).toContain(`public.${t}`); expect(lezen).toContain(`public.${t}`); }
    expect(schrijven).toBe("GRANT INSERT, DELETE ON public.stukwerk_bestek_tarieven TO authenticated");
    expect(sql).not.toMatch(/service_role|TO anon|UPDATE|TRUNCATE/);
  });
  it("akkoord vraagt geen ordernummer; het nummer hoort bij 'inkooporder ontvangen' en factureren kan pas daarna", () => {
    const sql = lees("stukwerk_po_stap_en_eigen_prijslijst");
    const stap = (van: string) => sql.slice(sql.indexOf(van), sql.indexOf("ELS", sql.indexOf(van) + 5));
    expect(stap("_status = 'akkoord' AND _o.status = 'verzonden'")).not.toMatch(/_ref|inkoopordernummer/);
    expect(stap("_status = 'inkooporder_ontvangen' AND _o.status = 'akkoord'")).toMatch(/IF _ref IS NULL THEN RAISE EXCEPTION[\s\S]*inkoopordernummer_opdrachtgever = left\(_ref, 80\)/);
    expect(sql).toContain("_status = 'gefactureerd' AND _o.status = 'inkooporder_ontvangen'");
    expect(sql).not.toContain("_status = 'gefactureerd' AND _o.status = 'akkoord'");
    expect(sql).toContain("CHECK (status <> 'gefactureerd' OR inkoopordernummer_opdrachtgever IS NOT NULL)");
  });
  it("de eigen prijslijst controleert de vrijgave en het eigen account, en bevat nooit verkoopprijzen", () => {
    const sql = lees("stukwerk_po_stap_en_eigen_prijslijst");
    const f = sql.slice(sql.indexOf("CREATE FUNCTION public.stukwerk_mijn_prijslijst_v1"));
    expect(f).toContain("public.stukwerk_prijzen_vrij(sm.medewerker_id, sm.opdrachtgever_id)");
    expect(f).toContain("pf.user_id = auth.uid()");
    expect(f).toContain("sm.actief");
    expect(f).toContain("x.medewerker_id = sm.medewerker_id");
    expect(f).not.toMatch(/medewerker_id IS NULL|verkoop/);
    expect(f).toContain("REVOKE ALL ON FUNCTION public.stukwerk_mijn_prijslijst_v1() FROM PUBLIC, anon");
    const hook = readFileSync(join(process.cwd(), "src/hooks/useBestek.ts"), "utf8");
    expect(hook).toMatch(/queryKey: \["mijn-prijslijst", user\?\.id \?\? null\], enabled: enabled && !!user, \.\.\.VERS/);
    expect(hook).toMatch(/const VERS = \{ staleTime: 0, gcTime: 0, refetchOnMount: "always"/);
  });
});

describe("beveiliging in de databasewijziging en de broncode", () => {
  const map = join(process.cwd(), "drizzle/migrations");
  const sql = readFileSync(join(map, readdirSync(map).find((f) => f.includes("stukwerk_bestek_weekstaat_orders"))!), "utf8");
  const functie = (naam: string) => sql.slice(sql.indexOf(`CREATE FUNCTION public.${naam}(`), sql.indexOf("$$;", sql.indexOf(`CREATE FUNCTION public.${naam}(`)));

  it("elke leesfunctie voor de monteur controleert de vrijgave opnieuw en kijkt alleen naar het eigen account", () => {
    for (const naam of ["stukwerk_mijn_prijsstatus_v1", "stukwerk_mijn_bedragen_v1", "stukwerk_mijn_orders_v1"]) {
      expect(functie(naam)).toContain("public.stukwerk_prijzen_vrij(");
      expect(functie(naam)).toContain("pf.user_id = auth.uid()");
    }
    expect(functie("stukwerk_mijn_bedragen_v1")).not.toMatch(/verkoop/);
    expect(functie("stukwerk_mijn_orders_v1")).toContain("o.soort = 'inkoop' AND o.vrijgegeven_op IS NOT NULL");
  });
  it("vrijgave vraagt een actieve koppeling, het vinkje, en een bestand dat echt in de afgeschermde map van dit account staat", () => {
    const f = functie("stukwerk_prijzen_vrij");
    expect(f).toContain("sm.actief");
    expect(f).toContain("c.prijzen_tonen AND c.bestand_pad IS NOT NULL");
    expect(f).toContain("c.medewerker_id::text || '/' || c.opdrachtgever_id::text || '/%'");
    expect(f).toContain("storage.objects o WHERE o.bucket_id = 'stukwerk-contracten' AND o.name = c.bestand_pad");
  });
  it("het vinkje staat standaard uit, kan niet zonder bestand en gaat uit bij vervangen of verwijderen", () => {
    expect(sql).toContain("prijzen_tonen boolean NOT NULL DEFAULT false");
    expect(sql).toContain("CHECK (NOT prijzen_tonen OR bestand_pad IS NOT NULL)");
    expect(functie("stukwerk_contract_koppelen_v1")).toContain("prijzen_tonen = false");
    expect(functie("stukwerk_contract_verwijderen_v1")).toContain("prijzen_tonen = false");
    expect(functie("stukwerk_prijzen_tonen_v1")).toContain("Upload eerst het getekende contract");
  });
  it("financiële tabellen zijn alleen voor managers leesbaar en de monteur kan er niet in schrijven", () => {
    for (const tabel of ["stukwerk_bestek_tarieven", "stukwerk_contracten", "stukwerk_bestek_bedragen", "stukwerk_orders", "stukwerk_order_regels"]) {
      const beleid = sql.split("\n").filter((r) => r.startsWith("CREATE POLICY") && r.includes(`ON public.${tabel} `));
      expect(beleid.length).toBeGreaterThan(0);
      beleid.forEach((r) => expect(r).toContain("'manager'::public.app_role"));
      beleid.forEach((r) => expect(r).not.toContain("p.user_id"));
    }
    for (const tabel of ["stukwerk_contracten", "stukwerk_bestek_bedragen", "stukwerk_orders", "stukwerk_order_regels", "stukwerk_bestek_regels", "stukwerk_weekstaten"]) {
      expect(sql).toContain(`GRANT SELECT ON public.${tabel} TO authenticated;`);
    }
    expect(sql).not.toMatch(/TO anon(?!,? *authenticated)/);
  });
  it("de regeltabel die de monteur leest heeft geen tarief- of bedragkolom", () => {
    const tabel = sql.slice(sql.indexOf("CREATE TABLE public.stukwerk_bestek_regels"), sql.indexOf("CREATE UNIQUE INDEX stukwerk_bestek_regels_uniek"));
    expect(tabel).not.toMatch(/tarief|bedrag|inkoop|verkoop/i);
  });
  it("interne hulpfuncties zijn niet aanroepbaar door gebruikers", () => {
    expect(sql).toMatch(/REVOKE ALL ON FUNCTION public\.stukwerk_prijzen_vrij\(uuid, uuid\), public\.stukwerk_bestek_tarief[\s\S]*?FROM PUBLIC, anon, authenticated;/);
  });
  it("akkoord legt het tarief van de werkdatum vast en weigert een ontbrekend tarief", () => {
    const f = functie("stukwerk_bestek_beoordelen_v1");
    expect(f).toContain("public.stukwerk_bestek_tarief(_r.opdrachtgever_id, _r.medewerker_id, _r.code, _r.datum)");
    expect(f).toContain("IF _inkoop IS NULL OR _verkoop IS NULL THEN");
    expect(sql).toContain("tarief numeric(12,2) NOT NULL CHECK (tarief > 0)");
  });
  it("afgeronde regels kunnen niet meer wijzigen en een document wordt één keer gemaakt", () => {
    expect(functie("stukwerk_bestek_regel_bescherm")).toContain("staat al op een order of productiestaat");
    expect(sql).toContain("UNIQUE (weekstaat_id, soort)");
    expect(sql).toContain("UNIQUE (order_id, regel_id)");
    expect(functie("stukwerk_melding_geen_bestek")).toContain("Deze klus vul je in per bestekpost");
  });
  it("de catalogus heeft 21 posten en de databasewijziging bevat geen prijzen", () => {
    expect([...sql.matchAll(/\('B4\d{5}',/g)]).toHaveLength(21);
    expect(sql).not.toMatch(/INSERT INTO public\.stukwerk_bestek_tarieven/);
  });
  it("prijzen worden nergens bewaard: geen lokale opslag en geen cache na sluiten", () => {
    const hook = readFileSync(join(process.cwd(), "src/hooks/useBestek.ts"), "utf8");
    expect(hook).not.toMatch(/localStorage|sessionStorage|indexedDB/);
    expect(hook).toContain("gcTime: 0");
    for (const sleutel of ["mijn-prijsstatus", "mijn-bestek-bedragen", "mijn-stukwerk-orders", "kantoor-bestek\"", "bestek-tarieven", "stukwerk-contracten"]) {
      expect(hook).toMatch(new RegExp(`${sleutel}[^\\n]*\\.\\.\\.VERS`));
    }
    const vite = readFileSync(join(process.cwd(), "vite.config.ts"), "utf8");
    expect(vite).not.toMatch(/urlPattern:[^\n]*(stukwerk|rpc)/);
  });
});
