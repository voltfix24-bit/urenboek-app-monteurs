import { Navigate, useSearchParams } from "react-router-dom";
import { isValid, parseISO } from "date-fns";
import { MonteurShell } from "@/components/monteur/MonteurShell";
import { WeekproductieDetail } from "@/components/stukwerk/WeekproductieDetail";
import { WeekKiezer, WeekproductieOverzicht, weekBereik } from "@/components/stukwerk/WeekproductieOverzicht";
import { useMijnStukwerkInstelling, useMijnWeekproductie } from "@/hooks/useWeekproductie";
import { STUK_TYPES, typeNaam, type StukType } from "@/lib/stukwerk/notitie";
import { vandaagNL, weekNummerVan, weekStartVan } from "@/lib/stukwerk/weekproductie";

const DATUM = /^\d{4}-\d{2}-\d{2}$/;

/** Leesoverzicht van het eigen stukwerk per werkweek. Alleen voor wie een actieve stukwerkinstelling heeft. */
export default function MijnWeekproductie() {
  const [params, setParams] = useSearchParams();
  const ruw = params.get("week");
  const weekStart = weekStartVan(ruw && DATUM.test(ruw) && isValid(parseISO(ruw)) ? ruw : vandaagNL());
  const instelling = useMijnStukwerkInstelling();
  const { weekproductie: wp, data, isError, refetch } = useMijnWeekproductie(weekStart, instelling.data === true);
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

  return (
    <MonteurShell titel={regel ? typeNaam(regel.type) : "Mijn weekproductie"} sub={<span className="md-num">{regel ? week : opdrachtgever}</span>}
      terug={regel ? () => zet({ type: null }) : "/planning"} terugLabel={regel ? "Terug naar de week" : "Terug naar planning"}>
      <div className="flex flex-col gap-3">
        {!regel && <WeekKiezer weekStart={weekStart} thema="donker" onWeek={(w) => zet({ week: w, type: null })} />}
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
          <WeekproductieOverzicht wp={wp} thema="donker" onKies={(t) => zet({ type: t })} />
        )}
        {!fout && wp && !regel && <p style={{ fontSize: 13, lineHeight: 1.45, color: "#9DB8D6", padding: "0 4px" }}>Dit overzicht is alleen om te bekijken. Aantallen doorgeven of wijzigen doe je per klus bij Planning.</p>}
      </div>
    </MonteurShell>
  );
}
