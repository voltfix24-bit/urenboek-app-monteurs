import { useState } from "react";
import { Link } from "react-router-dom";
import { format, parseISO } from "date-fns";
import { nl } from "date-fns/locale";
import { ChevronRight, Download, FileSpreadsheet, FileText } from "lucide-react";
import { toast } from "sonner";
import { BevestigBlad, Pil, type PilSoort } from "@/components/monteur/MonteurUI";
import { laadMijnBedragen, laadMijnStukwerkOrders, useBestekMonteurActies, useMijnBedragen, useMijnPrijslijst, useMijnPrijsstatus, useMijnStukwerkOrders, type MijnOrder } from "@/hooks/useBestek";
import { useProfile } from "@/hooks/useProfile";
import { foutTekst } from "@/lib/foutmelding";
import { klusPad, type PlanningContext } from "@/lib/monteurNavigatie";
import type { MijnPlanningRegel } from "@/lib/monteurView";
import { aantalTekst, eenheidTekst, maakExport, orderExport, weekLabel, weekVoortgang, type Bestekcode, type BestekRegel, type ExportBron, type Weekstaat } from "@/lib/stukwerk/bestek";
import { exportExcel, exportPdf } from "@/lib/stukwerk/bestekExport";
import { weekEindVan } from "@/lib/stukwerk/weekproductie";

const euro = (n: number) => new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR" }).format(n);
const dag = (d: string) => format(parseISO(d), "EEE d MMM", { locale: nl });
const STATUS: Record<string, { woord: string; pil: PilSoort }> = {
  open: { woord: "Nog niet ingediend", pil: "vandaag" }, ingediend: { woord: "Ingediend", pil: "goedgekeurd" },
  goedgekeurd: { woord: "Goedgekeurd", pil: "goedgekeurd" }, teruggezet: { woord: "Teruggezet", pil: "niet_geboekt" },
};
const REGEL_WOORD: Record<string, string> = { gepland: "nog invullen", ingevuld: "ingevuld", goedgekeurd: "akkoord kantoor", afgewezen: "afgewezen" };

/**
 * De eigen weekstaat (ISO-week, ma t/m zo) voor één opdrachtgever: posten per dag, voortgang, zelf indienen en downloads.
 * Bedragen staan er alleen in als de server ze nu vrijgeeft; bij elke download wordt dat opnieuw gevraagd.
 */
