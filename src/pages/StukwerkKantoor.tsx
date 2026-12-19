import { foutTekst } from "@/lib/foutmelding";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { addDays, addWeeks, format, getISOWeek, parseISO, startOfISOWeek } from "date-fns";
import { nl } from "date-fns/locale";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { PageShell } from "@/components/PageShell";
import { useStukwerkKantoor, useStukwerkKantoorActies, type KantoorKlus } from "@/hooks/useStukwerk";
import { STUK_TYPE_VOLGORDE, typeNaam, type StukType, type StukwerkPlan } from "@/lib/stukwerk/notitie";
import { klusControle } from "@/lib/stukwerk/kantoorControle";
import { KantoorWeekproductie } from "@/components/stukwerk/KantoorWeekproductie";
import { KantoorBestek } from "@/components/stukwerk/KantoorBestek";
import { KantoorWeekstaten } from "@/components/stukwerk/KantoorWeekstaten";
import { KantoorTarieven } from "@/components/stukwerk/KantoorTarieven";
import { blokStatus, effectiefPlan, heeftExtra, magAkkoord, magMeerwerkBeoordelen, meldingOpen, planningVerschoven, type MeldingRegel } from "@/lib/stukwerk/regels";

const kaart = { background: "var(--bg-surface)", border: "1px solid var(--planning-border-soft)", borderRadius: 16 } as const;
const knop = { minHeight: 36, padding: "0 12px", borderRadius: 8, fontSize: 13, fontWeight: 600 } as const;
const fout = (e: unknown) => toast.error(foutTekst(e, "Opslaan lukte niet. Probeer het opnieuw."));
const dag = (d: string) => format(parseISO(d), "EEE d MMM", { locale: nl });

type Chip = { tekst: string; bg: string; ink: string };
const CHIP = {
  wacht: { tekst: "Nog niet doorgegeven", bg: "var(--bg-surface-2)", ink: "var(--text-muted)" },
  open: { tekst: "Nog melden bij uitvoerder", bg: "var(--warn-bg, #FBEFC9)", ink: "var(--warn-text)" },
  ok: { tekst: "Doorgegeven", bg: "var(--accent-light)", ink: "var(--accent)" },
  controle: { tekst: "Aantal controleren", bg: "var(--warn-bg, #FBEFC9)", ink: "var(--warn-text)" },
  blok: { tekst: "Blok · telt op de laatste dag", bg: "var(--bg-surface-2)", ink: "var(--text-muted)" },
  weg: { tekst: "Planning verwijderd", bg: "var(--bg-surface-2)", ink: "var(--text-muted)" },
} satisfies Record<string, Chip>;

function Teller({ label, waarde, eenheid, let: opvallen }: { label: string; waarde: number; eenheid?: string; let?: boolean }) {
  return (
    <div style={{ ...kaart, background: opvallen ? "var(--warn-bg, #FBEFC9)" : "var(--bg-surface)" }} className="px-4 py-3">
      <p className="text-xs" style={{ color: "var(--text-muted)" }}>{label}</p>
      <p style={{ fontSize: 24, fontWeight: 700, color: opvallen ? "var(--warn-text)" : "var(--text-primary)", fontFamily: "DM Mono, monospace" }}>
        {waarde}{eenheid && <span className="text-xs font-medium ml-1" style={{ color: "var(--text-muted)", fontFamily: "inherit" }}>{eenheid}</span>}
      </p>
    </div>
  );
}

type Filter = "alle" | "controle" | "mofcodes";
const FILTERS: { id: Filter; naam: string }[] = [{ id: "alle", naam: "Alle klussen" }, { id: "controle", naam: "Aantal controleren" }, { id: "mofcodes", naam: "Mofcodes nakijken" }];

