import { useState } from "react";
import { addDays, addMonths, endOfISOWeek, endOfMonth, format, isSameMonth, parseISO, startOfISOWeek, startOfMonth } from "date-fns";
import { nl } from "date-fns/locale";
import { ChevronLeft, ChevronRight, Eye, EyeOff } from "lucide-react";
import { opdrachtgeverKleur } from "@/lib/monteurView";
import { groepeerManagerPerLocatie, useGelezenOverzicht, useManagerPlanning } from "@/hooks/useManagerOverzicht";

/** Maandweergave van de gepubliceerde planning voor managers op mobiel (naast de weekplanning). */
export function ManagerMaandPlanning() {
  const vandaag = format(new Date(), "yyyy-MM-dd");
  const [maand, setMaand] = useState(() => startOfMonth(new Date()));
  const [dag, setDag] = useState<string | null>(null);
  const start = startOfISOWeek(maand), eind = endOfISOWeek(endOfMonth(maand));
  const { data: regels = [], isLoading, isError, refetch } = useManagerPlanning(format(start, "yyyy-MM-dd"), format(eind, "yyyy-MM-dd"));
  const { data: gezien } = useGelezenOverzicht();
  const dagen: string[] = [];
  for (let d = start; d <= eind; d = addDays(d, 1)) dagen.push(format(d, "yyyy-MM-dd"));
  const legenda = new Map<string, { naam: string; kleur: string }>();
  regels.filter((r) => r.opdrachtgever_id && isSameMonth(parseISO(r.datum), maand)).forEach((r) => legenda.set(r.opdrachtgever_id!, { naam: r.opdrachtgever_naam!, kleur: opdrachtgeverKleur(r.opdrachtgever_rang) }));
  const groepen = dag ? groepeerManagerPerLocatie(regels.filter((r) => r.datum === dag)) : [];

  return (
    <section aria-label="Maandplanning" className="rounded-2xl p-3" style={{ background: "var(--bg-surface)", border: "1px solid var(--planning-border-soft)" }}>
      <div className="flex items-center justify-between">
        <button type="button" aria-label="Vorige maand" className="flex items-center justify-center" style={{ width: 48, height: 48 }} onClick={() => { setMaand(addMonths(maand, -1)); setDag(null); }}><ChevronLeft /></button>
        <h2 className="capitalize font-semibold" style={{ color: "var(--text-primary)" }}>{format(maand, "MMMM yyyy", { locale: nl })}</h2>
        <button type="button" aria-label="Volgende maand" className="flex items-center justify-center" style={{ width: 48, height: 48 }} onClick={() => { setMaand(addMonths(maand, 1)); setDag(null); }}><ChevronRight /></button>
      </div>
      {isError && <p className="text-sm p-2">De planning kon niet worden geladen. <button className="underline" onClick={() => refetch()}>Opnieuw</button></p>}
      <div className="grid grid-cols-7 text-center text-xs mb-1" style={{ color: "var(--text-muted)" }}>{["ma", "di", "wo", "do", "vr", "za", "zo"].map((d) => <span key={d}>{d}</span>)}</div>
      <div className="grid grid-cols-7 gap-y-1" aria-busy={isLoading}>
        {dagen.map((d) => {
          const items = regels.filter((r) => r.datum === d);
          const klussen = [...new Map(items.map((r) => [r.project_id, opdrachtgeverKleur(r.opdrachtgever_rang)])).values()].slice(0, 4);
          const sel = d === dag;
          return (
            <button key={d} type="button" aria-pressed={sel} aria-label={format(parseISO(d), "EEEE d MMMM", { locale: nl })} onClick={() => setDag(sel ? null : d)}
              className="flex flex-col items-center" style={{ minHeight: 52, opacity: isSameMonth(parseISO(d), maand) ? 1 : 0.35 }}>
              <span className="flex items-center justify-center text-sm" style={{ width: 38, height: 38, borderRadius: 9999, fontVariantNumeric: "tabular-nums",
                background: sel ? "var(--accent)" : "transparent", color: sel ? "#fff" : items.length ? "var(--text-primary)" : "var(--text-muted)",
                border: d === vandaag && !sel ? "2px solid var(--accent)" : items.length ? "1px solid var(--border)" : "1px solid transparent" }}>{format(parseISO(d), "d")}</span>
              <span className="flex gap-0.5 mt-1" style={{ height: 6 }}>{klussen.map((k, i) => <span key={i} style={{ width: 6, height: 6, borderRadius: 9999, background: k }} />)}</span>
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-x-3 gap-y-1 mt-2 text-xs" style={{ color: "var(--text-muted)" }}>
        {[...legenda.values()].map((l) => <span key={l.naam} className="inline-flex items-center gap-1"><span style={{ width: 8, height: 8, borderRadius: 9999, background: l.kleur }} />{l.naam}</span>)}
      </div>
      {dag && (
        <div className="mt-3 space-y-2">
          <h3 className="capitalize font-semibold text-sm" style={{ color: "var(--text-primary)" }}>{format(parseISO(dag), "EEEE d MMMM", { locale: nl })}</h3>
          {groepen.length === 0 && <p className="text-sm" style={{ color: "var(--text-muted)" }}>Niets gepland.</p>}
          {groepen.map((g) => {
            const r = g.regels[0];
            const mensen = [...new Map(g.regels.map((x) => [x.medewerker_id, x])).values()];
            return (
              <div key={g.sleutel} className="rounded-xl p-3" style={{ border: "1px solid var(--planning-border-soft)" }}>
                <p className="font-semibold text-sm flex items-center gap-2" style={{ color: "var(--text-primary)" }}><span style={{ width: 8, height: 8, borderRadius: 9999, background: opdrachtgeverKleur(r.opdrachtgever_rang) }} />{g.locatie ?? "Geen adres"}</p>
                <p className="text-xs" style={{ color: "var(--text-muted)" }}>{[r.opdrachtgever_naam, `#${r.project_nummer}`, r.activiteit, r.starttijd].filter(Boolean).join(" · ")}</p>
                <ul className="mt-1">
                  {mensen.map((m) => {
                    const ok = gezien?.get(m.medewerker_id) ?? true;
                    return <li key={m.medewerker_id} className="flex items-center justify-between text-sm py-1" style={{ color: "var(--text-primary)" }}>
                      <span>{m.medewerker_naam} <span style={{ color: "var(--text-muted)" }}>· {m.starttijd}</span></span>
                      <span className="inline-flex items-center gap-1 text-xs" style={{ color: ok ? "var(--accent)" : "var(--warn-text)" }}>{ok ? <Eye size={14} /> : <EyeOff size={14} />}{ok ? "Gezien" : "Nog niet gezien"}</span>
                    </li>;
                  })}
                </ul>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
