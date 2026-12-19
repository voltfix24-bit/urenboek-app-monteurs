import { describe, it, expect, beforeEach } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { bewaarPlanning, cacheSleutel, leesPlanning, ruimPlanningVoorraad } from "@/lib/planningCache";
import { isOngezien, ongezieneDagen, wijzigingLabel, type Revisies } from "@/lib/planningRevisies";
import { syncTekst } from "@/lib/syncTekst";
import { datumTijd, planningSyncTekst, versieTekst, wijzigingStand, type AppStatusRij } from "@/lib/appStatusOverzicht";
import type { MijnPlanningRegel } from "@/lib/monteurView";

// Alle gegevens hieronder zijn verzonnen testgegevens.
const regel = (id: string, datum: string) => ({ id, datum, project_naam: "Proefproject" }) as unknown as MijnPlanningRegel;
const rev = (revisie: number, soort: "gewijzigd" | "vervallen" = "gewijzigd") => ({ revisie, soort, gewijzigd_op: "2027-01-04T08:00:00Z" });

describe("offline-voorraad van de planning", () => {
  beforeEach(() => localStorage.clear());
  const A = cacheSleutel("u1", null), B = cacheSleutel("u2", null);

  it("is gebonden aan het account: een ander account leest niets", () => {
    bewaarPlanning(A, "2027-01-11", "2027-01-12", [regel("a", "2027-01-11")], {}, {}, 1000, "2027-01-11");
    expect(leesPlanning(A, "2027-01-11", "2027-01-12")?.regels.map((r) => r.id)).toEqual(["a"]);
    expect(leesPlanning(B, "2027-01-11", "2027-01-12")).toBeNull();
    expect(cacheSleutel("u1", "p9")).not.toBe(A);
  });

  it("geeft alleen een periode terug die volledig eerder is opgehaald, met het oudste tijdstip", () => {
    bewaarPlanning(A, "2027-01-11", "2027-01-12", [regel("a", "2027-01-11")], {}, {}, 1000, "2027-01-11");
    expect(leesPlanning(A, "2027-01-11", "2027-01-13")).toBeNull();
    bewaarPlanning(A, "2027-01-13", "2027-01-14", [regel("c", "2027-01-14")], {}, {}, 5000, "2027-01-11");
    const uit = leesPlanning(A, "2027-01-11", "2027-01-14");
    expect(uit?.regels.map((r) => r.id)).toEqual(["a", "c"]);
    expect(uit?.bijgewerktOp).toBe(1000);
    // Een andere periode dan waarin is opgehaald werkt ook: de voorraad is per dag.
    expect(leesPlanning(A, "2027-01-12", "2027-01-13")?.regels).toEqual([]);
  });

  it("een verwijderde of verplaatste dag blijft offline niet staan", () => {
    bewaarPlanning(A, "2027-01-11", "2027-01-12", [regel("a", "2027-01-11"), regel("b", "2027-01-12")], {}, {}, 1000, "2027-01-11");
    bewaarPlanning(A, "2027-01-11", "2027-01-12", [regel("a", "2027-01-11")], { "2027-01-12": rev(8, "vervallen") }, { "2027-01-11": 3 }, 2000, "2027-01-11");
    const uit = leesPlanning(A, "2027-01-11", "2027-01-12")!;
    expect(uit.regels.map((r) => r.id)).toEqual(["a"]);
    expect(uit.revisies["2027-01-12"].soort).toBe("vervallen");
    expect(uit.gezien).toEqual({ "2027-01-11": 3 });
  });

  it("ruimt oude dagen op", () => {
    bewaarPlanning(A, "2026-09-01", "2026-09-02", [], {}, {}, 1000, "2026-09-01");
    bewaarPlanning(A, "2027-01-11", "2027-01-11", [], {}, {}, 2000, "2027-01-11");
    expect(leesPlanning(A, "2026-09-01", "2026-09-02")).toBeNull();
  });

  it("bij een ander account of uitloggen verdwijnt de voorraad van het vorige account en de oude vorm", () => {
    bewaarPlanning(A, "2027-01-11", "2027-01-11", [regel("a", "2027-01-11")], {}, {}, 1000, "2027-01-11");
    bewaarPlanning(B, "2027-01-11", "2027-01-11", [regel("b", "2027-01-11")], {}, {}, 1000, "2027-01-11");
    localStorage.setItem("tv_mijn_planning_u1_zelf_2027-01-11_2027-01-12", "{}");
    localStorage.setItem("iets-anders", "blijft");
    ruimPlanningVoorraad("u2");
    expect(leesPlanning(A, "2027-01-11", "2027-01-11")).toBeNull();
    expect(leesPlanning(B, "2027-01-11", "2027-01-11")).not.toBeNull();
    expect(localStorage.getItem("tv_mijn_planning_u1_zelf_2027-01-11_2027-01-12")).toBeNull();
    ruimPlanningVoorraad(null);
    expect(leesPlanning(B, "2027-01-11", "2027-01-11")).toBeNull();
    expect(localStorage.getItem("iets-anders")).toBe("blijft");
  });

  it("onleesbare opslag laat de app niet vastlopen", () => {
    localStorage.setItem(A, "geen json");
    expect(leesPlanning(A, "2027-01-11", "2027-01-11")).toBeNull();
  });
});