/** De notitie zoals die in de planning staat, met wat alleen voor kantoor is. Dit scherm is alleen voor managers. */
function OrigineleNotitie({ klus, plan, open }: { klus: KantoorKlus; plan: StukwerkPlan | null; open?: boolean }) {
  if (!klus.rij?.notitie) return null;
  return (
    <details open={open} className="px-3 py-2 text-xs" style={{ borderTop: "1px solid var(--planning-border-soft)", color: "var(--text-secondary)" }}>
      <summary className="cursor-pointer font-semibold" style={{ minHeight: 28 }}>Originele notitie uit de planning</summary>
      <p className="whitespace-pre-wrap mt-1" style={{ color: "var(--text-primary)" }}>{klus.rij.notitie}</p>
      {!!plan?.intern.length && <p className="mt-2">Alleen voor kantoor, niet zichtbaar voor de monteur: {plan.intern.join(" · ")}</p>}
    </details>
  );
}

/** Kantoor vult het geplande aantal aan als de notitie niet zeker te lezen is. */
function GeplandInvullen({ klus, reden }: { klus: KantoorKlus; reden: string | null }) {
  const { corrigeer } = useStukwerkKantoorActies();
  const [waarden, setWaarden] = useState<Partial<Record<StukType, string>>>({});
  const regels = STUK_TYPE_VOLGORDE.map((t) => ({ type: t, aantal: Number(waarden[t] || 0) })).filter((r) => r.aantal > 0);
  return (
    <div className="p-3 space-y-3">
      <p className="text-sm" style={{ color: "var(--warn-text)" }}><strong>Oorzaak:</strong> {reden ?? "het aantal is niet zeker uit de planningsnotitie te halen"}.</p>
      <p className="text-sm" style={{ color: "var(--text-secondary)" }}>Vul het geplande aantal per type in. Daarna kan de monteur doorgeven. De notitie in de planning blijft ongewijzigd.</p>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {STUK_TYPE_VOLGORDE.map((t) => (
          <label key={t} className="text-xs flex flex-col gap-1" style={{ color: "var(--text-secondary)" }}>{typeNaam(t)}
            <input type="number" inputMode="numeric" min={0} max={999} value={waarden[t] ?? ""} onChange={(e) => setWaarden({ ...waarden, [t]: e.target.value })}
              className="rounded-lg px-2" style={{ height: 40, border: "1px solid var(--planning-border-soft)", background: "var(--bg-surface)", color: "var(--text-primary)" }} />
          </label>
        ))}
      </div>
      <button type="button" disabled={!regels.length || corrigeer.isPending} onClick={() => corrigeer.mutate({ planningId: klus.planning_id!, regels }, { onSuccess: () => toast.success("Gepland aantal vastgelegd"), onError: fout })}
        style={{ ...knop, background: "var(--accent)", color: "#fff", opacity: regels.length ? 1 : 0.5 }}>Gepland aantal vastleggen</button>
    </div>
  );
}

