import { Link } from "react-router-dom";
import { format, parseISO } from "date-fns";
import { nl } from "date-fns/locale";
import { Navigation, ChevronRight, Send, CheckCircle2, AlertTriangle, Hourglass, SearchCheck } from "lucide-react";
import { Pil, type PilSoort } from "@/components/monteur/MonteurUI";
import { kaartenUrl, locatieVan, type MijnPlanningRegel } from "@/lib/monteurView";
import { CODE_TYPES, typeNaam, type StukwerkPlan } from "@/lib/stukwerk/notitie";
import { klusPad } from "@/lib/monteurNavigatie";
import { BestekPosten } from "@/components/monteur/BestekKlus";
import { bestekKlusStatus, type Bestekcode, type BestekRegel } from "@/lib/stukwerk/bestek";
import { blokStatus, effectiefPlan, klusStatus, meldingOpen, type KlusStatus, type Melding, type StukwerkRij } from "@/lib/stukwerk/regels";

const STATUS: Record<KlusStatus, { woord: string; pil: PilSoort; icon: typeof Send }> = {
  controleren: { woord: "Kantoor controleert", pil: "neutraal", icon: SearchCheck },
  nog_doorgeven: { woord: "Nog doorgeven", pil: "vandaag", icon: Hourglass },
  melding_open: { woord: "Nog melden", pil: "niet_geboekt", icon: AlertTriangle },
  doorgegeven: { woord: "Doorgegeven", pil: "goedgekeurd", icon: Send },
  afgehandeld: { woord: "Beoordeeld", pil: "goedgekeurd", icon: CheckCircle2 },
};

const kort = (d: string, patroon = "EEE d MMM") => format(parseISO(d), patroon, { locale: nl });

/** "Blok 24–26 feb" */
export function blokLabel(van: string, tot: string): string {
  const a = parseISO(van), b = parseISO(tot);
  return a.getMonth() === b.getMonth() ? `Blok ${format(a, "d")}–${format(b, "d MMM", { locale: nl })}` : `Blok ${format(a, "d MMM", { locale: nl })} – ${format(b, "d MMM", { locale: nl })}`;
}

const codeStijl = { fontFamily: "'DM Mono', ui-monospace, monospace", fontSize: 12, color: "#C9DDF2", background: "#1A4675", borderRadius: 6, padding: "2px 6px" } as const;
const Codes = ({ codes }: { codes: string[] }) => (
  <div className="flex flex-wrap gap-1 mt-1.5">{codes.map((c) => <span key={c} className="md-num" style={codeStijl}>{c}</span>)}</div>
);

/** Geplande stuks per type met mofcodes en kabelreferenties, plus overige werkzaamheden. Interne opmerkingen staan hier nooit. */
export function GeplandeStuks({ plan }: { plan: StukwerkPlan }) {
  const gepland = new Set(plan.items.map((i) => i.type));
  // Mofcodes blijven altijd zichtbaar, ook als het aantal nog niet bekend is of het type niet gepland staat.
  const losseCodes = CODE_TYPES.filter((t) => !gepland.has(t)).flatMap((t) => plan.codes[t] ?? []);
  return (
    <div className="flex flex-col gap-2">
      {plan.items.map((it) => (
        <div key={it.type}>
          <div className="flex items-baseline">
            <span className="flex-1" style={{ fontSize: 15 }}>{typeNaam(it.type)}</span>
            <span className="md-num" style={{ fontSize: 17, fontWeight: 500 }}>× {it.aantal}</span>
          </div>
          {it.codes.length > 0 && <Codes codes={it.codes} />}
          {!!it.referenties?.length && <p className="md-num mt-1" style={{ fontSize: 13, color: "#C9DDF2" }}>Kabelreferentie: {it.referenties.join(", ")}</p>}
        </div>
      ))}
      {plan.controleren && <p style={{ fontSize: 13, color: "#C9DDF2" }}>Het aantal is nog niet bekend. Kantoor controleert de planning; daarna kun je doorgeven.</p>}
      {losseCodes.length > 0 && (
        <div>
          <p style={{ fontSize: 13, color: "#9DB8D6" }}>{plan.controleren ? "Mofcodes in de planning" : "Andere mofcodes in de planning"}</p>
          <Codes codes={losseCodes} />
        </div>
      )}
      {plan.overig.length > 0 && (
        <div>
          <p style={{ fontSize: 13, color: "#9DB8D6" }}>Overige werkzaamheden</p>
          <ul className="flex flex-col gap-0.5 mt-0.5">{plan.overig.map((t) => <li key={t} style={{ fontSize: 15, color: "#C9DDF2" }}>{t}</li>)}</ul>
        </div>
      )}
    </div>
  );
}