describe("planningswijzigingen per dag en versie", () => {
  const revisies: Revisies = { "2027-01-04": rev(2), "2027-01-12": rev(7), "2027-01-14": rev(9, "vervallen") };
  it("een dag is ongezien tot precies de nieuwste versie is geopend", () => {
    expect(isOngezien("2027-01-12", revisies, {})).toBe(true);
    expect(isOngezien("2027-01-12", revisies, { "2027-01-12": 6 })).toBe(true);
    expect(isOngezien("2027-01-12", revisies, { "2027-01-12": 7 })).toBe(false);
    expect(isOngezien("2027-01-13", revisies, {})).toBe(false);
  });
  it("alleen dagen vanaf vandaag tellen, oplopend, ook een geheel vervallen dag", () => {
    expect(ongezieneDagen(revisies, {}, "2027-01-05")).toEqual(["2027-01-12", "2027-01-14"]);
    expect(ongezieneDagen(revisies, { "2027-01-12": 7 }, "2027-01-05")).toEqual(["2027-01-14"]);
    expect(wijzigingLabel(revisies["2027-01-14"])).toBe("vervallen");
    expect(wijzigingLabel(revisies["2027-01-12"])).toBe("planning gewijzigd");
  });
});

describe("tekst over de actualiteit", () => {
  const nu = new Date(2027, 0, 12, 14, 40).getTime();
  const om = (u: number, m: number, dag = 12) => new Date(2027, 0, dag, u, m).getTime();
  it("zegt alleen 'Bijgewerkt' na een recente geslaagde keer ophalen", () => {
    expect(syncTekst({ bijgewerktOp: om(14, 39), offline: false, fout: false, bezig: false, nu })).toEqual({ toon: "actueel", tekst: "Bijgewerkt 14:39" });
    expect(syncTekst({ bijgewerktOp: om(14, 30), offline: false, fout: false, bezig: false, nu }).tekst).toBe("Niet actueel · laatst bijgewerkt 14:30");
    expect(syncTekst({ bijgewerktOp: null, offline: false, fout: false, bezig: false, nu }).toon).toBe("verouderd");
  });
  it("offline en mislukt gaan voor, met de laatste geslaagde tijd (ook van een andere dag)", () => {
    expect(syncTekst({ bijgewerktOp: om(14, 39), offline: true, fout: false, bezig: true, nu }).tekst).toBe("Offline · laatst bijgewerkt 14:39");
    expect(syncTekst({ bijgewerktOp: om(16, 5, 11), offline: false, fout: true, bezig: false, nu }).tekst).toBe("Bijwerken mislukt · laatst bijgewerkt 11 jan 16:05");
    expect(syncTekst({ bijgewerktOp: null, offline: true, fout: false, bezig: false, nu }).tekst).toBe("Offline · nog niet bijgewerkt");
  });
});

describe("overzicht App en planning voor managers", () => {
  const rij = (o: Partial<AppStatusRij> = {}): AppStatusRij => ({ medewerker_id: "m1", app_versie: null, versie_gemeld_op: null, planning_sync_op: null, wijzigingen_open: 0, wijzigingen_totaal: 0, laatste_wijziging_op: null, laatst_gezien_op: null, ...o });
  it("zonder gemelde gegevens staat er Onbekend, nooit een bewering", () => {
    expect(versieTekst(undefined)).toBe("Onbekend");
    expect(planningSyncTekst(rij())).toBe("Onbekend");
    expect(wijzigingStand(undefined).stand).toBe("onbekend");
    expect(wijzigingStand(rij()).stand).toBe("onbekend");
    expect(wijzigingStand(rij({ wijzigingen_totaal: 2, wijzigingen_open: 0 })).stand).toBe("onbekend");
  });
  it("onderscheidt nog niet gezien en gezien, met datum en tijd in Nederland", () => {
    expect(datumTijd("2027-01-12T13:05:00Z")).toBe("12 jan 14:05");
    expect(versieTekst(rij({ app_versie: "1.0.270112.1405", versie_gemeld_op: "2027-01-12T13:05:00Z" }))).toBe("v1.0.270112.1405 · gemeld 12 jan 14:05");
    expect(wijzigingStand(rij({ wijzigingen_totaal: 3, wijzigingen_open: 2, laatste_wijziging_op: "2027-01-12T13:05:00Z" }))).toEqual({ stand: "niet_gezien", tekst: "Nog niet gezien · 2 dagen · laatste wijziging 12 jan 14:05" });
    expect(wijzigingStand(rij({ wijzigingen_totaal: 3, wijzigingen_open: 0, laatst_gezien_op: "2027-07-01T06:30:00Z" }))).toEqual({ stand: "gezien", tekst: "Gezien op 1 jul 08:30" });
  });
});

