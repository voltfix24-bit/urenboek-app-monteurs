import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { addDays, addWeeks, format, getISOWeek, parseISO, startOfISOWeek } from "date-fns";
import { nl } from "date-fns/locale";
import { ChevronLeft, ChevronRight, Clock, CalendarX, CalendarClock, Hourglass, CheckCircle2, XCircle, FileText, Palmtree, Thermometer, PencilLine, AlertTriangle } from "lucide-react";
import { MonteurShell } from "@/components/monteur/MonteurShell";
import { UrenBoekenSheet, geplandeUren } from "@/components/monteur/UrenBoekenSheet";
import { useMijnBoekingen, useMijnPlanning, useMijnVerlof } from "@/hooks/useMonteurData";
import { useNavBadges } from "@/hooks/useNavBadges";
import { dagStatus, fmtDuur, groepeerPerLocatie, locatieVan, oudsteNietGeboekt, type DagStatus, type MijnPlanningRegel } from "@/lib/monteurView";

const STATUS: Record<DagStatus, { icon: typeof Clock; woord: string; kleur: string }> = {
  vandaag: { icon: Clock, woord: "Boek na dienst", kleur: "#fff" },
  niet_ingepland: { icon: CalendarX, woord: "Niet ingepland", kleur: "#6F8DB0" },
  gepland: { icon: CalendarClock, woord: "Gepland", kleur: "#C9DDF2" },
  niet_geboekt: { icon: AlertTriangle, woord: "Niet geboekt", kleur: "#F5B400" },
  concept: { icon: PencilLine, woord: "Nog niet ingediend", kleur: "#C9DDF2" },
  ingediend: { icon: Hourglass, woord: "Ingediend", kleur: "#C9DDF2" },
  goedgekeurd: { icon: CheckCircle2, woord: "Goedgekeurd", kleur: "#18A84A" },
  afgekeurd: { icon: XCircle, woord: "Afgekeurd", kleur: "#F07070" },
  verlof: { icon: Palmtree, woord: "Verlof", kleur: "#C9DDF2" },
};

