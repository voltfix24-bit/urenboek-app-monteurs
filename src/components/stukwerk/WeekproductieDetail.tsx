// Details van één montagetype in de week: per klus wat er gepland, uitgevoerd en akkoord is. Alleen lezen.
import { format, parseISO } from "date-fns";
import { nl } from "date-fns/locale";
import { typeNaam } from "@/lib/stukwerk/notitie";
import { fmtAantal, fmtVerschil, klusWanneer, type TypeKlus, type TypeRegel } from "@/lib/stukwerk/weekproductie";
import { KLEUR, Label, type Thema } from "./WeekproductieOverzicht";

const MEERWERK = {
  open: "Meerwerk nog niet goedgekeurd.",
  goedgekeurd: "Meerwerk goedgekeurd.",
  afgewezen: "Meerwerk afgewezen: de extra stuks tellen niet mee.",
  nvt: "Meerwerk nog niet beoordeeld.",
} as const;

function aantallen(e: TypeKlus): string {
  if (e.uitgevoerd === null) return `Gepland ${fmtAantal(e.gepland)} · nog niet doorgegeven`;
  const plan = e.nietGepland ? "Niet gepland" : e.gepland === null ? "Gepland aantal niet bekend" : `Gepland ${e.gepland}`;
  return `${plan} · uitgevoerd ${e.uitgevoerd} · akkoord ${e.akkoord}`;
}

function Klus({ e, thema }: { e: TypeKlus; thema: Thema }) {
  const k = KLEUR[thema];
  const d = thema === "donker";
  const blok = (tekst: string, soort: "geel" | "paars") => (
    <p style={{ fontSize: 13, lineHeight: 1.4, color: k[soort], background: soort === "geel" ? k.geelVlak : k.paarsVlak, borderRadius: 10, padding: "8px 10px" }}>{tekst}</p>
  );
  return (
    <li className="flex flex-col" style={{ gap: 6, background: d ? k.vlak : "var(--bg-surface)", border: d ? "none" : `1px solid ${k.lijn}`, borderRadius: d ? 16 : 12, padding: "12px 14px" }}>
      <div className="flex items-center gap-2">
        <span className="flex-1" style={{ fontSize: 12, color: k.meta }}>{klusWanneer(e.klus)}</span>
        <Label soort={e.status} thema={thema} />
      </div>
      <p style={{ fontSize: 15, fontWeight: d ? 500 : 700, color: k.tekst }}>
        {e.klus.locatie ?? "Locatie onbekend"}{e.klus.montage && <span style={{ fontWeight: d ? 400 : 500, color: d ? k.sec : k.meta }}> · {e.klus.montage}</span>}
      </p>
      <p className={d ? "md-num" : ""} style={{ fontSize: 14, color: k.sec }}>{aantallen(e)}</p>
      {e.codes.length > 0 && (
        <div className="flex flex-wrap gap-1" aria-label="Mofcodes">
          {e.codes.map((c) => <span key={c} style={{ fontFamily: "'DM Mono', ui-monospace, monospace", fontSize: 11, borderRadius: 6, padding: "2px 6px", background: k.code, color: k.sec }}>{c}</span>)}
        </div>
      )}
      {e.minder > 0 && blok(`${e.minder} minder. Reden: ${e.reden || "–"}`, "geel")}
      {e.extra > 0 && blok(`${e.extra} extra. ${e.gemeld === true ? `Gemeld bij de uitvoerder van Circet: ${e.gemeldBij || "–"}.` : "Nog niet gemeld bij de uitvoerder van Circet; de monteur moet dat nog doen."} ${MEERWERK[e.meerwerk]}`, "paars")}
      {e.klus.planningVerwijderd && <p style={{ fontSize: 12, color: k.geel }}>De planning van deze klus is verwijderd; het geplande aantal is niet meer bekend.</p>}
      {e.geplandBijDoorgeven !== null && <p style={{ fontSize: 12, color: k.geel }}>Planning gewijzigd na doorgeven: was {e.geplandBijDoorgeven}, nu {e.gepland}.</p>}
      {e.klus.bijgewerktOp && e.uitgevoerd !== null && (
        <p style={{ fontSize: 12, color: k.meta }}>Bijgewerkt op {format(parseISO(e.klus.bijgewerktOp), "EEEEEE d MMM", { locale: nl }).replace(/\./g, "")}. Alleen de huidige melding telt.</p>
      )}
    </li>
  );
}

export function WeekproductieDetail({ regel, thema, metTitel = true }: { regel: TypeRegel; thema: Thema; metTitel?: boolean }) {
  const k = KLEUR[thema];
  const d = thema === "donker";
  const cijfers: [string, string, string][] = [
    ["Gepland", String(regel.gepland), k.tekst],
    ["Uitgevoerd", fmtAantal(regel.uitgevoerd), k.tekst],
    ["Verschil", fmtVerschil(regel.verschil), !regel.verschil ? k.tekst : regel.verschil < 0 ? k.geel : k.paars],
    ["Akkoord", fmtAantal(regel.akkoord), regel.akkoord === null ? k.tekst : regel.open > 0 ? k.paars : k.groen],
  ];
  return (
    <div className="flex flex-col" style={{ gap: d ? 12 : 10 }}>
      {metTitel && <h3 style={{ fontSize: 17, fontWeight: 700, color: k.tekst }}>{typeNaam(regel.type)}</h3>}
      <dl className={d ? "grid grid-cols-4" : "grid grid-cols-2"} style={{ gap: 6 }}>
        {cijfers.map(([label, waarde, kleur]) => (
          <div key={label} style={{ background: d ? k.vlak : "var(--bg-surface)", border: d ? "none" : `1px solid ${k.lijn}`, borderRadius: 12, padding: "8px 10px" }}>
            <dt style={{ fontSize: 11, color: k.meta }}>{label}</dt>
            <dd className={d ? "md-num" : ""} style={{ fontSize: 18, fontWeight: d ? 500 : 700, color: kleur, fontFamily: d ? undefined : "DM Mono, monospace" }}>{waarde}</dd>
          </div>
        ))}
      </dl>
      <ul className="flex flex-col" style={{ gap: d ? 12 : 8 }}>
        {regel.klussen.map((e) => <Klus key={e.klus.id} e={e} thema={thema} />)}
      </ul>
      <p style={{ fontSize: 12, lineHeight: 1.45, color: k.meta, padding: d ? "0 4px" : 0 }}>
        Gemeld bij de uitvoerder is nog geen goedgekeurd meerwerk. Het meerwerkbesluit en het akkoord van kantoor staan los van elkaar: extra stuks tellen pas mee als beide er zijn.
      </p>
    </div>
  );
}
