import { Link, Navigate, useSearchParams } from "react-router-dom";
import { isValid, parseISO } from "date-fns";
import { ChevronLeft } from "lucide-react";
import { TerreVoltWatermerk, useDonkereOndergrond } from "@/components/monteur/MonteurShell";
import { WeekproductieDetail } from "@/components/stukwerk/WeekproductieDetail";
import { WeekKiezer, WeekproductieOverzicht, weekBereik } from "@/components/stukwerk/WeekproductieOverzicht";
import { useMijnStukwerkInstelling, useMijnWeekproductie } from "@/hooks/useWeekproductie";
import { STUK_TYPES, typeNaam, type StukType } from "@/lib/stukwerk/notitie";
import { vandaagNL, weekNummerVan, weekStartVan } from "@/lib/stukwerk/weekproductie";

const DATUM = /^\d{4}-\d{2}-\d{2}$/;
const terugKnop = { width: 48, height: 48, background: "#1A4675" } as const;

/** Leesoverzicht van het eigen stukwerk per werkweek. Alleen voor wie een actieve stukwerkinstelling heeft. */
export default function MijnWeekproductie() {
  const [params, setParams] = useSearchParams();
  useDonkereOndergrond();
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
    <div className="monteur-dark min-h-screen relative flex flex-col" style={{ minHeight: "100dvh" }}>
      <TerreVoltWatermerk />
      <header className="sticky top-0 z-30 flex items-center gap-3 px-4" style={{ background: "#0C2A4A", paddingTop: "env(safe-area-inset-top, 0px)", minHeight: 64 }}>
        {regel
          ? <button type="button" aria-label="Terug naar de week" className="inline-flex items-center justify-center rounded-xl shrink-0" style={terugKnop} onClick={() => zet({ type: null })}><ChevronLeft size={22} strokeWidth={2} /></button>
          : <Link to="/planning" aria-label="Terug naar planning" className="inline-flex items-center justify-center rounded-xl shrink-0" style={terugKnop}><ChevronLeft size={22} strokeWidth={2} /></Link>}
        <div className="min-w-0 py-2">
          <h1 style={{ fontSize: 22, fontWeight: 500 }}>{regel ? typeNaam(regel.type) : "Mijn weekproductie"}</h1>
          <p className="truncate md-num" style={{ fontSize: 13, color: "#C9DDF2" }}>{regel ? week : opdrachtgever}</p>
        </div>
      </header>
      <main className="relative z-10 flex-1 px-4 mx-auto w-full flex flex-col gap-3" style={{ maxWidth: 480, paddingBottom: "calc(24px + env(safe-area-inset-bottom, 0px))" }}>
        {!regel && <WeekKiezer weekStart={weekStart} thema="donker" onWeek={(w) => zet({ week: w, type: null })} />}
        {fout ? (
          <div className="md-groep p-4" role="alert">
            <p style={{ fontSize: 15, marginBottom: 12 }}>Je weekproductie kon niet worden geladen.</p>
            <button type="button" className="md-btn-sec w-full" onClick={() => { instelling.refetch(); refetch(); }}>Opnieuw proberen</button>
          </div>
        ) : !wp ? (
          <div className="md-groep" style={{ minHeight: 180 }} aria-busy="true" aria-label="Weekproductie laden" />
        ) : regel ? (
          <WeekproductieDetail regel={regel} thema="donker" metTitel={false} />
        ) : (
          <WeekproductieOverzicht wp={wp} thema="donker" onKies={(t) => zet({ type: t })} />
        )}
      </main>
    </div>
  );
}
