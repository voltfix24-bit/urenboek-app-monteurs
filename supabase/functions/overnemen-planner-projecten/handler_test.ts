import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { kiesKandidaten, veldOntbreekt, type PlannerProject } from "./handler.ts";

const p = (o: Partial<PlannerProject>): PlannerProject => ({ planner_id: "a", case_nummer: "C-1", station_naam: "Zijde 374", straat: "Zijde 374", postcode: null, stad: "Alphen", jaar: 2027, status: "concept", urenapp_project_id: null, ...o });

Deno.test("zonder opdrachtgever_naam in de Planner-lijst wordt niets aangeboden", () => {
  const { opdrachtgever_naam: _weg, ...zonder } = p({ opdrachtgever_naam: "Circet" });
  assertEquals(veldOntbreekt([zonder]), true);
  assertEquals(veldOntbreekt([p({ opdrachtgever_naam: null })]), false);
  assertEquals(kiesKandidaten([zonder as PlannerProject], []), []);
});

Deno.test("alleen ongekoppelde Circet-projecten zijn kandidaat, ook op concept", () => {
  const lijst = [
    p({ planner_id: "a", opdrachtgever_naam: "Circet" }),
    p({ planner_id: "b", opdrachtgever_naam: "Heijmans", case_nummer: "H-1" }),
    p({ planner_id: "c", opdrachtgever_naam: "circet", case_nummer: "C-2", urenapp_project_id: "x" }),
    p({ planner_id: "d", opdrachtgever_naam: " CIRCET ", case_nummer: "C-3" }),
  ];
  const k = kiesKandidaten(lijst, [{ id: "l1", nummer: "C-3", planner_project_id: null }]);
  assertEquals(k.map((x) => [x.planner_id, x.blokkade]), [["a", null], ["d", "nummer_bestaat_al"]]);
});
