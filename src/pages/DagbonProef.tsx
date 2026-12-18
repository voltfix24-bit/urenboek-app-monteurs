import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { format, parseISO } from "date-fns";
import { nl } from "date-fns/locale";
import { AlertTriangle, CheckCircle2, ClipboardCheck, FlaskConical, Info, MapPin, Send } from "lucide-react";
import { PageShell } from "@/components/PageShell";
import {
  LEGE_STATE, PROEF_DAGEN, TEST_MEERDAAGS_BLOK, WERKTYPE_LABEL, blokDagAantal, blokRaaktDag, dienIn,
  geplandOpDag, groepeerPerPost, isOrderklaar, kaartenVoorDag, keurGoed, regelLabel, regelStatus, telling,
  zetInvoer, zetNotitie, zichtbareAfhankelijkheid,
  type DagbonKaart, type DagbonState, type RegelStatus,
} from "@/lib/dagbon";

const kaartStijl = { background: "var(--bg-surface)", border: "1px solid var(--border)", borderRadius: 16 } as const;
const dagKort = (d: string) => format(parseISO(d), "EEEEEE d MMM", { locale: nl }).replace(".", "");
const dagLang = (d: string) => format(parseISO(d), "EEEE d MMMM yyyy", { locale: nl });
const stuks = (n: number) => `${n} ${n === 1 ? "stuk" : "stuks"}`;

const STATUS: Record<RegelStatus, { label: string; bg: string; fg: string }> = {
  gepland: { label: "Gepland", bg: "var(--bg-surface-2)", fg: "var(--text-secondary)" },
  ingediend: { label: "Ingediend", bg: "#ffedd5", fg: "#9a3412" },
  goedgekeurd: { label: "Goedgekeurd", bg: "var(--accent-light)", fg: "var(--accent-dark)" },
};

function Pil({ status }: { status: RegelStatus }) {
  const s = STATUS[status];
  return <span className="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold" style={{ background: s.bg, color: s.fg }}>{s.label}</span>;
}

