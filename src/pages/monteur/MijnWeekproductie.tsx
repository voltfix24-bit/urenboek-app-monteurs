import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { ChevronRight, Clock } from "lucide-react";
import { MonteurShell } from "@/components/monteur/MonteurShell";
import { Groep, Rij } from "@/components/monteur/MonteurUI";
import { WeekproductieDetail } from "@/components/stukwerk/WeekproductieDetail";
import { KLEUR, Label, WeekKiezer, WeekproductieOverzicht, weekBereik } from "@/components/stukwerk/WeekproductieOverzicht";
import { useMijnStukwerkInstelling, useMijnStukwerkOpdrachtgevers, useMijnWeekproductie } from "@/hooks/useWeekproductie";
import { BestekWeekstaat } from "@/components/monteur/BestekWeekstaat";
import { useBestekcodes, useMijnBestek, useMijnWeekstaten } from "@/hooks/useBestek";
import { useMijnPlanning } from "@/hooks/useMonteurData";
import { weekEindVan } from "@/lib/stukwerk/weekproductie";
import { useNavBadges } from "@/hooks/useNavBadges";
import { STUK_TYPES, typeNaam, type StukType } from "@/lib/stukwerk/notitie";
import { klusAantallen, klusRegels, klusWanneer, vandaagNL, weekNummerVan, type KlusRegel } from "@/lib/stukwerk/weekproductie";
import { klusPad, leesPlanningContext, leesWeek, planningPad } from "@/lib/monteurNavigatie";

