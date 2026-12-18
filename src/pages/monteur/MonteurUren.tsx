import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { addDays, addWeeks, format, getISOWeek, parseISO, startOfISOWeek } from "date-fns";
import { nl } from "date-fns/locale";
import { ChevronLeft, ChevronRight, Clock, CalendarX, CalendarClock, Send, CheckCircle2, XCircle, FileText, Palmtree, Thermometer, PencilLine, AlertTriangle, Package } from "lucide-react";
import { MonteurShell } from "@/components/monteur/MonteurShell";
import { Groep, Rij, Pil, type PilSoort } from "@/components/monteur/MonteurUI";
import { UrenBoekenSheet, geplandeUren } from "@/components/monteur/UrenBoekenSheet";
import { useMijnBoekingen, useMijnPlanning, useMijnVerlof } from "@/hooks/useMonteurData";
import { useNavBadges } from "@/hooks/useNavBadges";
import { useMijnStukwerk } from "@/hooks/useStukwerk";
import { dagStatus, fmtDuur, heeftNogTeBoekenKlussen, locatieVan, oudsteNietGeboekt, weekKop, type DagStatus, type MijnPlanningRegel } from "@/lib/monteurView";

const STATUS: Record<DagStatus, { icon: typeof Clock; woord: string; pil: PilSoort }> = {
  vandaag: { icon: Clock, woord: "Vandaag", pil: "vandaag" },
  niet_ingepland: { icon: CalendarX, woord: "Niet ingepland", pil: "neutraal" },
  gepland: { icon: CalendarClock, woord: "Gepland", pil: "gepland" },
  niet_geboekt: { icon: AlertTriangle, woord: "Niet geboekt", pil: "niet_geboekt" },
  concept: { icon: PencilLine, woord: "Concept", pil: "neutraal" },
  ingediend: { icon: Send, woord: "Ingediend", pil: "ingediend" },
  goedgekeurd: { icon: CheckCircle2, woord: "Goedgekeurd", pil: "goedgekeurd" },
  afgekeurd: { icon: XCircle, woord: "Afgekeurd", pil: "afgekeurd" },
  verlof: { icon: Palmtree, woord: "Verlof", pil: "neutraal" },
};