export function BestekWeekstaat({ weekStart, opdrachtgeverId, opdrachtgeverNaam, regels, codes, weekstaat, planning, zonderPosten, herkomst }: {
  weekStart: string; opdrachtgeverId: string; opdrachtgeverNaam: string; regels: BestekRegel[]; codes: Bestekcode[]; weekstaat: Weekstaat | null;
  planning: MijnPlanningRegel[]; /** Stukwerkklussen in deze week waar kantoor nog geen bestekposten bij heeft gezet. */ zonderPosten: number; herkomst: Partial<PlanningContext>;
}) {
  const { profile } = useProfile();
  const weekEind = weekEindVan(weekStart);
  const perCode = new Map(codes.map((c) => [c.code, c]));
  const perPlanning = new Map(planning.map((p) => [p.id, p]));
  const voortgang = weekVoortgang(regels, weekstaat);
  const { indienen } = useBestekMonteurActies();
  const prijsstatus = useMijnPrijsstatus();
  const vrij = (prijsstatus.data ?? []).includes(opdrachtgeverId);
  const bedragen = useMijnBedragen(weekStart, weekEind, vrij);
  const orders = useMijnStukwerkOrders(vrij);
  const [toonPrijzen, setToonPrijzen] = useState(false);
  // Pas opgevraagd als de monteur de lijst opent, en alleen zolang de server de prijzen nu vrijgeeft.
  const prijslijst = useMijnPrijslijst(vrij && toonPrijzen);
  const prijzen = vrij && toonPrijzen ? (prijslijst.data ?? []).filter((p) => p.opdrachtgever_id === opdrachtgeverId) : [];
  const [bevestig, setBevestig] = useState(false);
  const [bezig, setBezig] = useState<string | null>(null);
  const status = STATUS[weekstaat?.status ?? "open"];
  const dagen = [...new Set(regels.map((r) => r.datum))].sort();
  // Alleen de posten van deze opdrachtgever; een post zonder tarief telt niet als nul mee maar wordt genoemd.
  const eigenIds = new Set(regels.map((r) => r.id));
  const eigenBedragen = vrij ? (bedragen.data ?? []).filter((b) => eigenIds.has(b.regel_id)) : [];
  const verdiend = vrij && bedragen.data ? eigenBedragen.reduce((s, b) => s + (b.bedrag ?? 0), 0) : null;
  const zonderTarief = vrij && bedragen.data ? regels.filter((r) => r.uitgevoerd !== null && eigenBedragen.find((b) => b.regel_id === r.id)?.tarief == null).length : 0;
  const weekOrders = (vrij ? orders.data ?? [] : []).filter((o) => o.week_start === weekStart);

  const bron = (): ExportBron[] => regels.map((r) => {
    const p = r.planning_id ? perPlanning.get(r.planning_id) : undefined, c = perCode.get(r.code);
    return { regel: r, project: p ? `${p.project_nummer} ${p.project_naam}`.trim() : "", omschrijving: c?.omschrijving ?? r.code, eenheid: c?.eenheid ?? "stuk" };
  });
  const kop = () => ({
    titel: `Weekstaat stukwerk ${weekLabel(weekStart)}`,
    regels: [`Monteur: ${profile?.full_name ?? ""}`, `Opdrachtgever: ${opdrachtgeverNaam}`, `Periode: ${dag(weekStart)} t/m ${dag(weekEind)} · Status: ${status.woord.toLowerCase()}`],
  });
  const download = async (soort: "pdf" | "excel") => {
    setBezig(soort);
    try {
      // Bij elke download opnieuw: de server geeft alleen bedragen terug als de vrijgave nu nog geldt.
      const nu = (await laadMijnBedragen(weekStart, weekEind)).filter((b) => eigenIds.has(b.regel_id));
      const doc = maakExport(kop(), bron(), nu.some((b) => b.tarief != null) ? nu : null);
      await (soort === "pdf" ? exportPdf(doc) : exportExcel(doc));
    } catch (e) { toast.error(foutTekst(e, "Het bestand kon niet worden gemaakt. Probeer het opnieuw.")); }
    finally { setBezig(null); }
  };
  const orderPdf = async (o: MijnOrder) => {
    setBezig(o.id);
    try {
      const vers = (await laadMijnStukwerkOrders()).find((x) => x.id === o.id);
      if (!vers) { toast.error("Deze order is niet meer beschikbaar."); orders.refetch(); return; }
      await exportPdf(orderExport({ titel: `Inkooporder ${vers.nummer}`, regels: [`Monteur: ${profile?.full_name ?? ""}`, `Opdrachtgever: ${opdrachtgeverNaam}`, weekLabel(vers.week_start)] }, vers.regels));
    } catch (e) { toast.error(foutTekst(e, "De order kon niet worden gedownload.")); }
    finally { setBezig(null); }
  };

  return (
    <section className="flex flex-col gap-3" aria-label={`Weekstaat ${opdrachtgeverNaam}`}>
      <div className="md-groep p-4 flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <h3 className="flex-1" style={{ fontSize: 17, fontWeight: 500 }}>Weekstaat · {opdrachtgeverNaam}</h3>
          <Pil soort={status.pil}>{status.woord}</Pil>
        </div>
        {regels.length === 0 ? <p style={{ fontSize: 15, color: "#C9DDF2" }}>Er staan deze week geen bestekposten.</p> : <>
          <div role="progressbar" aria-label="Posten ingevuld" aria-valuemin={0} aria-valuemax={voortgang.posten} aria-valuenow={voortgang.ingevuld} style={{ height: 6, borderRadius: 3, background: "#0C2A4A", overflow: "hidden" }}>
            <div style={{ width: `${voortgang.posten ? Math.round((voortgang.ingevuld / voortgang.posten) * 100) : 0}%`, height: "100%", background: "#18A84A" }} />
          </div>
          <p className="md-num" style={{ fontSize: 14, color: "#C9DDF2" }}>{voortgang.ingevuld} van {voortgang.posten} posten ingevuld · {voortgang.klussenKlaar} van {voortgang.klussen} {voortgang.klussen === 1 ? "klus" : "klussen"} · {voortgang.beoordeeld} beoordeeld door kantoor</p>
        </>}
        {weekstaat?.status === "teruggezet" && weekstaat.toelichting && <p style={{ fontSize: 14, color: "#F5B400" }}>Teruggezet door kantoor: {weekstaat.toelichting}</p>}
        {zonderPosten > 0 && <p role="note" style={{ fontSize: 14, lineHeight: 1.45, color: "#F5E3A6" }}>Bij {zonderPosten} {zonderPosten === 1 ? "klus staan" : "klussen staan"} nog geen bestekposten. Kantoor moet die eerst specificeren; ze staan niet op deze weekstaat.</p>}
        {verdiend !== null && <p className="md-num" style={{ fontSize: 15 }}>Verdiensten deze week volgens je eigen stukprijzen: <strong>{euro(Math.round(verdiend * 100) / 100)}</strong><span style={{ color: "#9DB8D6", fontSize: 13 }}> · definitief na akkoord van kantoor</span></p>}
        {zonderTarief > 0 && <p role="note" style={{ fontSize: 13, color: "#F5E3A6" }}>{zonderTarief} {zonderTarief === 1 ? "post heeft" : "posten hebben"} nog geen tarief en {zonderTarief === 1 ? "telt" : "tellen"} niet mee in dit bedrag. Vraag het na bij kantoor.</p>}
        {!weekstaat || weekstaat.status === "teruggezet" ? (
          <>
            <button type="button" className="md-btn-primair w-full mt-1" disabled={!voortgang.kanIndienen || indienen.isPending} onClick={() => setBevestig(true)}>Weekstaat indienen</button>
            {!voortgang.kanIndienen && regels.length > 0 && <p style={{ fontSize: 13, color: "#9DB8D6" }}>{voortgang.reden}</p>}
          </>
        ) : <p style={{ fontSize: 13, color: "#9DB8D6" }}>{weekstaat.status === "goedgekeurd" ? "Kantoor heeft je weekstaat goedgekeurd." : `Ingediend op ${format(parseISO(weekstaat.ingediend_op), "d MMM, HH:mm", { locale: nl })}. Kantoor beoordeelt de posten.`}</p>}
      </div>

      {dagen.map((d) => (
        <div key={d} className="md-groep" style={{ overflow: "hidden" }}>
          <p className="capitalize md-num" style={{ fontSize: 13, color: "#9DB8D6", padding: "12px 14px 4px" }}>{dag(d)}</p>
          <ul>
            {regels.filter((r) => r.datum === d).map((r) => {
              const c = perCode.get(r.code), n = r.uitgevoerd ?? r.gepland ?? 0;
              const b = eigenBedragen.find((x) => x.regel_id === r.id);
              const inhoud = (
                <>
                  <span className="flex-1 min-w-0 flex flex-col" style={{ gap: 2 }}>
                    <span style={{ fontSize: 15, overflowWrap: "anywhere" }}><span className="md-num" style={{ fontSize: 12, color: "#9DB8D6", marginRight: 6 }}>{r.code}</span>{c?.omschrijving ?? "Bestekpost"}</span>
                    <span className="md-num" style={{ fontSize: 13, color: "#C9DDF2" }}>
                      {r.uitgevoerd === null ? `gepland ${aantalTekst(r.gepland ?? 0)}` : r.gepland !== null && r.gepland !== r.uitgevoerd ? `${aantalTekst(r.uitgevoerd)} van ${aantalTekst(r.gepland)}` : aantalTekst(r.uitgevoerd)} {eenheidTekst(c?.eenheid ?? "stuk", n)} · {REGEL_WOORD[r.status]}{r.gepland === null ? " · extra post" : ""}
                      {b?.bedrag != null ? ` · ${euro(b.bedrag)}` : ""}
                    </span>
                    {r.locatie && <span style={{ fontSize: 13, color: "#9DB8D6", overflowWrap: "anywhere" }}>{r.locatie}</span>}
                  </span>
                  {r.planning_id && <ChevronRight size={18} color="#9DB8D6" className="shrink-0" aria-hidden />}
                </>
              );
              const stijl = { padding: "10px 14px", minHeight: 56, borderTop: "1px solid #1C4570" } as const;
              return <li key={r.id}>{r.planning_id
                ? <Link to={klusPad(r.planning_id, r.datum, { van: "productie", week: weekStart, ...herkomst })} className="flex items-center gap-2" style={stijl}>{inhoud}</Link>
                : <div className="flex items-center gap-2" style={stijl}>{inhoud}</div>}</li>;
            })}
          </ul>
        </div>
      ))}

      {regels.length > 0 && (
        <div className="md-groep p-4 flex flex-col gap-2">
          <p style={{ fontSize: 13, color: "#9DB8D6" }}>Download je eigen weekstaat{vrij ? ", met je eigen stukprijzen" : ", zonder bedragen"}</p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className="md-btn-sec" disabled={bezig !== null} onClick={() => download("pdf")}><FileText size={18} aria-hidden /> {bezig === "pdf" ? "Bezig…" : "PDF"}</button>
            <button type="button" className="md-btn-sec" disabled={bezig !== null} onClick={() => download("excel")}><FileSpreadsheet size={18} aria-hidden /> {bezig === "excel" ? "Bezig…" : "Excel"}</button>
          </div>
        </div>
      )}

      {weekOrders.map((o) => (
        <div key={o.id} className="md-groep p-4 flex items-center gap-3">
          <span className="flex-1 min-w-0">
            <span className="block md-num" style={{ fontSize: 15, fontWeight: 500 }}>Inkooporder {o.nummer}</span>
            <span className="block md-num" style={{ fontSize: 13, color: "#C9DDF2" }}>{euro(o.regels.reduce((s, r) => s + r.bedrag, 0))} · {o.regels.length} {o.regels.length === 1 ? "post" : "posten"}</span>
          </span>
          <button type="button" className="md-btn-sec" style={{ padding: "0 14px" }} disabled={bezig !== null} onClick={() => orderPdf(o)} aria-label={`Inkooporder ${o.nummer} downloaden`}><Download size={18} aria-hidden /> PDF</button>
        </div>
      ))}

      {vrij && (
        <div className="md-groep" style={{ overflow: "hidden" }}>
          <button type="button" className="w-full flex items-center gap-2 text-left" style={{ padding: "14px", minHeight: 56 }} aria-expanded={toonPrijzen} onClick={() => setToonPrijzen((v) => !v)}>
            <span className="flex-1" style={{ fontSize: 15, fontWeight: 500 }}>Mijn stukprijzen</span>
            <span style={{ fontSize: 13, color: "#9DB8D6" }}>{toonPrijzen ? "Verbergen" : "Tonen"}</span>
          </button>
          {toonPrijzen && (prijslijst.isError
            ? <p role="alert" style={{ fontSize: 14, color: "#F5B400", padding: "0 14px 14px" }}>Je prijslijst kon niet worden geladen. Probeer het opnieuw.</p>
            : !prijslijst.data ? <p style={{ fontSize: 14, color: "#9DB8D6", padding: "0 14px 14px" }}>Laden…</p>
            : prijzen.length === 0 ? <p style={{ fontSize: 14, color: "#9DB8D6", padding: "0 14px 14px" }}>Er is geen prijslijst beschikbaar. Vraag het na bij kantoor.</p>
            : <ul aria-label="Mijn stukprijzen">
                {prijzen.map((p) => (
                  <li key={p.code} className="flex items-start gap-3" style={{ padding: "10px 14px", borderTop: "1px solid #1C4570" }}>
                    <span className="flex-1 min-w-0" style={{ fontSize: 14, overflowWrap: "anywhere" }}><span className="md-num block" style={{ fontSize: 12, color: "#9DB8D6" }}>{p.code}</span>{p.omschrijving}</span>
                    <span className="md-num shrink-0 text-right" style={{ fontSize: 14 }}>{p.tarief === null ? <span style={{ color: "#F5E3A6" }}>nog geen prijs</span> : <>{euro(p.tarief)}<span className="block" style={{ fontSize: 12, color: "#9DB8D6" }}>per {eenheidTekst(p.eenheid, 1)}</span></>}</span>
                  </li>
                ))}
              </ul>)}
        </div>
      )}

      <BevestigBlad open={bevestig} titel="Weekstaat indienen?" bevestig="Indienen" bezig={indienen.isPending} onClose={() => setBevestig(false)}
        tekst={`Je dient ${weekLabel(weekStart).toLowerCase()} in met ${voortgang.posten} ${voortgang.posten === 1 ? "post" : "posten"}. Daarna kun je niets meer wijzigen, tenzij kantoor de weekstaat terugzet.`}
        onBevestig={() => indienen.mutate({ opdrachtgeverId, weekStart }, {
          onSuccess: () => { setBevestig(false); toast.success("Weekstaat ingediend"); },
          onError: (e) => { setBevestig(false); toast.error(foutTekst(e, "Indienen lukte niet. Probeer het opnieuw.")); },
        })} />
    </section>
  );
}