function Kaart({ kaart, state, setState }: { kaart: DagbonKaart; state: DagbonState; setState: (s: DagbonState) => void }) {
  const [melding, setMelding] = useState<{ soort: "fout" | "ok"; tekst: string } | null>(null);
  const t = telling(state, kaart);
  const afh = zichtbareAfhankelijkheid(kaart);
  const titelId = `titel-${kaart.id}`;

  const indienen = () => {
    const r = dienIn(state, kaart);
    setState(r.state);
    setMelding(r.fout ? { soort: "fout", tekst: r.fout } : { soort: "ok", tekst: r.state !== state ? "Ingediend · wacht op akkoord van kantoor." : "Al ingediend · niets gewijzigd." });
  };
  const goedkeuren = () => {
    const r = keurGoed(state, kaart);
    setState(r.state);
    setMelding(r.fout ? { soort: "fout", tekst: r.fout } : { soort: "ok", tekst: r.state !== state ? "Goedgekeurd door kantoor (simulatie)." : "Al goedgekeurd · niets gewijzigd." });
  };

  return (
    <section style={kaartStijl} className="p-4 space-y-4" aria-labelledby={titelId} data-testid={`dagbon-kaart-${kaart.id}`}>
      <header className="space-y-2">
        <p className="text-xs capitalize" style={{ color: "var(--text-muted)" }}>{dagLang(kaart.datum)}</p>
        <h2 id={titelId} className="flex items-center gap-2 text-xl font-semibold" style={{ color: "var(--text-primary)" }}>
          <MapPin size={18} aria-hidden style={{ color: "var(--accent)" }} />{kaart.locatie}
        </h2>
        <div className="flex flex-wrap gap-2 text-xs font-semibold">
          <span className="rounded-full px-2.5 py-1" style={{ background: "var(--bg-surface-2)", color: "var(--text-secondary)" }}>{kaart.opdrachtgever}</span>
          <span className="rounded-full px-2.5 py-1" style={{ background: "var(--accent-light)", color: "var(--accent-dark)" }}>{WERKTYPE_LABEL(kaart)}</span>
        </div>
      </header>

      {groepeerPerPost(kaart).map((g) => (
        <div key={g.post} role="group" aria-label={g.post}>
          <div className="flex items-baseline justify-between pb-1" style={{ borderBottom: "1px solid var(--border)" }}>
            <h3 className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>{g.post}</h3>
            <span className="text-sm font-mono" style={{ color: "var(--text-secondary)" }}>{stuks(g.gepland)} gepland</span>
          </div>
          <ul>
            {g.regels.map((r) => {
              const status = regelStatus(state, r.id);
              return (
                <li key={r.id} className="flex items-center gap-3 py-2" style={{ borderBottom: "1px solid var(--border)" }} data-testid={`dagbon-regel-${r.id}`}>
                  <div className="flex-1 min-w-0">
                    <p className="font-medium font-mono text-sm" style={{ color: "var(--text-primary)" }}>{regelLabel(r)}</p>
                    <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                      Gepland {r.gepland}
                      {r.id in state.ingediend && <> · Ingediend {state.ingediend[r.id]}</>}
                      {r.id in state.goedgekeurd && <> · Goedgekeurd {state.goedgekeurd[r.id]}</>}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <Pil status={status} />
                      {status === "goedgekeurd" && !isOrderklaar(status) && (
                        <span className="text-xs" style={{ color: "var(--warn-text)" }}>Niet orderklaar · geen afgesproken tarief</span>
                      )}
                    </div>
                  </div>
                  <input
                    type="text" inputMode="numeric" pattern="[0-9]*" maxLength={3} placeholder="–"
                    aria-label={`Werkelijk aantal ${regelLabel(r)}`}
                    value={state.invoer[r.id] ?? ""}
                    onChange={(e) => { setState(zetInvoer(state, r.id, e.target.value)); setMelding(null); }}
                    className="w-16 text-center font-mono text-lg rounded-lg"
                    style={{ height: 48, border: "1px solid var(--border-strong)", background: "var(--bg-base)", color: "var(--text-primary)" }}
                  />
                </li>
              );
            })}
          </ul>
        </div>
      ))}

      {kaart.teControleren.length > 0 && (
        <p className="flex items-start gap-2 text-sm rounded-lg p-3" style={{ background: "var(--bg-surface-2)", color: "var(--text-secondary)" }}>
          <Info size={16} aria-hidden className="mt-0.5 shrink-0" />
          <span>Te controleren: {kaart.teControleren.join(", ")} — staat in de bron, maar is geen geteld stuk.</span>
        </p>
      )}
      {afh && (
        <p className="flex items-start gap-2 text-sm rounded-lg p-3" style={{ background: "var(--bg-surface-2)", color: "var(--text-secondary)" }}>
          <Info size={16} aria-hidden className="mt-0.5 shrink-0" />
          <span>Afhankelijk van {afh.partij}: {afh.omschrijving} (bevestigd). Dit is geen toewijzing of bevoegdheid.</span>
        </p>
      )}

      <label className="block text-sm font-medium" style={{ color: "var(--text-primary)" }}>
        Wijziging of afwijking (optioneel)
        <textarea
          rows={2} maxLength={500} value={state.notitie[kaart.id] ?? ""}
          onChange={(e) => { setState(zetNotitie(state, kaart.id, e.target.value)); setMelding(null); }}
          className="mt-1 w-full rounded-lg p-2 text-sm font-normal"
          style={{ border: "1px solid var(--border-strong)", background: "var(--bg-base)", color: "var(--text-primary)" }}
        />
      </label>

      <dl className="grid grid-cols-3 gap-2 text-center" aria-label="Telling">
        {([["Gepland", t.gepland], ["Ingediend", t.regelsIngediend ? t.ingediend : null], ["Goedgekeurd", t.regelsGoedgekeurd ? t.goedgekeurd : null]] as const).map(([naam, n]) => (
          <div key={naam} className="rounded-lg py-2" style={{ background: "var(--bg-surface-2)" }}>
            <dt className="text-xs" style={{ color: "var(--text-muted)" }}>{naam}</dt>
            <dd className="font-mono text-lg font-semibold" style={{ color: "var(--text-primary)" }} data-testid={`telling-${naam.toLowerCase()}`}>{n ?? "–"}</dd>
          </div>
        ))}
      </dl>
      {state.ingediendeNotitie[kaart.id] && (
        <p className="text-sm italic" style={{ color: "var(--text-secondary)" }}>Ingediende notitie: “{state.ingediendeNotitie[kaart.id]}”</p>
      )}

      <button type="button" onClick={indienen} className="w-full flex items-center justify-center gap-2 rounded-xl font-semibold" style={{ height: 52, background: "var(--accent)", color: "var(--on-accent)" }}>
        <Send size={18} aria-hidden />Dien in
      </button>

      <div className="rounded-xl p-3 space-y-2" style={{ border: "1px dashed var(--border-strong)" }}>
        <p className="text-xs font-semibold uppercase" style={{ color: "var(--text-muted)", letterSpacing: "0.06em" }}>Kantoor · simulatie</p>
        <button type="button" onClick={goedkeuren} disabled={t.regelsIngediend === 0} className="w-full flex items-center justify-center gap-2 rounded-xl font-semibold disabled:opacity-50" style={{ height: 48, border: "1px solid var(--border-strong)", background: "var(--bg-surface)", color: "var(--text-primary)" }}>
          <ClipboardCheck size={18} aria-hidden />Keur ingediende aantallen goed
        </button>
      </div>

      <p role="status" aria-live="polite" className="min-h-[20px] flex items-center gap-1.5 text-sm" style={{ color: melding?.soort === "fout" ? "var(--danger)" : "var(--accent-dark)" }}>
        {melding && (melding.soort === "fout" ? <AlertTriangle size={16} aria-hidden /> : <CheckCircle2 size={16} aria-hidden />)}
        {melding?.tekst}
      </p>
    </section>
  );
}