export default function MonteurUren() {
  const navigate = useNavigate();
  const { badges } = useNavBadges();
  const [params, setParams] = useSearchParams();
  const vandaag = format(new Date(), "yyyy-MM-dd");
  const weekStart = startOfISOWeek(parseISO(params.get("week") ?? vandaag));
  const vorigeStart = addWeeks(weekStart, -1);
  const terug = format(addDays(new Date(), -28), "yyyy-MM-dd");
  const van = [format(vorigeStart, "yyyy-MM-dd"), terug].sort()[0];
  const tot = [format(addDays(weekStart, 6), "yyyy-MM-dd"), vandaag].sort()[1];
  const { data: plan } = useMijnPlanning(van, tot);
  const { data: boekingen = [] } = useMijnBoekingen(van, tot);
  const { data: verlof = [] } = useMijnVerlof(van, tot);
  const [sheet, setSheet] = useState<{ regels: MijnPlanningRegel[]; datum: string } | null>(null);
  // Stukwerkdagen tellen niet als uren: niet bij gepland, niet bij "niet geboekt".
  const { data: stukwerk = [], isError: stukFout, isLoading: stukLaden } = useMijnStukwerk(van, tot);
  const stukIds = new Set(stukwerk.map((s) => s.planning_id));
  const alleRegels = plan?.regels ?? [];
  const regels = stukFout || stukLaden ? [] : alleRegels.filter((r) => !stukIds.has(r.id));
  const stukOp = (d: string) => alleRegels.filter((r) => r.datum === d && stukIds.has(r.id));
  const regelsOp = (d: string) => regels.filter((r) => r.datum === d);
  const vergeten = oudsteNietGeboekt(regels.map((r) => r.datum), vandaag, boekingen, regels);
  const openBoeken = (d: string) => { const rs = regelsOp(d); if (rs.length) setSheet({ regels: rs, datum: d }); };

  // Kop per week: alleen "Deze week" en "Vorige week" als dat echt zo is, anders het weeknummer.
  const week = (start: Date) => Array.from({ length: 5 }, (_, i) => format(addDays(start, i), "yyyy-MM-dd"));
  const deze = week(weekStart);
  const gepland = deze.reduce((s, d) => s + regelsOp(d).reduce((a, r) => a + geplandeUren(r), 0), 0);
  const geboekt = boekingen.filter((b) => deze.includes(b.datum) && b.status !== "afgekeurd").reduce((s, b) => s + b.uren, 0);
  const pct = gepland > 0 ? Math.min(100, (geboekt / gepland) * 100) : 0;

  const DagRij = ({ d }: { d: string }) => {
    const rs = regelsOp(d);
    const bs = boekingen.filter((b) => b.datum === d);
    const stuk = stukOp(d);
    if (stuk.length > 0 && rs.length === 0 && bs.length === 0) {
      return <Rij icon={Package} titel={<span className="capitalize md-num">{format(parseISO(d), "EEEEEE d MMM", { locale: nl })}</span>}
        meta={`${stuk[0].opdrachtgever_naam ?? "Stukwerk"} · aantallen via Planning`} rechts={<Pil soort="neutraal" icon={Package}>Stukwerk</Pil>} onClick={() => navigate(`/planning?dag=${d}`)} />;
    }
    const st = dagStatus(d, vandaag, rs.length > 0, bs, verlof.some((v) => d >= v.datum_van && d <= v.datum_tot));
    const cfg = STATUS[st];
    const uren = bs.filter((b) => b.status !== "afgekeurd").reduce((s, b) => s + b.uren, 0);
    const reden = bs.find((b) => b.status === "afgekeurd")?.afkeur_reden;
    const nogTeBoeken = heeftNogTeBoekenKlussen(rs, bs);
    const klikbaar = (st === "afgekeurd" || st === "niet_geboekt" || st === "vandaag" || st === "ingediend"
      || ((st === "goedgekeurd" || st === "concept") && nogTeBoeken)) && rs.length > 0;
    const plek = rs[0] ? (locatieVan(rs[0]) ?? rs[0].project_naam) : undefined;
    const meta = st === "afgekeurd" ? `${reden || "Geen reden opgegeven"} · tik om opnieuw in te dienen` : plek && stuk.length > 0 ? `${plek} · ook stukwerk` : plek;
    return <Rij icon={cfg.icon} iconKleur={st === "goedgekeurd" ? "#7BD99A" : st === "afgekeurd" ? "#FF9C9C" : st === "niet_geboekt" ? "#F5B400" : "#C9DDF2"}
      titel={<span className="capitalize md-num">{format(parseISO(d), "EEEEEE d MMM", { locale: nl })}</span>} meta={meta}
      rechts={<Pil soort={cfg.pil} icon={cfg.icon}>{cfg.woord}{uren > 0 && (st === "goedgekeurd" || st === "ingediend") ? ` · ${fmtDuur(uren * 60)}` : ""}</Pil>}
      onClick={klikbaar ? () => openBoeken(d) : undefined} />;
  };

  return (
    <MonteurShell titel="Uren">
      <div className="flex items-center justify-between mb-3">
        <button type="button" className="md-icon-btn" aria-label="Vorige week" onClick={() => setParams({ week: format(addWeeks(weekStart, -1), "yyyy-MM-dd") }, { replace: true })}><ChevronLeft size={24} strokeWidth={2} /></button>
        <h2 className="md-num" style={{ fontSize: 17, fontWeight: 500 }}>Week {getISOWeek(weekStart)} · {format(weekStart, "d")} – {format(addDays(weekStart, 4), "d MMM", { locale: nl })}</h2>
        <button type="button" className="md-icon-btn" aria-label="Volgende week" onClick={() => setParams({ week: format(addWeeks(weekStart, 1), "yyyy-MM-dd") }, { replace: true })}><ChevronRight size={24} strokeWidth={2} /></button>
      </div>

      <div className="md-groep p-4">
        <p className="md-num"><span style={{ fontSize: 28, fontWeight: 500 }}>{fmtDuur(geboekt * 60)}</span> <span style={{ fontSize: 15, color: "#9DB8D6" }}>van {fmtDuur(gepland * 60)} gepland</span></p>
        <div className="mt-3 rounded-full overflow-hidden" style={{ height: 8, background: "#1A4675" }} role="progressbar" aria-label="Geboekte uren van de geplande uren" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
          <div style={{ width: `${pct}%`, height: "100%", background: "#18A84A" }} />
        </div>
      </div>

      {vergeten && (() => { const r = regelsOp(vergeten)[0]; return (
        <div className="flex items-center gap-3 rounded-2xl px-4 mt-3" style={{ minHeight: 64, background: "rgba(245,180,0,0.12)", border: "1px solid rgba(245,180,0,0.45)" }}>
          <AlertTriangle size={20} strokeWidth={2} color="#F5B400" />
          <span className="flex-1 min-w-0">
            <span className="block capitalize" style={{ fontSize: 15, fontWeight: 500 }}>{format(parseISO(vergeten), "EEE d MMM", { locale: nl })}: uren nog boeken</span>
            <span className="block truncate" style={{ fontSize: 13, color: "#C9DDF2" }}>{locatieVan(r) ?? r.project_naam}</span>
          </span>
          <button type="button" className="md-btn-primair shrink-0" style={{ minHeight: 48 }} aria-label={`Uren boeken voor ${format(parseISO(vergeten), "EEEE d MMMM", { locale: nl })}`} onClick={() => openBoeken(vergeten)}>Boeken</button>
        </div>
      ); })()}

      {stukFout && <div className="md-groep p-4 mt-3" style={{ fontSize: 15, color: "#C9DDF2" }}>Het stukwerk in je planning kon niet worden geladen. Daarom zie je nu geen geplande uren. Probeer het later opnieuw.</div>}

      <Groep kop={weekKop(format(weekStart, "yyyy-MM-dd"), vandaag)}>{deze.map((d) => <DagRij key={d} d={d} />)}</Groep>
      <Groep kop={weekKop(format(vorigeStart, "yyyy-MM-dd"), vandaag)}>{week(vorigeStart).map((d) => <DagRij key={d} d={d} />)}</Groep>
      <Groep kop="Meer">
        <Rij icon={FileText} titel="Mijn orders" chevron onClick={() => navigate("/mijn-orders")}
          rechts={badges.nieuweOrders > 0 ? <span className="md-num rounded-full px-2" style={{ background: "#F5B400", color: "#081C33", fontSize: 13, fontWeight: 500 }}>{badges.nieuweOrders}</span> : undefined} />
        <Rij icon={Palmtree} titel="Vrij aanvragen" chevron onClick={() => navigate("/verlof-aanvragen")} />
        <Rij icon={Thermometer} titel="Ziek melden" chevron onClick={() => navigate("/ziek-melden")} />
      </Groep>

      <UrenBoekenSheet open={!!sheet} onClose={() => setSheet(null)} regels={sheet?.regels ?? []}
        dagRegels={sheet ? regelsOp(sheet.datum) : []} dagBoekingen={sheet ? boekingen.filter((b) => b.datum === sheet.datum) : []} />
    </MonteurShell>
  );
}