export default function MonteurUren() {
  const navigate = useNavigate();
  const { badges } = useNavBadges();
  const [params, setParams] = useSearchParams();
  const vandaag = format(new Date(), "yyyy-MM-dd");
  const weekStart = startOfISOWeek(parseISO(params.get("week") ?? vandaag));
  const vorigeStart = addWeeks(weekStart, -1);
  const van = format(vorigeStart, "yyyy-MM-dd");
  const tot = format(addDays(weekStart, 6), "yyyy-MM-dd");
  // Voor "vergeten te boeken" kijken we 4 weken terug.
  const terug = format(addDays(new Date(), -28), "yyyy-MM-dd");
  const { data: plan } = useMijnPlanning(van < terug ? van : terug, tot > vandaag ? tot : vandaag);
  const { data: boekingen = [] } = useMijnBoekingen(van < terug ? van : terug, tot > vandaag ? tot : vandaag);
  const { data: verlof = [] } = useMijnVerlof(van, tot);
  const [sheet, setSheet] = useState<{ regels: MijnPlanningRegel[]; datum: string } | null>(null);
  const regels = plan?.regels ?? [];
  const regelsOp = (d: string) => regels.filter((r) => r.datum === d);
  const vergeten = oudsteNietGeboekt(regels.map((r) => r.datum), vandaag, boekingen);

  const openBoeken = (d: string) => {
    const g = groepeerPerLocatie(regelsOp(d));
    if (g.length) setSheet({ regels: g[0].regels, datum: d });
  };

  const week = (start: Date) => Array.from({ length: 5 }, (_, i) => format(addDays(start, i), "yyyy-MM-dd"));
  const deze = week(weekStart);
  const gepland = deze.reduce((s, d) => s + regelsOp(d).reduce((a, r) => a + geplandeUren(r), 0), 0);
  const geboekt = boekingen.filter((b) => deze.includes(b.datum) && b.status !== "afgekeurd").reduce((s, b) => s + b.uren, 0);

  const Regel = ({ d }: { d: string }) => {
    const rs = regelsOp(d);
    const bs = boekingen.filter((b) => b.datum === d);
    const st = dagStatus(d, vandaag, rs.length > 0, bs, verlof.some((v) => d >= v.datum_van && d <= v.datum_tot));
    const cfg = STATUS[st];
    const uren = bs.filter((b) => b.status !== "afgekeurd").reduce((s, b) => s + b.uren, 0);
    const reden = bs.find((b) => b.status === "afgekeurd")?.afkeur_reden;
    const klikbaar = (st === "afgekeurd" || st === "niet_geboekt" || st === "vandaag") && rs.length > 0;
    const inhoud = (
      <>
        <span className="capitalize md-num" style={{ width: 64, fontSize: 15, color: "#C9DDF2" }}>{format(parseISO(d), "EEE d", { locale: nl })}</span>
        <span className="flex-1 min-w-0">
          <span className="flex items-center gap-2" style={{ fontSize: 15, color: cfg.kleur }}><cfg.icon size={18} aria-hidden />{cfg.woord}{st === "goedgekeurd" && <span className="md-num" style={{ color: "#fff" }}>{fmtDuur(uren * 60)}</span>}</span>
          {st === "afgekeurd" && <span className="block truncate" style={{ fontSize: 13, color: "#9DB8D6" }}>{reden || "Geen reden"} · tik om te corrigeren</span>}
          {rs[0] && st !== "afgekeurd" && <span className="block truncate" style={{ fontSize: 13, color: "#9DB8D6" }}>{locatieVan(rs[0]) ?? rs[0].project_naam}</span>}
        </span>
        {(st === "ingediend" || st === "concept") && <span className="md-num" style={{ fontSize: 15 }}>{fmtDuur(uren * 60)}</span>}
      </>
    );
    return klikbaar ? (
      <button type="button" className="w-full flex items-center gap-2 text-left py-2" style={{ minHeight: 56, borderBottom: "1px solid #1F4A75" }} onClick={() => openBoeken(d)}>{inhoud}</button>
    ) : <div className="flex items-center gap-2 py-2" style={{ minHeight: 56, borderBottom: "1px solid #1F4A75" }}>{inhoud}</div>;
  };

  return (
    <MonteurShell titel="Uren">
      <div className="flex items-center justify-between mb-3">
        <button type="button" className="md-icon-btn" aria-label="Vorige week" onClick={() => setParams({ week: format(addWeeks(weekStart, -1), "yyyy-MM-dd") }, { replace: true })}><ChevronLeft size={24} /></button>
        <h2 className="md-num" style={{ fontSize: 17, fontWeight: 500 }}>Week {getISOWeek(weekStart)} · {format(weekStart, "d")} – {format(addDays(weekStart, 4), "d MMM", { locale: nl })}</h2>
        <button type="button" className="md-icon-btn" aria-label="Volgende week" onClick={() => setParams({ week: format(addWeeks(weekStart, 1), "yyyy-MM-dd") }, { replace: true })}><ChevronRight size={24} /></button>
      </div>

      {vergeten && (() => { const r = regelsOp(vergeten)[0]; return (
        <div className="md-geel rounded-2xl p-4 mb-3 flex items-center justify-between gap-3">
          <span style={{ fontSize: 15, fontWeight: 500 }}><span className="capitalize">{format(parseISO(vergeten), "EEE d MMM", { locale: nl })}</span> niet geboekt · {locatieVan(r) ?? r.project_naam}</span>
          <button type="button" className="rounded-xl px-4 shrink-0" style={{ minHeight: 48, background: "#081C33", color: "#fff", fontWeight: 500 }} onClick={() => openBoeken(vergeten)}>Boek nu</button>
        </div>
      ); })()}

      <div className="grid grid-cols-2 gap-3 mb-3">
        <div className="md-card p-4"><p style={{ fontSize: 13, color: "#9DB8D6" }}>Gepland</p><p className="md-num" style={{ fontSize: 26, fontWeight: 500 }}>{fmtDuur(gepland * 60)}</p></div>
        <div className="md-card p-4"><p style={{ fontSize: 13, color: "#9DB8D6" }}>Geboekt</p><p className="md-num" style={{ fontSize: 26, fontWeight: 500 }}>{fmtDuur(geboekt * 60)}</p></div>
      </div>

      <section className="md-card px-4 mb-3">{deze.map((d) => <Regel key={d} d={d} />)}</section>
      <h3 style={{ fontSize: 14, color: "#9DB8D6", margin: "16px 0 6px" }}>Vorige week</h3>
      <section className="md-card px-4 mb-3">{week(vorigeStart).map((d) => <Regel key={d} d={d} />)}</section>

      <button type="button" className="md-card w-full flex items-center justify-between px-4 mb-3" style={{ minHeight: 56 }} onClick={() => navigate("/mijn-orders")}>
        <span className="flex items-center gap-2" style={{ fontSize: 16 }}><FileText size={20} /> Mijn orders</span>
        {badges.nieuweOrders > 0 && <span className="md-geel md-num rounded-full px-2.5" style={{ fontSize: 13, fontWeight: 500 }}>{badges.nieuweOrders}</span>}
      </button>
      <div className="grid grid-cols-2 gap-3">
        <button type="button" className="md-btn-sec" onClick={() => navigate("/verlof-aanvragen")}><Palmtree size={18} /> Verlof aanvragen</button>
        <button type="button" className="md-btn-sec" onClick={() => navigate("/ziek-melden")}><Thermometer size={18} /> Ziek melden</button>
      </div>

      <UrenBoekenSheet open={!!sheet} onClose={() => setSheet(null)} regels={sheet?.regels ?? []}
        dagRegels={sheet ? regelsOp(sheet.datum) : []} dagBoekingen={sheet ? boekingen.filter((b) => b.datum === sheet.datum) : []} />
    </MonteurShell>
  );
}
