// Gedeelde weergave van de weekproductie: donker voor de monteur, licht voor kantoor. Alleen lezen.
import { addDays, format, parseISO } from "date-fns";
import { nl } from "date-fns/locale";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { typeNaam, type StukType } from "@/lib/stukwerk/notitie";
import { GROEPEN, fmtAantal, fmtVerschil, letOpTekst, regelToelichting, verschuifWeek, weekNummerVan, werkdagenInWeek, type LetOpSoort, type RegelStatus, type TypeRegel, type Weekproductie } from "@/lib/stukwerk/weekproductie";

export type Thema = "donker" | "licht";

export const KLEUR = {
  donker: { vlak: "#123459", diep: "#0C2A4A", lijn: "#1C4570", tekst: "#FFFFFF", sec: "#C9DDF2", meta: "#9DB8D6", geel: "#F5C84C", paars: "#C9C4FF", groen: "#7BD99A", balk: "#18A84A", geelVlak: "rgba(245,180,0,.12)", paarsVlak: "rgba(175,169,236,.14)", code: "#1A4675", gekozen: "#18406A" },
  licht: { vlak: "var(--bg-surface)", diep: "var(--bg-surface-2)", lijn: "var(--planning-border-soft)", tekst: "var(--text-primary)", sec: "var(--text-secondary)", meta: "var(--text-muted)", geel: "var(--warn-text)", paars: "#4A3FB8", groen: "var(--accent)", balk: "var(--accent)", geelVlak: "var(--warn-bg, #FBEFC9)", paarsVlak: "#ECEBFD", code: "var(--bg-surface-2)", gekozen: "var(--bg-surface-2)" },
} as const;

type LabelSoort = RegelStatus | LetOpSoort;
/** tekst, donker vlak, donkere inkt, licht vlak, lichte inkt */
const LABEL: Record<LabelSoort, [string, string, string, string, string]> = {
  akkoord: ["Akkoord", "#1E5B3A", "#7BD99A", "#DCF2E3", "#146C34"],
  niet_akkoord: ["Nog niet akkoord", "#2E2A6B", "#C9C4FF", "#ECEBFD", "#4A3FB8"],
  niet_doorgegeven: ["Nog niet doorgegeven", "#1A4675", "#C9DDF2", "#EEF2F7", "#34506F"],
  melding_open: ["Melding open", "#5C4A12", "#F5C84C", "#FBEFC9", "#7A5A00"],
  onbekend: ["Aantal niet bekend", "#5C4A12", "#F5C84C", "#FBEFC9", "#7A5A00"],
  blok: ["Bloktotaal", "#1A4675", "#C9DDF2", "#EEF2F7", "#34506F"],
  verwijderd: ["Planning verwijderd", "#5C4A12", "#F5C84C", "#FBEFC9", "#7A5A00"],
};

export function Label({ soort, thema }: { soort: LabelSoort; thema: Thema }) {
  const l = LABEL[soort];
  const d = thema === "donker";
  return <span className="shrink-0 whitespace-nowrap" style={{ fontSize: 11, fontWeight: d ? 500 : 700, borderRadius: 8, padding: "2px 8px", background: d ? l[1] : l[3], color: d ? l[2] : l[4] }}>{l[0]}</span>;
}

const maand = (d: Date) => format(d, "MMM", { locale: nl }).replace(".", "");
/** "25 – 31 jan 2027" of "29 jan – 4 feb 2027" */
export function weekBereik(weekStart: string): string {
  const a = parseISO(weekStart), b = addDays(a, 6);
  return `${a.getMonth() === b.getMonth() ? format(a, "d") : `${format(a, "d")} ${maand(a)}`} – ${format(b, "d")} ${maand(b)} ${format(b, "yyyy")}`;
}

export function WeekKiezer({ weekStart, onWeek, thema }: { weekStart: string; onWeek: (weekStart: string) => void; thema: Thema }) {
  const k = KLEUR[thema];
  const d = thema === "donker";
  const knop = { width: 44, height: 44, borderRadius: 12, background: d ? k.vlak : "var(--bg-surface)", border: d ? "none" : `1px solid ${k.lijn}`, color: k.sec } as const;
  return (
    <div className="flex items-center gap-2">
      <button type="button" aria-label="Vorige week" className="inline-flex items-center justify-center shrink-0" style={knop} onClick={() => onWeek(verschuifWeek(weekStart, -1))}><ChevronLeft size={18} strokeWidth={2} /></button>
      <div className="flex-1 text-center" style={{ minWidth: 150 }}>
        <div className={d ? "md-num" : ""} style={{ fontSize: 15, fontWeight: d ? 500 : 700, color: k.tekst }}>Week {weekNummerVan(weekStart)}</div>
        <div style={{ fontSize: 12, color: k.meta }}>{weekBereik(weekStart)}</div>
      </div>
      <button type="button" aria-label="Volgende week" className="inline-flex items-center justify-center shrink-0" style={knop} onClick={() => onWeek(verschuifWeek(weekStart, 1))}><ChevronRight size={18} strokeWidth={2} /></button>
    </div>
  );
}