/** `geplandNu` is wat er nu gepland staat; null als dat niet zeker is of afwijkt van de melding. */
function Controle({ regel, klus, geplandNu }: { regel: MeldingRegel; klus: KantoorKlus; geplandNu: number | null }) {
  const { akkoord, meerwerk } = useStukwerkKantoorActies();
  const m = klus.melding!;
  const extra = heeftExtra(regel);
  const bezig = akkoord.isPending || meerwerk.isPending;
  // Zolang gepland niet vaststaat, beslist kantoor niets: eerst het nieuwe aantal overnemen of invullen.
  if (geplandNu === null) return regel.akkoord
    ? <button type="button" disabled={bezig} className="text-xs underline" style={{ color: "var(--warn-text)" }} onClick={() => akkoord.mutate({ regel, akkoord: false, geplandNu: regel.gepland }, { onError: fout })}>Akkoord intrekken</button>
    : <span className="text-xs" style={{ color: "var(--warn-text)" }}>Werk eerst het geplande aantal bij</span>;
  if (extra && !magMeerwerkBeoordelen(regel, m)) return <span className="text-xs" style={{ color: "var(--text-muted)" }}>Wacht op melding bij de uitvoerder</span>;
  return (
    <div className="flex flex-wrap gap-2">
      {extra && regel.meerwerk_status === "open" && (
        <>
          <button type="button" disabled={bezig} style={{ ...knop, background: "var(--accent-light)", color: "var(--accent)" }} onClick={() => meerwerk.mutate({ regel, status: "goedgekeurd" }, { onError: fout })}>Meerwerk goedkeuren</button>
          <button type="button" disabled={bezig} style={{ ...knop, background: "var(--danger-bg, #FDE7E7)", color: "var(--danger, #B42318)" }} onClick={() => meerwerk.mutate({ regel, status: "afgewezen" }, { onError: fout })}>Meerwerk afwijzen</button>
        </>
      )}
      {magAkkoord(regel, m) && (
        <button type="button" disabled={bezig} aria-pressed={regel.akkoord} onClick={() => akkoord.mutate({ regel, akkoord: !regel.akkoord, geplandNu }, { onError: fout })}
          style={{ ...knop, background: regel.akkoord ? "var(--accent-light)" : "var(--bg-surface)", color: regel.akkoord ? "var(--accent)" : "var(--text-primary)", border: `1px solid ${regel.akkoord ? "var(--accent-border)" : "var(--planning-border-soft)"}` }}>
          {regel.akkoord ? `Akkoord gegeven${regel.akkoord_aantal != null && regel.akkoord_aantal !== regel.uitgevoerd ? ` (${regel.akkoord_aantal})` : ""} · intrekken` : "Akkoord geven"}
        </button>
      )}
      {extra && regel.meerwerk_status !== "open" && !regel.akkoord && (
        <button type="button" disabled={bezig} className="text-xs underline" style={{ color: "var(--text-muted)" }} onClick={() => meerwerk.mutate({ regel, status: "open" }, { onError: fout })}>Meerwerkbesluit terugzetten</button>
      )}
    </div>
  );
}

function toelichting(regel: MeldingRegel, klus: KantoorKlus): { tekst: string; let: boolean } {
  const m = klus.melding!;
  const d = regel.uitgevoerd - regel.gepland;
  if (d < 0) return { tekst: `Reden: ${m.reden_minder || "–"}`, let: true };
  if (d > 0) {
    const mw = regel.meerwerk_status === "goedgekeurd" ? "meerwerk goedgekeurd" : regel.meerwerk_status === "afgewezen" ? "meerwerk afgewezen, telt niet mee" : "nog geen meerwerkbesluit";
    return { tekst: `${m.extra_gemeld ? `Gemeld bij uitvoerder: ${m.gemeld_bij}` : "Nog niet gemeld bij de uitvoerder"} · ${mw}`, let: !m.extra_gemeld };
  }
  return { tekst: "Volgens planning", let: false };
}