/** Pad naar het doorgeven van een klus; `maand` onthoudt welke maand in Planning open stond. */
export function doorgeefPad(planningId: string, datum: string, maand?: string | null, vanafDag?: string | null) {
  return klusPad(planningId, datum, { maand, dag: vanafDag });
}

/** Eén stukwerkklus onder een dag in de planning: waar, welke montage, hoeveel stuks en de status. */
const BESTEK_STATUS = {
  invullen: { woord: "Nog invullen", pil: "vandaag", icon: Hourglass },
  melding_open: { woord: "Nog melden", pil: "niet_geboekt", icon: AlertTriangle },
  ingevuld: { woord: "Ingevuld", pil: "goedgekeurd", icon: Send },
  beoordeeld: { woord: "Beoordeeld", pil: "goedgekeurd", icon: CheckCircle2 },
} satisfies Record<string, { woord: string; pil: PilSoort; icon: typeof Send }>;

export function StukwerkKlusKaart({ regel, rij, alle, melding, index, totaal, vandaag, maand, bestek = [], codes }: {
  regel: MijnPlanningRegel; rij: StukwerkRij; alle: StukwerkRij[]; melding: Melding | null; index: number; totaal: number; vandaag: string; maand?: string | null;
  /** Bestekposten die kantoor bij deze klus heeft gepland; dan vul je per post in en niet per type. */
  bestek?: BestekRegel[]; codes?: Map<string, Bestekcode>;
}) {
  const plan = effectiefPlan(rij);
  const blok = blokStatus(rij, alle);
  const locatie = locatieVan(regel);
  const [straat, plaats] = locatie ? (locatie.lastIndexOf(",") > 0 ? [locatie.slice(0, locatie.lastIndexOf(",")).trim(), locatie.slice(locatie.lastIndexOf(",") + 1).trim()] : [locatie, null]) : [regel.project_naam, null];
  const montage = plan.montage ?? regel.activiteit;
  // Wat al is doorgegeven blijft altijd zichtbaar, ook op een regel die niet de laatste van het blok is.
  const wachtOpBlok = !!blok && !blok.isLaatsteDag && !melding;
  // Precies de planningsregel van dit blok op de laatste dag, niet zomaar een klus op hetzelfde adres.
  const laatste = wachtOpBlok ? alle.find((r) => r.planning_id === blok!.laatsteId) ?? null : null;
  const st = STATUS[klusStatus(plan, melding)];
  const toekomst = rij.datum > vandaag;

  if (bestek.length > 0) {
    const bs = BESTEK_STATUS[bestekKlusStatus(bestek)];
    return (
      <article className="md-groep p-4 mb-3" aria-label={`Klus ${index + 1} van ${totaal}: ${straat}`}>
        <div className="flex items-center gap-2">
          <span className="flex-1" style={{ fontSize: 13, color: "#9DB8D6" }}>Klus {index + 1} van {totaal} · {regel.opdrachtgever_naam ?? "Stukwerk"} · bestekposten</span>
          <Pil soort={bs.pil} icon={bs.icon}>{bs.woord}</Pil>
        </div>
        <h3 style={{ fontSize: 20, fontWeight: 500, marginTop: 6 }}>{straat}</h3>
        <p style={{ fontSize: 13, color: "#C9DDF2", marginTop: 2 }}>{[plaats, montage].filter(Boolean).join(" · ")}</p>
        <div className="mt-3 pt-3" style={{ borderTop: "1px solid #1C4570" }}><BestekPosten regels={bestek} codes={codes ?? new Map()} /></div>
        {locatie && <a className="md-btn-sec w-full mt-3" href={kaartenUrl(locatie)} target="_blank" rel="noreferrer"><Navigation size={18} strokeWidth={2} /> Navigeer</a>}
        <Link to={doorgeefPad(rij.planning_id, rij.datum, maand)} className="flex items-center justify-between mt-3" style={{ minHeight: 48, fontSize: 15, fontWeight: 500, color: "#7BD99A" }}>
          <span>{toekomst ? "Bekijk de geplande posten" : bestek.some((r) => r.uitgevoerd === null) ? "Bestekposten invullen" : "Bekijk ingevulde posten"}</span><ChevronRight size={18} strokeWidth={2} aria-hidden />
        </Link>
      </article>
    );
  }

  return (
    <article className="md-groep p-4 mb-3" aria-label={`Klus ${index + 1} van ${totaal}: ${straat}`}>
      <div className="flex items-center gap-2">
        <span className="flex-1" style={{ fontSize: 13, color: "#9DB8D6" }}>Klus {index + 1} van {totaal} · {regel.opdrachtgever_naam ?? "Stukwerk"} · stukwerk</span>
        {!wachtOpBlok && <Pil soort={st.pil} icon={st.icon}>{st.woord}</Pil>}
      </div>
      <h3 style={{ fontSize: 20, fontWeight: 500, marginTop: 6 }}>{straat}</h3>
      <p style={{ fontSize: 13, color: "#C9DDF2", marginTop: 2 }}>{[plaats, montage].filter(Boolean).join(" · ")}</p>

      <div className="mt-3 pt-3" style={{ borderTop: "1px solid #1C4570" }}>
        {blok && <p className="mb-2" style={{ fontSize: 13, color: "#C9DDF2" }}>{blokLabel(blok.van, blok.tot)}, samen:</p>}
        <GeplandeStuks plan={plan} />
      </div>

      {locatie && <a className="md-btn-sec w-full mt-3" href={kaartenUrl(locatie)} target="_blank" rel="noreferrer"><Navigation size={18} strokeWidth={2} /> Navigeer</a>}

      {melding && meldingOpen(melding) && <p className="mt-3" style={{ fontSize: 13, lineHeight: 1.45, color: "#F5B400" }}>Je moet het extra werk nog melden bij de uitvoerder van {regel.opdrachtgever_naam ?? "de opdrachtgever"}.</p>}

      {wachtOpBlok ? (
        laatste ? (
          <Link to={doorgeefPad(laatste.planning_id, laatste.datum, maand, rij.datum)} className="flex items-center justify-between mt-3" style={{ minHeight: 48, fontSize: 15, color: "#C9DDF2" }}>
            <span>Je geeft de aantallen van dit blok één keer door, op <span className="capitalize">{kort(blok!.laatsteDag)}</span></span><ChevronRight size={18} strokeWidth={2} aria-hidden />
          </Link>
        ) : <p className="mt-3" style={{ fontSize: 15, color: "#C9DDF2" }}>Je geeft de aantallen van dit blok één keer door, op <span className="capitalize">{kort(blok!.laatsteDag)}</span>.</p>
      ) : toekomst && !melding ? (
        <p className="mt-3" style={{ fontSize: 15, color: "#9DB8D6" }}>Aantallen doorgeven kan vanaf de werkdag zelf.</p>
      ) : (
        <Link to={doorgeefPad(rij.planning_id, rij.datum, maand)} className="flex items-center justify-between mt-3" style={{ minHeight: 48, fontSize: 15, fontWeight: 500, color: "#7BD99A" }}>
          <span>{melding ? "Bekijk doorgegeven aantallen" : "Aantallen doorgeven"}</span><ChevronRight size={18} strokeWidth={2} aria-hidden />
        </Link>
      )}
    </article>
  );
}