const verschilKleur = (r: TypeRegel, thema: Thema) => (!r.verschil ? KLEUR[thema].tekst : r.verschil < 0 ? KLEUR[thema].geel : KLEUR[thema].paars);
const akkoordKleur = (r: TypeRegel, thema: Thema) => (r.akkoord === null ? KLEUR[thema].tekst : r.open > 0 ? KLEUR[thema].paars : KLEUR[thema].groen);
const toelichtingKleur = (r: TypeRegel, thema: Thema) => (r.minder || r.extra ? KLEUR[thema].geel : KLEUR[thema].meta);
const KOLOMMEN = "minmax(0, 1fr) 46px 46px 52px 56px";

function Samenvatting({ wp, thema, kantoor }: { wp: Weekproductie; thema: Thema; kantoor: boolean }) {
  const k = KLEUR[thema];
  const pct = wp.klussenTotaal ? Math.round((wp.klussenDoorgegeven / wp.klussenTotaal) * 100) : 0;
  const balk = (
    <div role="progressbar" aria-label="Klussen doorgegeven" aria-valuemin={0} aria-valuemax={wp.klussenTotaal} aria-valuenow={wp.klussenDoorgegeven} style={{ height: 6, borderRadius: 3, background: k.diep, overflow: "hidden" }}>
      <div style={{ height: 6, width: `${pct}%`, background: k.balk }} />
    </div>
  );
  const onbekend = wp.onbekendeKlussen ? ` · ${wp.onbekendeKlussen} ${wp.onbekendeKlussen === 1 ? "klus" : "klussen"} zonder bekend aantal` : "";
  if (!kantoor) return (
    <div className="flex flex-col gap-2" style={{ background: k.vlak, borderRadius: 16, padding: "12px 14px" }}>
      <div className="flex" style={{ fontSize: 14 }}><span className="flex-1" style={{ color: k.sec }}>Doorgegeven</span><span className="md-num" style={{ fontWeight: 500 }}>{wp.klussenDoorgegeven} van {wp.klussenTotaal} {wp.klussenTotaal === 1 ? "klus" : "klussen"}</span></div>
      {balk}
      <div className="flex" style={{ fontSize: 14 }}><span className="flex-1" style={{ color: k.sec }}>Werkdagen</span><span className="md-num" style={{ fontWeight: 500 }}>{werkdagenInWeek(wp)}</span></div>
      <div className="flex" style={{ fontSize: 14 }}><span className="flex-1" style={{ color: k.sec }}>Gepland</span><span className="md-num" style={{ fontWeight: 500 }}>{wp.gepland} {wp.gepland === 1 ? "stuk" : "stuks"}</span></div>
      <div className="flex" style={{ fontSize: 14 }}><span className="flex-1" style={{ color: k.sec }}>Uitgevoerd</span><span className="md-num" style={{ fontWeight: 500 }}>{wp.uitgevoerd === null ? "–" : `${wp.uitgevoerd} ${wp.uitgevoerd === 1 ? "stuk" : "stuks"}`}</span></div>
      <div className="flex" style={{ fontSize: 14 }}><span className="flex-1" style={{ color: k.sec }}>Akkoord kantoor</span><span className="md-num" style={{ fontWeight: 500 }}>{wp.uitgevoerd === null ? "–" : `${wp.akkoord} van ${wp.uitgevoerd} stuks`}</span></div>
      {onbekend && <p style={{ fontSize: 12, color: k.geel }}>{onbekend.slice(3)}</p>}
    </div>
  );
  const vak = (label: string, waarde: React.ReactNode, extra?: React.ReactNode, opvallen = false) => (
    <div style={{ background: opvallen ? k.paarsVlak : k.vlak, border: `1px solid ${k.lijn}`, borderRadius: 14, padding: "10px 14px" }}>
      <p style={{ fontSize: 12, color: k.meta }}>{label}</p>
      <p style={{ fontSize: 22, fontWeight: 700, color: opvallen ? k.paars : k.tekst, fontFamily: "DM Mono, monospace" }}>{waarde}</p>
      {extra}
    </div>
  );
  return (
    <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
      {vak("Klussen doorgegeven", `${wp.klussenDoorgegeven} van ${wp.klussenTotaal}`, <div className="mt-1.5">{balk}</div>)}
      {vak("Stuks uitgevoerd", <>{fmtAantal(wp.uitgevoerd)} <span style={{ fontSize: 13, fontWeight: 500, color: k.meta, fontFamily: "inherit" }}>van {wp.gepland} gepland</span></>, onbekend ? <p style={{ fontSize: 11, color: k.geel }}>{onbekend.slice(3)}</p> : undefined)}
      {vak("Akkoord kantoor", <span style={{ color: k.groen }}>{fmtAantal(wp.akkoord)}{wp.uitgevoerd !== null && <span style={{ fontSize: 13, fontWeight: 500, color: k.meta }}> van {wp.uitgevoerd} stuks</span>}</span>, wp.afgewezen ? <p style={{ fontSize: 11, color: k.meta }}>{wp.afgewezen} extra afgewezen</p> : undefined)}
      {vak("Uitgevoerd, nog niet akkoord", wp.open, undefined, wp.open > 0)}
    </div>
  );
}

