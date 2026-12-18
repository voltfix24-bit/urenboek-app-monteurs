// Neemt Planner-projecten van één opdrachtgever (Circet) over in Urenboek en koppelt beide kanten.
// Alleen managers. Andere projecten worden nooit aangeraakt. Alle IO komt via `deps` binnen.
import { z } from "npm:zod@3.23.8";

export const OPDRACHTGEVER = "circet";
export const MAX_PER_KEER = 25;

export interface PlannerProject {
  planner_id: string; case_nummer: string | null; station_naam: string | null; straat: string | null; postcode: string | null;
  stad: string | null; jaar: number | null; status: string | null; urenapp_project_id: string | null; opdrachtgever_naam?: string | null;
}
export interface LokaalProject { id: string; nummer: string; planner_project_id: string | null }
export interface Kandidaat { planner_id: string; nummer: string; naam: string; straat: string | null; postcode: string | null; stad: string | null; jaar: number | null; status: string | null; blokkade: string | null }

export interface SupabaseLikeClient {
  from: (table: string) => any;
  auth: { getClaims: (token: string) => Promise<{ data: any; error: any }> };
  rpc: (name: string, args: any) => Promise<{ data: any; error: any }>;
}
export interface Deps {
  supaUser: (authHeader: string) => SupabaseLikeClient;
  supaAdmin: () => SupabaseLikeClient;
  fetchPlannerList: () => Promise<{ ok: boolean; status: number; payload: any }>;
  fetchPlannerLink: (body: { kind: "project"; planner_id: string; urenapp_id: string; expected_current_urenapp_id: string | null }) => Promise<{ ok: boolean; status: number }>;
  env: (k: string) => string | undefined;
  corsHeaders: Record<string, string>;
}

const norm = (s: unknown) => String(s ?? "").trim().toLowerCase();

/** Stuurt de Planner de opdrachtgever al mee? Zonder dat veld is niet te zien welke projecten van Circet zijn. */
export function veldOntbreekt(projecten: any[]): boolean {
  return projecten.length > 0 && !projecten.some((p) => p && Object.prototype.hasOwnProperty.call(p, "opdrachtgever_naam"));
}

/** Planner-projecten van de opdrachtgever die nog geen Urenboek-project hebben. */
export function kiesKandidaten(planner: PlannerProject[], lokaal: LokaalProject[]): Kandidaat[] {
  const gekoppeld = new Set(lokaal.map((p) => p.planner_project_id).filter(Boolean));
  const nummers = new Set(lokaal.map((p) => norm(p.nummer)));
  return planner
    .filter((p) => norm(p.opdrachtgever_naam) === OPDRACHTGEVER && !p.urenapp_project_id && !gekoppeld.has(p.planner_id))
    .map((p) => {
      const nummer = String(p.case_nummer ?? "").trim();
      const naam = String(p.station_naam ?? "").trim() || String(p.straat ?? "").trim() || nummer;
      const blokkade = !nummer ? "geen_casenummer" : nummers.has(norm(nummer)) ? "nummer_bestaat_al" : null;
      return { planner_id: p.planner_id, nummer, naam, straat: p.straat ?? null, postcode: p.postcode ?? null, stad: p.stad ?? null, jaar: p.jaar ?? null, status: p.status ?? null, blokkade };
    });
}

const Body = z.discriminatedUnion("actie", [
  z.object({ actie: z.literal("lijst") }).strict(),
  z.object({ actie: z.literal("overnemen"), planner_ids: z.array(z.string().uuid()).min(1).max(MAX_PER_KEER) }).strict(),
]);

