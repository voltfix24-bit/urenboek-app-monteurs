import { Link } from "react-router-dom";
import { BarChart3, ChevronRight } from "lucide-react";
import { useMijnStukwerkInstelling, useMijnWeekproductie } from "@/hooks/useWeekproductie";
import { vandaagNL, weekNummerVan } from "@/lib/stukwerk/weekproductie";
import { productiePad, weekVoorPlanning, type PlanningContext } from "@/lib/monteurNavigatie";

/**
 * Knop bij de planning, alleen voor wie op stukwerk werkt.
 * Toont de werkweek van de gekozen dag (of van de getoonde maand) en neemt dag en maand mee, zodat je er weer op terugkomt.
 */
export function WeekproductieKnop({ dag = null, maand = null }: Partial<PlanningContext>) {
  const instelling = useMijnStukwerkInstelling();
  const week = weekVoorPlanning({ dag, maand }, vandaagNL());
  const { weekproductie: wp, isError } = useMijnWeekproductie(week, instelling.data === true);
  if (instelling.data !== true) return null;
  const stand = wp
    ? wp.klussenTotaal ? `${wp.klussenDoorgegeven} van ${wp.klussenTotaal} ${wp.klussenTotaal === 1 ? "klus" : "klussen"} doorgegeven` : "geen klussen gepland"
    : isError ? "kon niet worden geladen" : "laden…";
  return (
    <Link to={productiePad({ week, dag, maand })} className="md-groep flex items-center gap-3 mb-3" style={{ padding: 14, border: "1px solid #2E2A6B", minHeight: 68 }}>
      <span className="inline-flex items-center justify-center shrink-0" style={{ width: 40, height: 40, borderRadius: 12, background: "#2E2A6B" }}><BarChart3 size={20} strokeWidth={2} color="#C9C4FF" aria-hidden /></span>
      <span className="flex-1 min-w-0">
        <span className="block" style={{ fontSize: 17, fontWeight: 500 }}>Mijn weekproductie</span>
        <span className="block md-num" style={{ fontSize: 13, color: "#C9DDF2", marginTop: 2 }}>Week {weekNummerVan(week)} · {stand}</span>
      </span>
      <ChevronRight size={18} strokeWidth={2} color="#9DB8D6" aria-hidden />
    </Link>
  );
}