function DonkereRegels({ regels, onKies }: { regels: TypeRegel[]; onKies: (t: StukType) => void }) {
  const k = KLEUR.donker;
  return (
    <div style={{ background: k.vlak, borderRadius: 16, overflow: "hidden" }}>
      {regels.map((r, i) => (
        <button key={r.type} type="button" onClick={() => onKies(r.type)} aria-label={`${typeNaam(r.type)}, details`} className="w-full text-left"
          style={{ display: "grid", gridTemplateColumns: KOLOMMEN, gap: "2px 4px", alignItems: "start", padding: "12px", minHeight: 58, borderTop: i ? `1px solid ${k.lijn}` : "none" }}>
          <span className="flex items-center gap-1.5" style={{ gridColumn: "1 / -1", fontSize: 15, fontWeight: 500 }}>{typeNaam(r.type)}<ChevronRight size={14} strokeWidth={2} color={k.meta} aria-hidden /></span>
          <span aria-hidden />
          <span className="md-num text-right" style={{ fontSize: 15 }}>{r.gepland}</span>
          <span className="md-num text-right" style={{ fontSize: 15, fontWeight: 500 }}>{fmtAantal(r.uitgevoerd)}</span>
          <span className="md-num text-right" style={{ fontSize: 15, fontWeight: 500, color: verschilKleur(r, "donker") }}>{fmtVerschil(r.verschil)}</span>
          <span className="md-num text-right" style={{ fontSize: 15, fontWeight: 500, color: akkoordKleur(r, "donker") }}>{fmtAantal(r.akkoord)}</span>
          <span style={{ gridColumn: "1 / -1", fontSize: 13, lineHeight: 1.35, color: toelichtingKleur(r, "donker") }}>{regelToelichting(r)}</span>
        </button>
      ))}
    </div>
  );
}