/** De klussen van de week, elk met status en een doorklik naar de klus zelf. Alleen lezen. */
function KlussenLijst({ regels, naar }: { regels: KlusRegel[]; naar: (r: KlusRegel) => string | null }) {
  const k = KLEUR.donker;
  if (!regels.length) return null;
  return (
    <section className="flex flex-col" style={{ gap: 8 }} aria-label="Klussen deze week">
      <h3 style={{ fontSize: 13, fontWeight: 500, color: k.meta, padding: "6px 4px 0" }}>Klussen deze week</h3>
      <ul style={{ background: k.vlak, borderRadius: 16, overflow: "hidden" }}>
        {regels.map((r, i) => {
          const pad = naar(r);
          const waar = [r.klus.locatie ?? "Locatie onbekend", r.klus.montage].filter(Boolean).join(" · ");
          const inhoud = (
            <>
              <span className="flex-1 min-w-0 flex flex-col" style={{ gap: 2 }}>
                <span className="flex items-center gap-2">
                  <span className="flex-1 min-w-0 md-num" style={{ fontSize: 12, color: k.meta }}>{klusWanneer(r.klus)}</span>
                  <Label soort={r.stand} thema="donker" />
                </span>
                <span style={{ fontSize: 15, fontWeight: 500, color: k.tekst, overflowWrap: "anywhere" }}>{waar}</span>
                <span className="md-num" style={{ fontSize: 13, color: k.sec }}>{klusAantallen(r)}</span>
              </span>
              {pad && <ChevronRight size={18} strokeWidth={2} color={k.meta} className="shrink-0" aria-hidden />}
            </>
          );
          const stijl = { padding: "12px 14px", minHeight: 64, borderTop: i ? `1px solid ${k.lijn}` : "none" } as const;
          return (
            <li key={r.klus.id}>
              {pad
                ? <Link to={pad} className="flex items-center gap-2" style={stijl} aria-label={`${klusWanneer(r.klus)}, ${waar}, klus openen`}>{inhoud}</Link>
                : <div className="flex items-center gap-2" style={stijl}>{inhoud}</div>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Leesoverzicht van het eigen stukwerk per werkweek. Alleen voor wie een actieve stukwerkinstelling heeft. */
export default function MijnWeekproductie() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { badges } = useNavBadges();
  const weekStart = leesWeek(params, vandaagNL());
  // Kwam je uit Planning, dan onthoudt de URL de dag en de maand, zodat je daar weer uitkomt.
  const herkomst = leesPlanningContext(params);
  const uitPlanning = !!(herkomst.dag || herkomst.maand);
  const instelling = useMijnStukwerkInstelling();
  const { weekproductie: wp, data, isError, refetch } = useMijnWeekproductie(weekStart, instelling.data === true);
  // Bestekregistratie: de posten die kantoor per klus heeft gepland, met de eigen weekstaat.
  const stukwerker = instelling.data === true;
  const weekEind = weekEindVan(weekStart);
  const opdrachtgeverIds = useMijnStukwerkOpdrachtgevers();
  const bestek = useMijnBestek(weekStart, weekEind, stukwerker);
  const weekstaten = useMijnWeekstaten(weekStart, weekStart, stukwerker);
  const codes = useBestekcodes(stukwerker);
  const planning = useMijnPlanning(weekStart, weekEind);
  const zet = (upd: Record<string, string | null>) => setParams((p) => {
    const n = new URLSearchParams(p);
    Object.entries(upd).forEach(([k, v]) => (v ? n.set(k, v) : n.delete(k)));
    return n;
  }, { replace: true });

  // Wie niet op stukwerk werkt heeft hier niets te zoeken.
  if (instelling.data === false) return <Navigate to="/planning" replace />;

  const type = params.get("type");
  const regel = type && type in STUK_TYPES ? wp?.regels.find((r) => r.type === (type as StukType)) ?? null : null;
  const fout = instelling.isError || isError;
  const week = `Week ${weekNummerVan(weekStart)} · ${weekBereik(weekStart)}`;
  const opdrachtgever = data?.opdrachtgevers.length ? `${data.opdrachtgevers.join(", ")} · stukwerk` : "Stukwerk";
  const urenSignaal = (badges.afgekeurdeUren || 0) + (badges.nieuweOrders || 0);
  const urenMeta = [
    badges.afgekeurdeUren ? `${badges.afgekeurdeUren} afgekeurd` : "",
    badges.nieuweOrders ? `${badges.nieuweOrders} ${badges.nieuweOrders === 1 ? "nieuwe order" : "nieuwe orders"}` : "",
  ].filter(Boolean).join(" · ") || "Boeken, afkeuringen en orders";

  return (
    <MonteurShell titel={regel ? typeNaam(regel.type) : "Mijn weekproductie"} sub={<span className="md-num">{regel ? week : opdrachtgever}</span>}
      terug={regel ? () => zet({ type: null }) : uitPlanning ? planningPad(herkomst) : undefined} terugLabel={regel ? "Terug naar de week" : "Terug naar planning"}>
      <div className="flex flex-col gap-3">
        {/* Een andere week kiezen laat de dag uit Planning los: die hoort bij de week waar je vandaan kwam. */}
        {!regel && <WeekKiezer weekStart={weekStart} thema="donker" onWeek={(w) => zet({ week: w, type: null, dag: null, maand: null })} />}
        {fout ? (
          <div className="md-groep p-4" role="alert">
            <p style={{ fontSize: 15, marginBottom: 12 }}>Je weekproductie kon niet worden geladen. Controleer je verbinding.</p>
            <button type="button" className="md-btn-sec w-full" onClick={() => { instelling.refetch(); refetch(); }}>Opnieuw proberen</button>
          </div>
        ) : !wp ? (
          <div className="md-groep" style={{ minHeight: 180 }} aria-busy="true" aria-label="Weekproductie laden" />
        ) : regel ? (
          <WeekproductieDetail regel={regel} thema="donker" metTitel={false} />
        ) : (
          <WeekproductieOverzicht wp={wp} thema="donker" onKies={(t) => zet({ type: t })}
            naSamenvatting={<KlussenLijst regels={klusRegels(wp)}
              naar={(r) => (r.klus.planning_id ? klusPad(r.klus.planning_id, r.klus.datum, { van: "productie", week: weekStart, ...herkomst }) : null)} />} />
        )}
        {!regel && stukwerker && (bestek.isError || weekstaten.isError || codes.isError) && (
          <div className="md-groep p-4" role="alert">
            <p style={{ fontSize: 15, marginBottom: 12 }}>Je weekstaat kon niet worden geladen. Controleer je verbinding.</p>
            <button type="button" className="md-btn-sec w-full" onClick={() => { bestek.refetch(); weekstaten.refetch(); codes.refetch(); }}>Opnieuw proberen</button>
          </div>
        )}
        {!regel && stukwerker && bestek.data && weekstaten.data && codes.data && (opdrachtgeverIds.data ?? []).map((og) => {
          const eigen = bestek.data!.filter((r) => r.opdrachtgever_id === og);
          const planRegels = planning.data?.regels ?? [];
          const naam = planRegels.find((p) => p.opdrachtgever_id === og)?.opdrachtgever_naam ?? data?.opdrachtgevers[0] ?? "Opdrachtgever";
          const ws = weekstaten.data!.find((w) => w.opdrachtgever_id === og) ?? null;
          // Zolang kantoor geen bestekposten heeft gepland blijft alles zoals het was: doorgeven per type.
          if (!eigen.length && !ws) return null;
          return <BestekWeekstaat key={og} weekStart={weekStart} opdrachtgeverId={og} opdrachtgeverNaam={naam} regels={eigen} codes={codes.data!.filter((c) => c.opdrachtgever_id === og)}
            weekstaat={ws} planning={planRegels} zonderPosten={wp?.klussenTotaal ?? 0} herkomst={herkomst} />;
        })}
        {!fout && wp && !regel && <p style={{ fontSize: 13, lineHeight: 1.45, color: "#9DB8D6", padding: "0 4px" }}>Dit overzicht is alleen om te bekijken. Aantallen doorgeven of wijzigen doe je per klus: tik op een klus hierboven of open hem bij Planning.</p>}
        {!regel && (
          <Groep kop="Ook werk op uurbasis?">
            <Rij icon={Clock} titel="Uren en orders" meta={urenMeta} chevron onClick={() => navigate("/uren")}
              rechts={urenSignaal > 0 ? <span className="md-num inline-flex items-center justify-center" aria-hidden style={{ minWidth: 22, height: 22, padding: "0 6px", borderRadius: 9999, fontSize: 12, fontWeight: 500, background: "#F5B400", color: "#081C33" }}>{urenSignaal}</span> : undefined} />
          </Groep>
        )}
      </div>
    </MonteurShell>
  );
}