function KlusBlok({ klus, alle }: { klus: KantoorKlus; alle: KantoorKlus[] }) {
  const { overnemen } = useStukwerkKantoorActies();
  const { plan, blok, wachtBlok, controleren, mofcodes } = klusControle(klus, alle);
  const m = klus.melding;
  const chip: Chip = !klus.rij ? CHIP.weg : m ? (meldingOpen(m) ? CHIP.open : CHIP.ok) : wachtBlok ? CHIP.blok : plan?.controleren ? CHIP.controle : CHIP.wacht;
  const verschoven = m && plan && !plan.controleren ? planningVerschoven(plan.items.map((i) => ({ type: i.type, aantal: i.aantal })), m.regels) : [];
  // Besluiten kunnen alleen als de planning nog bestaat, zeker te lezen is en gelijk is aan de melding.
  const geplandVast = !!m && !!plan && !plan.controleren && verschoven.length === 0;
  const rijen: { type: StukType; gepland: number; regel: MeldingRegel | null }[] = m
    ? [...m.regels].sort((a, b) => STUK_TYPE_VOLGORDE.indexOf(a.type) - STUK_TYPE_VOLGORDE.indexOf(b.type)).map((r) => ({ type: r.type, gepland: r.gepland, regel: r }))
    : (plan?.items ?? []).map((i) => ({ type: i.type, gepland: i.aantal, regel: null }));

  return (
    <section style={kaart} className="overflow-hidden" aria-label={`${dag(klus.datum)} ${klus.locatie ?? klus.project_naam}`}>
      <header className="flex items-center gap-3 flex-wrap px-3 py-3" style={{ borderBottom: "1px solid var(--planning-border-soft)" }}>
        <span className="flex-1 min-w-0 text-sm font-bold" style={{ color: "var(--text-primary)" }}>
          <span className="capitalize">{dag(klus.datum)}</span> · {klus.locatie ?? klus.project_naam} · {plan?.montage ?? klus.activiteit ?? "Stukwerk"}
          <span className="block text-xs font-normal" style={{ color: "var(--text-muted)" }}>{klus.medewerker_naam}{blok ? ` · blok ${dag(blok.van)} – ${dag(blok.tot)}` : ""}</span>
        </span>
        <span className="text-[11px] font-bold rounded-lg px-2 py-1" style={{ background: chip.bg, color: chip.ink }}>{chip.tekst}</span>
      </header>

      {wachtBlok ? (
        <p className="p-3 text-sm" style={{ color: "var(--text-muted)" }}>Dit blok wordt één keer doorgegeven, op {dag(blok!.laatsteDag)}. De aantallen tellen daar.</p>
      ) : plan?.controleren && !m ? (
        <GeplandInvullen klus={klus} reden={plan.controleReden} />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm" style={{ minWidth: 640 }}>
            <thead>
              <tr className="text-xs text-left" style={{ color: "var(--text-muted)" }}>
                <th scope="col" className="px-3 py-2 font-semibold">Type</th>
                <th scope="col" className="px-3 py-2 font-semibold text-right">Gepland</th>
                <th scope="col" className="px-3 py-2 font-semibold text-right">Uitgevoerd</th>
                <th scope="col" className="px-3 py-2 font-semibold text-right">Verschil</th>
                <th scope="col" className="px-3 py-2 font-semibold">Toelichting</th>
                <th scope="col" className="px-3 py-2 font-semibold">Controle</th>
              </tr>
            </thead>
            <tbody>
              {rijen.map(({ type, gepland, regel }) => {
                const d = regel ? regel.uitgevoerd - regel.gepland : 0;
                const t = regel ? toelichting(regel, klus) : null;
                return (
                  <tr key={type} style={{ borderTop: "1px solid var(--planning-border-soft)", color: "var(--text-primary)" }}>
                    <th scope="row" className="px-3 py-2.5 text-left font-semibold">{typeNaam(type)}</th>
                    <td className="px-3 py-2.5 text-right" style={{ fontFamily: "DM Mono, monospace" }}>{gepland || "–"}</td>
                    <td className="px-3 py-2.5 text-right font-bold" style={{ fontFamily: "DM Mono, monospace" }}>{regel ? regel.uitgevoerd : "–"}</td>
                    <td className="px-3 py-2.5 text-right font-bold" style={{ fontFamily: "DM Mono, monospace", color: d < 0 ? "var(--warn-text)" : d > 0 ? "var(--info-text, #4A3FB8)" : "var(--accent)" }}>{regel ? (d === 0 ? "0" : `${d > 0 ? "+" : "−"}${Math.abs(d)}`) : ""}</td>
                    <td className="px-3 py-2.5" style={{ color: t?.let ? "var(--warn-text)" : "var(--text-secondary)" }}>{t?.tekst ?? ""}</td>
                    <td className="px-3 py-2.5">{regel ? <Controle regel={regel} klus={klus} geplandNu={geplandVast ? regel.gepland : null} /> : <span className="text-xs" style={{ color: "var(--text-muted)" }}>Wacht op {klus.medewerker_naam.split(" ")[0]}</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {mofcodes.length > 0 && (
        <p className="px-3 py-2 text-sm" role="note" style={{ borderTop: "1px solid var(--planning-border-soft)", background: "var(--warn-bg, #FBEFC9)", color: "var(--warn-text)" }}>
          <strong>Mofcodes nakijken:</strong> {mofcodes.map((s) => s.tekst).join("; ")}. Dit is alleen een signaal: de aantallen blijven zoals gepland en codes worden niet naar een ander type verplaatst.
        </p>
      )}
      {plan && plan.overig.length > 0 && !wachtBlok && <p className="px-3 py-2 text-xs" style={{ color: "var(--text-muted)", borderTop: "1px solid var(--planning-border-soft)" }}>Overige werkzaamheden: {plan.overig.join(", ")}</p>}
      {m && plan?.controleren && <div style={{ borderTop: "1px solid var(--planning-border-soft)" }}><GeplandInvullen klus={klus} reden={plan.controleReden} /></div>}
      {!wachtBlok && <OrigineleNotitie klus={klus} plan={plan} open={controleren} />}
      {m && !klus.rij && <p className="px-3 py-2 text-xs" style={{ color: "var(--warn-text)", borderTop: "1px solid var(--planning-border-soft)" }}>De planning van deze klus is verwijderd; het geplande aantal is niet meer te controleren.</p>}
      {m && verschoven.length > 0 && (
        <div className="px-3 py-2 flex items-center gap-3 flex-wrap text-sm" style={{ borderTop: "1px solid var(--planning-border-soft)", background: "var(--warn-bg, #FBEFC9)", color: "var(--warn-text)" }}>
          <span className="flex-1">Planning gewijzigd na doorgeven: {verschoven.map((v) => `${typeNaam(v.type)} was ${v.was}, nu ${v.nu}`).join("; ")}.</span>
          <button type="button" disabled={overnemen.isPending} style={{ ...knop, background: "var(--bg-surface)", color: "var(--text-primary)", border: "1px solid var(--planning-border-soft)" }}
            onClick={() => overnemen.mutate({ meldingId: m.id, regels: plan!.items.map((i) => ({ type: i.type, gepland: i.aantal })) }, { onSuccess: () => toast.success("Nieuw gepland aantal overgenomen"), onError: fout })}>Nieuw aantal overnemen</button>
        </div>
      )}
    </section>
  );
}

export default function StukwerkKantoor() {
  const [params, setParams] = useSearchParams();
  const ruw = params.get("week");
  const start = startOfISOWeek(ruw && /^\d{4}-\d{2}-\d{2}$/.test(ruw) ? parseISO(ruw) : new Date());
  const van = format(start, "yyyy-MM-dd");
  const tot = format(addDays(start, 6), "yyyy-MM-dd");
  // Ruimer ophalen zodat een blok dat over de weekgrens loopt compleet is.
  const { data = [], isLoading, isError, refetch } = useStukwerkKantoor(format(addDays(start, -21), "yyyy-MM-dd"), format(addDays(start, 27), "yyyy-MM-dd"));
  const heleWeek = data.filter((k) => k.datum >= van && k.datum <= tot);
  // Klussen met bestekposten worden per post geregistreerd en tellen hier niet nog eens per type.
  const week = heleWeek.filter((k) => !k.bestek);
  const perPost = heleWeek.length - week.length;
  const zetWeek = (d: Date) => setParams((p) => { const n = new URLSearchParams(p); n.set("week", format(d, "yyyy-MM-dd")); n.delete("type"); return n; }, { replace: true });
  type Tab = "klussen" | "bestek" | "weekstaten" | "week" | "tarieven";
  const TABS: { id: Tab; naam: string }[] = [{ id: "klussen", naam: "Klussen" }, { id: "bestek", naam: "Bestekposten" }, { id: "weekstaten", naam: "Weekstaten en orders" }, { id: "week", naam: "Weekproductie" }, { id: "tarieven", naam: "Tarieven" }];
  const ruwTab = params.get("tab");
  const tab: Tab = TABS.some((t) => t.id === ruwTab) ? (ruwTab as Tab) : "klussen";
  const weekTab = tab === "week";
  const zetTab = (t: Tab) => setParams((p) => { const n = new URLSearchParams(p); if (t === "klussen") n.delete("tab"); else n.set("tab", t); if (t !== "week") { n.delete("type"); n.delete("monteur"); } return n; }, { replace: true });

  const tel = { gepland: 0, gedaan: 0, afwijkingen: 0, open: 0 };
  week.forEach((k) => {
    const m = k.melding;
    if (m) {
      m.regels.forEach((r) => { tel.gepland += r.gepland; tel.gedaan += r.uitgevoerd; if (r.uitgevoerd !== r.gepland) tel.afwijkingen++; });
      if (meldingOpen(m)) tel.open++;
    } else if (k.rij) {
      const b = blokStatus(k.rij, data.filter((x) => x.rij && x.medewerker_id === k.medewerker_id).map((x) => x.rij!));
      if (!b || b.isLaatsteDag) effectiefPlan(k.rij).items.forEach((i) => { tel.gepland += i.aantal; });
    }
  });
  const namen = [...new Set(week.map((k) => k.medewerker_naam))];
  const controles = new Map(week.map((k) => [k.sleutel, klusControle(k, data)]));
  const aantal: Record<Filter, number> = {
    alle: week.length,
    controle: week.filter((k) => controles.get(k.sleutel)!.controleren).length,
    mofcodes: week.filter((k) => controles.get(k.sleutel)!.mofcodes.length > 0).length,
  };
  const ruwFilter = params.get("toon");
  const filter: Filter = ruwFilter === "controle" || ruwFilter === "mofcodes" ? ruwFilter : "alle";
  const zetFilter = (f: Filter) => setParams((p) => { const n = new URLSearchParams(p); if (f === "alle") n.delete("toon"); else n.set("toon", f); return n; }, { replace: true });
  const zichtbaar = week.filter((k) => filter === "alle" || (filter === "controle" ? controles.get(k.sleutel)!.controleren : controles.get(k.sleutel)!.mofcodes.length > 0));

  return (
    <PageShell mobileConstrained={false}>
      <div className="space-y-4 p-4 lg:p-6" style={{ maxWidth: weekTab ? 1280 : 1100 }}>
        <header className="flex items-start gap-3 flex-wrap">
          <div className="flex-1 min-w-0">
            <h1 style={{ fontSize: 22, fontWeight: 700, color: "var(--text-primary)" }}>Stukwerk Circet</h1>
            <p className="text-sm" style={{ color: "var(--text-muted)" }}>{namen.length ? `${namen.join(", ")} · ` : ""}aantallen en bestekposten controleren, weekstaten, orders en productiestaat</p>
          </div>
          <div className="flex items-center gap-1">
            <button type="button" aria-label="Vorige week" onClick={() => zetWeek(addWeeks(start, -1))} className="inline-flex items-center justify-center rounded-xl" style={{ width: 44, height: 44, ...kaart }}><ChevronLeft size={18} /></button>
            <span className="px-3 text-sm font-bold" style={{ color: "var(--text-primary)", fontFamily: "DM Mono, monospace" }}>Week {getISOWeek(start)} · {format(start, "d")} – {format(addDays(start, 4), "d MMM", { locale: nl })}</span>
            <button type="button" aria-label="Volgende week" onClick={() => zetWeek(addWeeks(start, 1))} className="inline-flex items-center justify-center rounded-xl" style={{ width: 44, height: 44, ...kaart }}><ChevronRight size={18} /></button>
          </div>
        </header>

        <div role="tablist" aria-label="Weergave" className="flex flex-wrap gap-1 p-1 rounded-xl" style={{ background: "var(--bg-surface-2)" }}>
          {TABS.map((t) => (
            <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => zetTab(t.id)} className="rounded-lg px-4 text-sm"
              style={{ minHeight: 40, fontWeight: tab === t.id ? 700 : 600, background: tab === t.id ? "var(--bg-surface)" : "transparent", color: tab === t.id ? "var(--text-primary)" : "var(--text-muted)", border: tab === t.id ? "1px solid var(--planning-border-soft)" : "1px solid transparent" }}>{t.naam}</button>
          ))}
        </div>

        {weekTab ? <KantoorWeekproductie weekStart={van} />
          : tab === "bestek" ? (isLoading ? <div style={{ ...kaart, minHeight: 160 }} aria-busy="true" /> : isError ? <div style={kaart} className="p-4 text-sm" role="alert">Het stukwerk kon niet worden geladen. Controleer de verbinding. <button type="button" className="underline ml-1" onClick={() => refetch()}>Opnieuw proberen</button></div> : <KantoorBestek van={van} tot={tot} klussen={heleWeek} alle={data} />)
          : tab === "weekstaten" ? <KantoorWeekstaten weekStart={van} weekEind={tot} />
          : tab === "tarieven" ? <KantoorTarieven />
          : <>
        {perPost > 0 && <p className="text-sm rounded-xl px-4 py-3" style={{ background: "var(--bg-surface-2)", color: "var(--text-secondary)" }}>{perPost} {perPost === 1 ? "klus wordt" : "klussen worden"} per bestekpost geregistreerd en {perPost === 1 ? "staat" : "staan"} bij <button type="button" className="underline font-semibold" onClick={() => zetTab("bestek")}>Bestekposten</button>, niet hier.</p>}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Teller label="Gepland" waarde={tel.gepland} eenheid="stuks" />
          <Teller label="Doorgegeven" waarde={tel.gedaan} eenheid="stuks" />
          <Teller label="Afwijkingen" waarde={tel.afwijkingen} />
          <Teller label="Nog te melden" waarde={tel.open} let={tel.open > 0} />
        </div>

        {isLoading ? <div style={{ ...kaart, minHeight: 160 }} aria-busy="true" />
          : isError ? <div style={kaart} className="p-4 text-sm">Het stukwerk kon niet worden geladen. Controleer de verbinding. <button type="button" className="underline ml-1" onClick={() => refetch()}>Opnieuw proberen</button></div>
          : week.length === 0 ? <div style={kaart} className="p-4 text-sm" >Geen stukwerk gepland in deze week.</div>
          : <>
            <div role="group" aria-label="Klussen filteren" className="flex flex-wrap gap-2">
              {FILTERS.map((f) => {
                const aan = filter === f.id, let_op = f.id !== "alle" && aantal[f.id] > 0;
                return (
                  <button key={f.id} type="button" aria-pressed={aan} onClick={() => zetFilter(f.id)} className="rounded-xl px-3 text-sm inline-flex items-center gap-2"
                    style={{ minHeight: 40, fontWeight: 600, background: aan ? "var(--accent-light)" : "var(--bg-surface)", color: aan ? "var(--accent)" : "var(--text-primary)", border: `1px solid ${aan ? "var(--accent-border)" : "var(--planning-border-soft)"}` }}>
                    {f.naam}
                    <span className="rounded-md px-1.5" style={{ fontFamily: "DM Mono, monospace", fontSize: 12, background: let_op ? "var(--warn-bg, #FBEFC9)" : "var(--bg-surface-2)", color: let_op ? "var(--warn-text)" : "var(--text-muted)" }}>{aantal[f.id]}</span>
                  </button>
                );
              })}
            </div>
            {filter === "controle" && <p className="text-sm" style={{ color: "var(--text-secondary)" }}>Bij deze klussen is het geplande aantal niet zeker uit de notitie te halen. De monteur kan pas doorgeven nadat je het aantal hebt vastgelegd. Een blok staat hier één keer, op de laatste dag.</p>}
            {filter === "mofcodes" && <p className="text-sm" style={{ color: "var(--text-secondary)" }}>Bij deze klussen sluiten de mofcodes niet aan op het geplande aantal, of ontbreken ze. De monteur kan gewoon doorgeven.</p>}
            {zichtbaar.length === 0
              ? <div style={kaart} className="p-4 text-sm">{filter === "controle" ? "Geen klussen om te controleren in deze week." : "Geen klussen met afwijkende of ontbrekende mofcodes in deze week."}</div>
              : zichtbaar.map((k) => <KlusBlok key={k.sleutel} klus={k} alle={data} />)}
          </>}

        <p className="text-sm rounded-xl px-4 py-3" style={{ background: "var(--bg-surface-2)", color: "var(--text-secondary)", lineHeight: 1.45 }}>
          Gemeld bij de uitvoerder is nog geen goedkeuring. Extra stuks tellen pas mee na een goedgekeurd meerwerkbesluit en akkoord. Met Meerwerk goedkeuren of afwijzen leg jij het besluit vast; Werkboek registreert niet wie bij Circet heeft besloten. Uren staan hier niet: die vind je in het Urenrapport.
        </p>
        </>}
      </div>
    </PageShell>
  );
}