export function createHandler(deps: Deps) {
  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { ...deps.corsHeaders, "content-type": "application/json" } });

  return async (req: Request): Promise<Response> => {
    if (req.method === "OPTIONS") return new Response("ok", { headers: deps.corsHeaders });
    if (req.method !== "POST") return json(405, { error: "Method not allowed" });
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) return json(401, { error: "Unauthorized" });
    if (!deps.env("URENAPP_SYNC_SECRET")) return json(500, { error: "Server misconfigured" });

    const { data: claims, error: claimsErr } = await deps.supaUser(authHeader).auth.getClaims(authHeader.replace("Bearer ", ""));
    if (claimsErr || !claims?.claims?.sub) return json(401, { error: "Unauthorized" });
    const userId = claims.claims.sub as string;

    const admin = deps.supaAdmin();
    const { data: rol, error: rolErr } = await admin.from("user_roles").select("user_id").eq("user_id", userId).eq("role", "manager").maybeSingle();
    if (rolErr) return json(500, { error: "Role check failed" });
    if (!rol) return json(403, { error: "Forbidden: manager required" });

    const { data: rateOk, error: rateErr } = await admin.rpc("check_rate_limit", { _key: `user:${userId}`, _endpoint: "overnemen-planner-projecten", _limit: 10, _window_seconds: 60 });
    if (rateErr) return json(500, { error: "Rate-limit check failed" });
    if (rateOk === false) return json(429, { error: "Te veel verzoeken" });

    let raw: unknown;
    try { raw = await req.json(); } catch { return json(400, { error: "Ongeldige JSON" }); }
    const parsed = Body.safeParse(raw);
    if (!parsed.success) return json(400, { error: parsed.error.flatten().fieldErrors });

    const lijst = await deps.fetchPlannerList();
    if (!lijst.ok) return json(502, { error: "Planner-endpoint gaf een fout" });
    const planner: PlannerProject[] = Array.isArray(lijst.payload?.projecten) ? lijst.payload.projecten : [];
    if (veldOntbreekt(planner)) return json(200, { veld_ontbreekt: true, kandidaten: [] });

    const { data: lokaal, error: lokErr } = await admin.from("projects").select("id, nummer, planner_project_id");
    if (lokErr) return json(500, { error: "Kon projecten niet laden" });
    const kandidaten = kiesKandidaten(planner, (lokaal ?? []) as LokaalProject[]);

    if (parsed.data.actie === "lijst") return json(200, { veld_ontbreekt: false, kandidaten });

    const { data: og, error: ogErr } = await admin.from("opdrachtgevers").select("id, naam");
    if (ogErr) return json(500, { error: "Kon opdrachtgevers niet laden" });
    const opdrachtgever = (og ?? []).find((o: any) => norm(o.naam) === OPDRACHTGEVER);
    if (!opdrachtgever) return json(409, { error: "Opdrachtgever Circet bestaat niet in Urenboek" });

    const audit = async (planner_id: string, urenapp_id: string, uitkomst: "gekoppeld" | "rolled_back" | "geweigerd", fout?: string) => {
      const { error } = await admin.from("planner_match_audit").insert({ manager_user_id: userId, kind: "project", urenapp_id, planner_id, status: "exact", uitkomst, fout_reden: fout ?? null });
      if (error) console.error("audit insert error:", error.message);
    };

    const resultaten: { planner_id: string; uitkomst: "overgenomen" | "overgeslagen" | "teruggedraaid" | "fout"; reden?: string; project_id?: string; nummer?: string }[] = [];
    for (const id of parsed.data.planner_ids) {
      const k = kandidaten.find((x) => x.planner_id === id);
      if (!k) { resultaten.push({ planner_id: id, uitkomst: "overgeslagen", reden: "geen_circet_kandidaat" }); continue; }
      if (k.blokkade) { resultaten.push({ planner_id: id, uitkomst: "overgeslagen", reden: k.blokkade }); continue; }

      const jaar = k.jaar != null && Number.isInteger(k.jaar) && k.jaar >= 2000 && k.jaar <= 2100 ? k.jaar : null;
      const { data: nieuw, error: insErr } = await admin.from("projects").insert({
        nummer: k.nummer, naam: k.naam, stationsnaam: k.naam, straat: k.straat, postcode: k.postcode, stad: k.stad,
        opdrachtgever_id: opdrachtgever.id, projectjaar: jaar, planner_project_id: k.planner_id,
      }).select("id").single();
      if (insErr || !nieuw) { resultaten.push({ planner_id: id, uitkomst: "fout", reden: "project_aanmaken_mislukt" }); continue; }

      let gekoppeld = false;
      try { gekoppeld = (await deps.fetchPlannerLink({ kind: "project", planner_id: k.planner_id, urenapp_id: nieuw.id, expected_current_urenapp_id: null })).ok; }
      catch (e) { console.error("Planner link onbereikbaar:", (e as Error).message); }

      if (!gekoppeld) {
        // Terugdraaien: het zojuist aangemaakte project weghalen, zodat er geen halve koppeling blijft staan.
        const { error: delErr } = await admin.from("projects").delete().eq("id", nieuw.id).eq("planner_project_id", k.planner_id);
        if (delErr) {
          // Het project staat er nog, zonder koppeling aan de Planner-kant: eerlijk melden.
          console.error("terugdraaien mislukt:", delErr.message);
          await audit(k.planner_id, nieuw.id, "geweigerd", "terugdraaien_mislukt");
          resultaten.push({ planner_id: id, uitkomst: "fout", reden: "terugdraaien_mislukt", project_id: nieuw.id, nummer: k.nummer });
          continue;
        }
        await audit(k.planner_id, nieuw.id, "rolled_back", "planner_link_mislukt");
        resultaten.push({ planner_id: id, uitkomst: "teruggedraaid", reden: "planner_link_mislukt" });
        continue;
      }
      await audit(k.planner_id, nieuw.id, "gekoppeld");
      resultaten.push({ planner_id: id, uitkomst: "overgenomen", project_id: nieuw.id });
    }
    return json(200, { success: true, resultaten });
  };
}