describe("database: revisies, bekeken en app-status", () => {
  const map = "drizzle/migrations";
  const sql = readFileSync(`${map}/${readdirSync(map).find((f) => f.includes("planning_revisies_gezien_app_status"))}`, "utf8");
  const functie = (naam: string) => { const a = sql.indexOf(`FUNCTION public.${naam}`); return sql.slice(a, sql.indexOf("$$;", a) > 0 && sql.indexOf("END $$;", a) < 0 ? sql.indexOf("$$;", a) : sql.indexOf("END $$;", a)); };

  it("elke wijziging van de gepubliceerde planning telt, voor elke bron; concepten nooit", () => {
    ["AFTER INSERT ON public.planning", "AFTER UPDATE ON public.planning", "AFTER DELETE ON public.planning"].forEach((t) => expect(sql).toContain(t));
    expect(sql).not.toMatch(/ON public\.planning_concept/);
    const f = functie("planning_revisie_bijhouden");
    // Verplaatsen of een andere medewerker raakt de oude én de nieuwe dag; een dag zonder werk heet vervallen.
    expect(f).toContain("SELECT o.medewerker_id, o.datum FROM new_rows n JOIN old_rows o");
    expect(f).toContain("external_deleted_at IS NULL");
    expect(f).toContain("'vervallen'");
    // Eén revisie per medewerker en dag per transactie.
    expect(f).toContain("WHEN r.txid = EXCLUDED.txid THEN r.revisie");
  });

  it("geen toegang voor niet-ingelogde bezoekers en niemand schrijft rechtstreeks", () => {
    expect(sql).toContain("REVOKE ALL ON TABLE public.planning_revisies, public.planning_gezien, public.medewerker_app_status FROM PUBLIC, anon, authenticated;");
    expect(sql).not.toMatch(/GRANT (INSERT|UPDATE|DELETE|ALL)[^;]*TO (anon|authenticated|PUBLIC)/);
    expect(sql).not.toMatch(/GRANT[^;]*TO anon/);
    expect(sql).not.toMatch(/FOR (INSERT|UPDATE|DELETE|ALL) TO/);
    ["planning_revisies", "planning_gezien", "medewerker_app_status"].forEach((t) => expect(sql).toContain(`ALTER TABLE public.${t} ENABLE ROW LEVEL SECURITY;`));
    expect(sql).toContain("REVOKE ALL ON FUNCTION public.planning_revisie_bijhouden() FROM PUBLIC, anon, authenticated;");
  });

  it("bekeken melden kan alleen voor de eigen dag en alleen voor de nieuwste versie", () => {
    const f = functie("planning_dag_gezien_v1");
    expect(f).toContain("WHERE user_id = auth.uid()");
    expect(f).toContain("IF _nu <> _revisie THEN RETURN jsonb_build_object('ok', false, 'reden', 'nieuwere_versie'");
    expect(f).not.toMatch(/_medewerker|_profile_id/);
    expect(functie("planning_alles_gezien_v1")).toContain("r.revisie <= _tot_revisie");
  });

  it("de app-status bevat alleen versie en tijdstippen van de server, voor het eigen account", () => {
    const f = functie("meld_app_status_v1");
    expect(f).toContain("WHERE user_id = auth.uid()");
    expect(f).toContain("_versie !~ '^[0-9A-Za-z._-]{1,40}$'");
    const tabel = sql.slice(sql.indexOf("CREATE TABLE public.medewerker_app_status"), sql.indexOf("COMMENT ON TABLE public.medewerker_app_status"));
    expect(tabel).not.toMatch(/user_agent|toestel|device|ip_|locatie/i);
    expect(functie("get_app_status_overzicht_v1")).toContain("public.has_role(auth.uid(), 'manager'::public.app_role)");
  });
});