function LichteRegels({ regels, gekozen, onKies }: { regels: TypeRegel[]; gekozen: StukType | null; onKies: (t: StukType) => void }) {
  const k = KLEUR.licht;
  const cel = { padding: "9px 10px", fontFamily: "DM Mono, monospace", fontSize: 14, textAlign: "right" } as const;
  return (
    <div className="overflow-x-auto" style={{ background: k.vlak, border: `1px solid ${k.lijn}`, borderRadius: 14 }}>
      <table className="w-full text-sm" style={{ minWidth: 520 }}>
        <thead>
          <tr className="text-xs" style={{ color: k.meta }}>
            <th scope="col" className="text-left font-semibold" style={{ padding: "8px 10px", width: "36%" }}>Type</th>
            <th scope="col" className="text-right font-semibold" style={{ padding: "8px 10px" }}>Gepland</th>
            <th scope="col" className="text-right font-semibold" style={{ padding: "8px 10px" }}>Uitgevoerd</th>
            <th scope="col" className="text-right font-semibold" style={{ padding: "8px 10px" }}>Verschil</th>
            <th scope="col" className="text-right font-semibold" style={{ padding: "8px 10px" }}>Akkoord kantoor</th>
          </tr>
        </thead>
        <tbody>
          {regels.map((r) => (
            <tr key={r.type} style={{ borderTop: `1px solid ${k.lijn}`, background: gekozen === r.type ? k.gekozen : "transparent", verticalAlign: "top" }}>
              <th scope="row" className="text-left font-normal" style={{ padding: "9px 10px" }}>
                <button type="button" onClick={() => onKies(r.type)} aria-pressed={gekozen === r.type} className="block w-full text-left">
                  <span className="flex items-center gap-1" style={{ fontSize: 14, fontWeight: 700, color: k.tekst }}>{typeNaam(r.type)}<ChevronRight size={14} aria-hidden /></span>
                  <span className="block" style={{ fontSize: 12, lineHeight: 1.35, color: toelichtingKleur(r, "licht"), marginTop: 2 }}>{regelToelichting(r)}</span>
                </button>
              </th>
              <td style={{ ...cel, color: k.tekst }}>{r.gepland}</td>
              <td style={{ ...cel, fontWeight: 700, color: k.tekst }}>{fmtAantal(r.uitgevoerd)}</td>
              <td style={{ ...cel, fontWeight: 700, color: verschilKleur(r, "licht") }}>{fmtVerschil(r.verschil)}</td>
              <td style={{ ...cel, fontWeight: 700, color: akkoordKleur(r, "licht") }}>
                {fmtAantal(r.akkoord)}
                {r.open > 0 && <span className="block" style={{ fontSize: 11, color: k.paars, fontFamily: "inherit" }}>{r.open} open</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Het weekoverzicht zelf: samenvatting, regels per type in LS/MS en de let-op-lijst. */
export function WeekproductieOverzicht({ wp, thema, kantoor = false, gekozen = null, onKies, naSamenvatting }: {
  wp: Weekproductie; thema: Thema; kantoor?: boolean; gekozen?: StukType | null; onKies: (type: StukType) => void;
  /** Extra blok direct onder de samenvatting (de monteur ziet daar zijn klussen). */
  naSamenvatting?: React.ReactNode;
}) {
  const k = KLEUR[thema];
  const d = thema === "donker";
  const kop = { fontSize: d ? 13 : 13, fontWeight: d ? 500 : 700, color: d ? k.meta : k.sec, padding: d ? "6px 4px 0" : 0 } as const;
  return (
    <div className="flex flex-col" style={{ gap: d ? 12 : 14 }}>
      {wp.klussenTotaal === 0 ? (
        <div style={{ background: k.vlak, border: d ? "none" : `1px solid ${k.lijn}`, borderRadius: 16, padding: 18, fontSize: 14, color: k.sec, textAlign: d ? "center" : "left" }}>Geen stukwerk gepland in deze week</div>
      ) : (
        <>
          <Samenvatting wp={wp} thema={thema} kantoor={kantoor} />
          {naSamenvatting}
          {d && wp.regels.length > 0 && (
            <div aria-hidden style={{ display: "grid", gridTemplateColumns: KOLOMMEN, gap: 4, padding: "0 12px", fontSize: 12, color: k.meta }}>
              <span>Type</span><span className="text-right">Gepl.</span><span className="text-right">Uitg.</span><span className="text-right">Versch.</span><span className="text-right">Akkoord</span>
            </div>
          )}
          {GROEPEN.map(({ groep, naam }) => {
            const regels = wp.regels.filter((r) => r.groep === groep);
            if (!regels.length) return null;
            return (
              <section key={groep} className="flex flex-col" style={{ gap: d ? 8 : 4 }} aria-label={naam}>
                <h3 style={kop}>{naam}</h3>
                {d ? <DonkereRegels regels={regels} onKies={onKies} /> : <LichteRegels regels={regels} gekozen={gekozen} onKies={onKies} />}
              </section>
            );
          })}
        </>
      )}
      {wp.letOp.length > 0 && (
        <section className="flex flex-col" style={{ gap: d ? 8 : 6 }} aria-label="Let op">
          <h3 style={kop}>Let op</h3>
          <ul style={d ? { background: k.vlak, borderRadius: 16, padding: "4px 14px" } : undefined} className="flex flex-col">
            {wp.letOp.map((l, i) => (
              <li key={`${l.soort}-${l.klus.id}`} className="flex gap-2.5 items-baseline" style={{ padding: d ? "10px 0" : "3px 0", borderTop: d && i ? `1px solid ${k.lijn}` : "none" }}>
                <Label soort={l.soort} thema={thema} />
                <span style={{ fontSize: 13, color: k.sec }}>{letOpTekst(l)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <p style={{ fontSize: 12, lineHeight: 1.45, color: k.meta, ...(d ? { padding: "0 4px" } : { background: k.diep, borderRadius: 12, padding: "10px 12px" }) }}>
        Geteld per werkweek (maandag t/m zondag) op de werkdatum. Een gewijzigde melding vervangt de vorige. Een bloktotaal telt één keer, in de week van de laatste dag. Gemeld bij de uitvoerder is nog geen goedgekeurd meerwerk.
      </p>
    </div>
  );
}