/** Proef "Mijn dagbon": alleen voor managers, alleen testgegevens, alles blijft in het geheugen van dit scherm. */
export default function DagbonProef() {
  const [params, setParams] = useSearchParams();
  const dag = (PROEF_DAGEN as readonly string[]).includes(params.get("dag") ?? "") ? params.get("dag")! : PROEF_DAGEN[0];
  const toonFixture = params.get("fixture") === "1";
  const [state, setState] = useState<DagbonState>(LEGE_STATE);
  const kaarten = kaartenVoorDag(dag);
  const zet = (naam: string, waarde: string | null) => setParams((p) => { const n = new URLSearchParams(p); if (waarde === null) n.delete(naam); else n.set(naam, waarde); return n; }, { replace: true });
  const blok = TEST_MEERDAAGS_BLOK;

  return (
    <PageShell>
      <main className="px-4 pt-6 space-y-4 lg:max-w-[430px]">
        <header className="space-y-2">
          <h1 className="text-2xl font-semibold" style={{ color: "var(--text-primary)" }}>Mijn dagbon</h1>
          <p className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold" style={{ background: "#fef3c7", color: "var(--warn-text)", border: "1px solid #fcd34d" }}>
            <FlaskConical size={16} aria-hidden className="shrink-0" />Proef • alleen testgegevens • niets wordt opgeslagen
          </p>
          <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
            Voorbeeld van de dagkaart op de telefoon, Circet stukwerk. Niet gekoppeld aan een account, de planning, uren of orders.
          </p>
        </header>

        <div className="grid grid-cols-2 gap-2" role="group" aria-label="Kies een dag">
          {PROEF_DAGEN.map((d) => (
            <button key={d} type="button" aria-pressed={d === dag} onClick={() => zet("dag", d)} className="rounded-xl font-semibold capitalize"
              style={{ height: 52, border: `1px solid ${d === dag ? "var(--accent)" : "var(--border-strong)"}`, background: d === dag ? "var(--accent)" : "var(--bg-surface)", color: d === dag ? "var(--on-accent)" : "var(--text-primary)" }}>
              {dagKort(d)}
            </button>
          ))}
        </div>

        <p className="text-sm" style={{ color: "var(--text-secondary)" }} data-testid="dag-samenvatting">
          {stuks(geplandOpDag(dag))} gepland op {kaarten.length} {kaarten.length === 1 ? "locatie" : "locaties"}
        </p>

        {kaarten.map((k) => <Kaart key={k.id} kaart={k} state={state} setState={setState} />)}

        <label className="flex items-center gap-3 text-sm" style={{ minHeight: 48, color: "var(--text-secondary)" }}>
          <input type="checkbox" checked={toonFixture} onChange={(e) => zet("fixture", e.target.checked ? "1" : null)} style={{ width: 20, height: 20 }} />
          Toon testfixture: meerdaags blok
        </label>
        {toonFixture && blokRaaktDag(blok, dag) && (
          <section className="p-4 space-y-1 rounded-2xl" style={{ border: "2px dashed #fcd34d", background: "#fffbeb" }} aria-label="Testfixture meerdaags blok" data-testid="dagbon-fixture">
            <p className="text-xs font-semibold uppercase" style={{ color: "var(--warn-text)", letterSpacing: "0.06em" }}>Testfixture · fictief · geen echte opdracht</p>
            <p className="font-semibold" style={{ color: "var(--text-primary)" }}>{blok.locatie} — {blok.post}</p>
            <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
              Blok {dagKort(blok.van)} – {dagKort(blok.tot)} · totaal <span className="font-mono font-semibold">{stuks(blok.totaal)}</span>
            </p>
            <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
              Per dag: {blokDagAantal(blok, dag) ?? "geen verdeling bekend"}. Het totaal geldt één keer voor het hele blok en telt niet mee in het dagtotaal hierboven.
            </p>
          </section>
        )}

        <button type="button" onClick={() => setState(LEGE_STATE)} className="w-full rounded-xl text-sm font-semibold" style={{ height: 48, border: "1px solid var(--border-strong)", background: "var(--bg-surface)", color: "var(--text-secondary)" }}>
          Proef opnieuw beginnen
        </button>
      </main>
    </PageShell>
  );
}
