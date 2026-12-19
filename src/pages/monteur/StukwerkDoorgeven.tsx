import { foutTekst } from "@/lib/foutmelding";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNietHerladen } from "@/hooks/useNietHerladen";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { addDays, format, parseISO } from "date-fns";
import { nl } from "date-fns/locale";
import { ChevronRight, Minus, Plus } from "lucide-react";
import { toast } from "sonner";
import { MonteurShell } from "@/components/monteur/MonteurShell";
import { GeplandeStuks, blokLabel } from "@/components/monteur/StukwerkKlusKaart";
import { useMijnPlanning } from "@/hooks/useMonteurData";
import { useMijnMeldingen, useMijnStukwerk, useStukwerkDoorgeven } from "@/hooks/useStukwerk";
import { locatieVan } from "@/lib/monteurView";
import { STUK_TYPE_VOLGORDE, aantalMetNaam, typeNaam, type StukType } from "@/lib/stukwerk/notitie";
import { afgehandeld, blokStatus, doorgeefHints, effectiefPlan, maakLijnen, meldingOpen, verschilTekst, type Uitkomst } from "@/lib/stukwerk/regels";
import { statusRegels } from "@/lib/stukwerk/statusTekst";
import { geldigeDatum } from "@/lib/datumNL";
import { klusPad, klusTerugPad, leesPlanningContext } from "@/lib/monteurNavigatie";
import { BestekKlus, type InvoerStand } from "@/components/monteur/BestekKlus";
import { useBestekcodes, useMijnBestek, useMijnPrijsstatus, useMijnWeekstaten } from "@/hooks/useBestek";
import { weekStartVan } from "@/lib/stukwerk/weekproductie";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const OPTIES: { m: Uitkomst; label: string; uitleg: string }[] = [
  { m: "plan", label: "Volgens planning", uitleg: "Je hebt precies de geplande aantallen uitgevoerd." },
  { m: "aanpassen", label: "Aantallen aanpassen", uitleg: "Minder, meer of een ander type. Dat kan ook tegelijk." },
];
const veld = { borderRadius: 12, border: "1px solid #4A6F96", background: "#123459", color: "#fff", fontSize: 15 } as const;

function Scherm({ titel, sub, terug, children, voet }: { titel: string; sub?: string; terug: string; children: React.ReactNode; voet?: React.ReactNode }) {
  return (
    <MonteurShell titel={titel} sub={sub} terug={terug} terugLabel={terug.startsWith("/mijn-weekproductie") ? "Terug naar productie" : "Terug naar planning"} nav={voet ? null : undefined} voet={voet}>
      <div className="flex flex-col gap-4 pb-6">{children}</div>
    </MonteurShell>
  );
}

export default function StukwerkDoorgeven() {
  const { planningId = "" } = useParams();
  const [params] = useSearchParams();
  const datum = geldigeDatum(params.get("datum")) ?? "";
  const geldig = UUID.test(planningId) && !!datum;
  const basis = geldig ? parseISO(datum) : new Date();
  const van = format(addDays(basis, -31), "yyyy-MM-dd");
  const tot = format(addDays(basis, 31), "yyyy-MM-dd");
  const vandaag = format(new Date(), "yyyy-MM-dd");
  // Terug naar waar je vandaan kwam (Planning of Productie), met dezelfde dag, maand en week.
  const terug = geldig ? klusTerugPad(params) : "/planning";

  const plan = useMijnPlanning(geldig ? datum : vandaag, geldig ? datum : vandaag);
  const stuk = useMijnStukwerk(van, tot);
  const rij = stuk.data?.find((r) => r.planning_id === planningId) ?? null;
  const meldingen = useMijnMeldingen(rij ? [rij.planning_id] : []);
  const melding = meldingen.data?.[0] ?? null;
  const { doorgeven, alsnogGemeld } = useStukwerkDoorgeven();
  // Heeft kantoor bestekposten gepland, dan vul je de klus per post in en niet per type: zo telt niets dubbel.
  const bestek = useMijnBestek(datum, datum, geldig);
  const bestekRegels = (bestek.data ?? []).filter((r) => r.planning_id === planningId);
  const codes = useBestekcodes(bestekRegels.length > 0);
  const weekStart = geldig ? weekStartVan(datum) : "";
  const weekstaten = useMijnWeekstaten(weekStart, weekStart, bestekRegels.length > 0);
  const prijsstatus = useMijnPrijsstatus(bestekRegels.length > 0);

  const [uitkomst, setUitkomst] = useState<Uitkomst | null>(null);
  const [act, setAct] = useState<Partial<Record<StukType, number>>>({});
  const [reden, setReden] = useState("");
  const [gemeld, setGemeld] = useState<boolean | null>(null);
  const [bijWie, setBijWie] = useState("");
  const [toevoegen, setToevoegen] = useState(false);
  const [wijzigen, setWijzigen] = useState(false);
  const [alsnog, setAlsnog] = useState("");

  // Invoer die nog niet is doorgegeven: de app herlaadt dan niet vanzelf en ververst dit scherm niet op de achtergrond.
  useNietHerladen(uitkomst !== null || wijzigen || alsnog.trim().length > 0, "stukwerkinvoer");
  // Het bestekformulier blijft staan zolang er niet-opgeslagen invoer in staat; na opslaan volgt het de nieuwe gegevens.
  const [vast, setVast] = useState<number | null>(null);
  const [naOpslaan, setNaOpslaan] = useState<number | null>(null);
  const opgehaald = useRef(0);
  opgehaald.current = bestek.dataUpdatedAt;
  const bijInvoerStand = useCallback((stand: InvoerStand) => {
    if (stand === "schoon") { setVast(null); setNaOpslaan(null); return; }
    setVast((v) => v ?? opgehaald.current);
    if (stand === "opgeslagen") setNaOpslaan(opgehaald.current);
  }, []);
  useEffect(() => {
    if (naOpslaan !== null && bestek.dataUpdatedAt !== naOpslaan) { setVast(null); setNaOpslaan(null); }
  }, [naOpslaan, bestek.dataUpdatedAt]);

  const gepland = useMemo(() => (rij ? effectiefPlan(rij) : null), [rij]);
  const geplandItems = gepland?.items ?? [];
  const lijnen = useMemo(() => maakLijnen(geplandItems.map((i) => ({ type: i.type, aantal: i.aantal })), uitkomst === "plan" ? {} : act), [geplandItems, act, uitkomst]);

  // Wijzigen begint met wat er eerder is doorgegeven.
  useEffect(() => {
    if (!wijzigen || !melding) return;
    setUitkomst(melding.regels.some((r) => r.uitgevoerd !== r.gepland) ? "aanpassen" : "plan");
    setAct(Object.fromEntries(melding.regels.map((r) => [r.type, r.uitgevoerd])));
    setReden(melding.reden_minder ?? "");
    setGemeld(melding.extra_gemeld);
    setBijWie(melding.gemeld_bij ?? "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wijzigen]);

  if (!geldig) return <Scherm titel="Aantallen doorgeven" terug="/planning"><div className="md-groep p-4" style={{ fontSize: 15 }}>Deze klus is niet gevonden. Ga terug naar Planning en open de klus opnieuw.</div></Scherm>;
  const regel = plan.data?.regels.find((r) => r.id === planningId);
  const sub = `${format(parseISO(datum), "EEE d MMM", { locale: nl })} · ${regel ? (locatieVan(regel) ?? regel.project_naam) : ""}`;
  if (stuk.isLoading || plan.isLoading || meldingen.isLoading) return <Scherm titel="Aantallen doorgeven" sub={sub} terug={terug}><div className="md-groep" style={{ minHeight: 200 }} aria-busy="true" /></Scherm>;
  if (bestek.isLoading || (bestekRegels.length > 0 && (codes.isLoading || weekstaten.isLoading))) return <Scherm titel="Aantallen doorgeven" sub={sub} terug={terug}><div className="md-groep" style={{ minHeight: 200 }} aria-busy="true" /></Scherm>;
  if (bestek.isError || (bestekRegels.length > 0 && (codes.isError || weekstaten.isError))) return <Scherm titel="Aantallen doorgeven" sub={sub} terug={terug}><div className="md-groep p-4"><p style={{ fontSize: 15 }}>De klus kon niet worden geladen. Controleer je verbinding.</p><button type="button" className="md-btn-sec w-full mt-3" onClick={() => { bestek.refetch(); codes.refetch(); weekstaten.refetch(); }}>Opnieuw proberen</button></div></Scherm>;
  if (bestekRegels.length > 0) {
    const og = bestekRegels[0].opdrachtgever_id;
    return <BestekKlus key={`${planningId}-${vast ?? bestek.dataUpdatedAt}`} onStand={bijInvoerStand} planningId={planningId} datum={datum} regels={bestekRegels} codes={(codes.data ?? []).filter((c) => c.opdrachtgever_id === og)}
      weekstaat={(weekstaten.data ?? []).find((w) => w.opdrachtgever_id === og) ?? null} sub={sub} terug={terug} opdrachtgever={regel?.opdrachtgever_naam ?? "de opdrachtgever"} prijzenVrij={(prijsstatus.data ?? []).includes(og)} />;
  }
  if (stuk.isError || meldingen.isError) return <Scherm titel="Aantallen doorgeven" sub={sub} terug={terug}><div className="md-groep p-4"><p style={{ fontSize: 15 }}>De klus kon niet worden geladen. Controleer je verbinding.</p><button className="md-btn-sec mt-3" onClick={() => { stuk.refetch(); meldingen.refetch(); }}>Opnieuw proberen</button></div></Scherm>;
  if (!rij || !gepland) return <Scherm titel="Aantallen doorgeven" terug={terug}><div className="md-groep p-4" style={{ fontSize: 15 }}>Deze klus staat niet meer in je planning. Vraag je planner als dit niet klopt.</div></Scherm>;

  const blok = blokStatus(rij, stuk.data ?? []);
  const opdrachtgever = regel?.opdrachtgever_naam ?? "Circet";
  const geplandBlok = (
    <section className="md-groep p-4" aria-label="Gepland">
      <p className="mb-2" style={{ fontSize: 13, color: "#9DB8D6" }}>Gepland · {gepland.montage ?? rij.activiteit ?? "Stukwerk"}{blok ? ` · ${blokLabel(blok.van, blok.tot)}, samen` : ""}</p>
      <GeplandeStuks plan={gepland} />
    </section>
  );

  // ── Al doorgegeven ──────────────────────────────────────────────
  if (melding && !wijzigen) {
    const open = meldingOpen(melding);
    const vast = afgehandeld(melding);
    const minder = melding.regels.some((r) => r.uitgevoerd < r.gepland), meer = melding.regels.some((r) => r.uitgevoerd > r.gepland);
    return (
      <Scherm titel="Aantallen doorgeven" sub={sub} terug={terug} voet={vast
        ? <p className="text-center" style={{ fontSize: 13, color: "#C9DDF2" }}>Kantoor heeft deze klus beoordeeld. Wijzigen kan niet meer.</p>
        : <button type="button" className="md-btn-sec w-full" style={{ minHeight: 52 }} onClick={() => setWijzigen(true)}>Wijzigen</button>}>
        {geplandBlok}
        <section className="rounded-2xl p-4 flex flex-col gap-2" style={{ background: "rgba(24,168,74,0.16)", border: "1px solid rgba(24,168,74,0.5)" }}>
          <h2 style={{ fontSize: 15, fontWeight: 500, color: "#7BD99A" }}>Doorgegeven · {format(parseISO(melding.updated_at), "EEE d MMM, HH:mm", { locale: nl })}</h2>
          {melding.regels.map((r) => (
            <div key={r.id} className="flex" style={{ fontSize: 15 }}>
              <span className="flex-1">{typeNaam(r.type)}</span>
              <span className="md-num" style={{ fontWeight: 500 }}>{r.uitgevoerd}{r.uitgevoerd !== r.gepland ? ` (gepland ${r.gepland})` : ""}</span>
            </div>
          ))}
          {minder && melding.reden_minder && <p style={{ fontSize: 13, color: "#C9DDF2" }}>Reden: {melding.reden_minder}</p>}
          {meer && melding.extra_gemeld && <p style={{ fontSize: 13, color: "#C9DDF2" }}>Extra werk gemeld bij uitvoerder: {melding.gemeld_bij}</p>}
        </section>
        <section className="md-groep p-4 flex flex-col gap-1.5" aria-label="Status">
          <p style={{ fontSize: 13, color: "#9DB8D6" }}>Status</p>
          {statusRegels(melding, opdrachtgever).map((t) => <p key={t} style={{ fontSize: 15, lineHeight: 1.45, color: "#C9DDF2" }}>{t}</p>)}
        </section>
        {open && (
          <section className="rounded-2xl p-4 flex flex-col gap-2" style={{ background: "rgba(245,180,0,0.12)", border: "1px solid rgba(245,180,0,0.45)" }}>
            <h2 style={{ fontSize: 15, fontWeight: 500, color: "#F5B400" }}>Je moet het extra werk nog melden bij de uitvoerder van {opdrachtgever}</h2>
            <p style={{ fontSize: 13, lineHeight: 1.45, color: "#C9DDF2" }}>Meld het bij de uitvoerder en vul hier in bij wie. Pas daarna kan kantoor het meerwerkbesluit vastleggen.</p>
            <label className="flex flex-col gap-1.5" style={{ fontSize: 13, color: "#C9DDF2" }}>Bij wie heb je het gemeld?
              <input value={alsnog} onChange={(e) => setAlsnog(e.target.value)} maxLength={120} placeholder="Naam van de uitvoerder" className="px-3" style={{ ...veld, height: 48 }} />
            </label>
            <button type="button" className="md-btn-sec w-full" style={{ minHeight: 48 }} disabled={!alsnog.trim() || alsnogGemeld.isPending}
              onClick={() => alsnogGemeld.mutate({ meldingId: melding.id, bijWie: alsnog.trim() }, { onSuccess: () => { setAlsnog(""); toast.success("Melding bij de uitvoerder vastgelegd"); }, onError: (e) => toast.error(foutTekst(e, "De melding is niet opgeslagen. Controleer je verbinding en probeer het opnieuw.")) })}>
              Melding vastleggen
            </button>
          </section>
        )}
      </Scherm>
    );
  }

  // ── Niet te doorgeven: toekomst, blok of nog te controleren ─────
  const blokkade = datum > vandaag ? "Aantallen doorgeven kan vanaf de werkdag zelf."
    : blok && !blok.isLaatsteDag ? `Je geeft de aantallen van dit blok één keer door, op ${format(parseISO(blok.laatsteDag), "EEE d MMM", { locale: nl })}.`
    : gepland.controleren ? null : null;
  if (blokkade || gepland.controleren) {
    // Bij een blok: door naar precies de klus van de laatste dag, met dezelfde weg terug.
    const c = leesPlanningContext(params);
    const naarLaatste = blok && !blok.isLaatsteDag && blok.laatsteId !== rij.planning_id
      ? klusPad(blok.laatsteId, blok.laatsteDag, params.get("van") === "productie"
        ? { van: "productie", week: geldigeDatum(params.get("week")), dag: c.dag, maand: c.maand }
        : { maand: c.maand, dag: c.dag ?? datum })
      : null;
    return (
      <Scherm titel="Aantallen doorgeven" sub={sub} terug={terug}>
        {geplandBlok}
        {blokkade && <div className="md-groep p-4" style={{ fontSize: 15, color: "#C9DDF2" }}>{blokkade}</div>}
        {naarLaatste && (
          <Link to={naarLaatste} className="md-groep px-4 flex items-center justify-between" style={{ minHeight: 52, fontSize: 15, fontWeight: 500, color: "#7BD99A" }}>
            <span>Open de klus van <span className="capitalize">{format(parseISO(blok!.laatsteDag), "EEE d MMM", { locale: nl })}</span></span><ChevronRight size={18} strokeWidth={2} aria-hidden />
          </Link>
        )}
      </Scherm>
    );
  }

  // ── Invullen ────────────────────────────────────────────────────
  // De lijnen komen steeds uit de planning van nu: verandert het geplande aantal, dan rekent het verschil direct mee.
  const bewerken = uitkomst === "aanpassen";
  const heeftMinder = lijnen.some((l) => l.verschil < 0), heeftMeer = lijnen.some((l) => l.verschil > 0);
  const hints = doorgeefHints({ uitkomst, lijnen, reden, gemeld, bijWie });
  const verschillen = lijnen.map(verschilTekst).filter(Boolean) as string[];
  const nogToeTeVoegen = STUK_TYPE_VOLGORDE.filter((t) => !lijnen.some((l) => l.type === t));
  const zet = (t: StukType, n: number) => setAct((a) => ({ ...a, [t]: Math.max(0, Math.min(999, n)) }));
  const kies = (m: Uitkomst) => { setUitkomst(m); setToevoegen(false); if (m === "plan") setAct({}); };
  const verstuur = () => {
    if (hints.length || doorgeven.isPending) return;
    doorgeven.mutate({
      planningId: rij.planning_id,
      regels: lijnen.map((l) => ({ type: l.type, gepland: l.gepland, uitgevoerd: l.uitgevoerd })),
      reden: heeftMinder ? reden.trim() : "", gemeld: heeftMeer ? gemeld : null, bijWie: heeftMeer && gemeld ? bijWie.trim() : "",
    }, { onSuccess: () => { setWijzigen(false); toast.success("Aantallen doorgegeven"); }, onError: (e) => toast.error(foutTekst(e, "De aantallen zijn niet doorgegeven. Controleer je verbinding en probeer het opnieuw.")) });
  };
  const stapKnop = { width: 48, height: 48, background: "#1A4675" } as const;

  return (
    <Scherm titel="Aantallen doorgeven" sub={sub} terug={terug} voet={<>
      {hints.map((h) => <p key={h} className="text-center" style={{ fontSize: 13, color: "#C9DDF2" }}>{h}</p>)}
      <button type="button" className="md-btn-primair w-full" style={{ minHeight: 52 }} disabled={hints.length > 0 || doorgeven.isPending} onClick={verstuur}>{doorgeven.isPending ? "Bezig…" : "Aantallen doorgeven"}</button>
    </>}>
      {geplandBlok}
      <section className="flex flex-col gap-2">
        <h2 style={{ fontSize: 15, fontWeight: 500 }}>Hoeveel heb je uitgevoerd?</h2>
        {OPTIES.map((o) => (
          <button key={o.m} type="button" aria-pressed={uitkomst === o.m} onClick={() => kies(o.m)} className="px-4 py-2.5 text-left rounded-2xl flex flex-col justify-center"
            style={{ minHeight: 60, background: uitkomst === o.m ? "#18A84A" : "#123459", color: uitkomst === o.m ? "#081C33" : "#fff" }}>
            <span style={{ fontSize: 15, fontWeight: 500 }}>{o.label}</span>
            <span style={{ fontSize: 13, color: uitkomst === o.m ? "#081C33" : "#C9DDF2" }}>{o.uitleg}</span>
          </button>
        ))}
      </section>

      {uitkomst === "plan" && <p style={{ fontSize: 15, color: "#C9DDF2", lineHeight: 1.45 }}>Je bevestigt de geplande aantallen: {geplandItems.map((i) => aantalMetNaam(i.type, i.aantal)).join(" en ")}.</p>}

      {bewerken && (
        <section className="flex flex-col gap-2" aria-label="Uitgevoerd per type">
          <h2 style={{ fontSize: 15, fontWeight: 500 }}>Uitgevoerd per type</h2>
          {lijnen.map((l) => (
            <div key={l.type} className="md-groep flex items-center gap-2" style={{ padding: "8px 8px 8px 14px" }}>
              <div className="flex-1 min-w-0">
                <p style={{ fontSize: 15, fontWeight: 500 }}>{typeNaam(l.type)}</p>
                <p className="flex items-center gap-1.5 flex-wrap" style={{ fontSize: 13, color: "#9DB8D6" }}>
                  {l.extra ? "niet gepland" : `gepland ${l.gepland}`}
                  {l.verschil !== 0 && <span className="md-num rounded-md px-1.5" style={{ fontSize: 12, fontWeight: 500, background: l.verschil < 0 ? "rgba(245,180,0,0.16)" : "#1A4675", color: l.verschil < 0 ? "#F5B400" : "#fff" }}>{Math.abs(l.verschil)} {l.verschil < 0 ? "minder" : "extra"}</span>}
                </p>
              </div>
              <button type="button" aria-label={`Eén ${typeNaam(l.type)} minder`} disabled={l.uitgevoerd <= 0} onClick={() => zet(l.type, l.uitgevoerd - 1)} className="inline-flex items-center justify-center rounded-xl shrink-0" style={{ ...stapKnop, opacity: l.uitgevoerd <= 0 ? 0.4 : 1 }}><Minus size={20} strokeWidth={2} /></button>
              <span className="md-num text-center shrink-0" aria-live="polite" aria-label={`${typeNaam(l.type)} uitgevoerd`} style={{ width: 36, fontSize: 20, fontWeight: 500 }}>{l.uitgevoerd}</span>
              <button type="button" aria-label={`Eén ${typeNaam(l.type)} meer`} disabled={l.uitgevoerd >= 999} onClick={() => zet(l.type, l.uitgevoerd + 1)} className="inline-flex items-center justify-center rounded-xl shrink-0" style={{ ...stapKnop, opacity: l.uitgevoerd >= 999 ? 0.4 : 1 }}><Plus size={20} strokeWidth={2} /></button>
            </div>
          ))}
          {nogToeTeVoegen.length > 0 && (
            <>
              <button type="button" aria-expanded={toevoegen} onClick={() => setToevoegen(!toevoegen)} className="rounded-2xl text-center" style={{ minHeight: 48, border: "1px dashed #4A6F96", fontSize: 15, color: "#C9DDF2" }}>+ Ander type toevoegen</button>
              {toevoegen && (
                <div className="flex flex-wrap gap-2" role="group" aria-label="Type toevoegen">
                  {nogToeTeVoegen.map((t) => <button key={t} type="button" onClick={() => { zet(t, 1); setToevoegen(false); }} className="px-3 rounded-xl" style={{ minHeight: 48, background: "#1A4675", fontSize: 13, fontWeight: 500 }}>{typeNaam(t)}</button>)}
                </div>
              )}
            </>
          )}
        </section>
      )}

      {bewerken && verschillen.length > 0 && (
        <section className="md-groep p-4 flex flex-col gap-1" aria-label="Verschil met de planning">
          <p style={{ fontSize: 13, color: "#9DB8D6" }}>Verschil met de planning</p>
          {verschillen.map((v) => <p key={v} style={{ fontSize: 15, color: "#fff" }}>{v}</p>)}
        </section>
      )}

      {bewerken && heeftMinder && (
        <label className="flex flex-col gap-1.5" style={{ fontSize: 15, fontWeight: 500 }}>Waarom is er werk blijven liggen?
          <textarea rows={3} value={reden} onChange={(e) => setReden(e.target.value)} maxLength={500} placeholder="Bijvoorbeeld: kabel nog niet vrijgegeven" className="w-full px-3 py-2.5" style={{ ...veld, fontWeight: 400, resize: "none" }} />
        </label>
      )}

      {bewerken && heeftMeer && (
        <section className="flex flex-col gap-2">
          <h2 style={{ fontSize: 15, fontWeight: 500 }}>Heb je het extra werk gemeld bij de uitvoerder van {opdrachtgever}?</h2>
          <div className="flex gap-2">
            <button type="button" aria-pressed={gemeld === true} onClick={() => setGemeld(true)} className="flex-1 rounded-xl text-center" style={{ height: 48, fontSize: 15, fontWeight: 500, background: gemeld === true ? "#18A84A" : "#123459", color: gemeld === true ? "#081C33" : "#fff" }}>Ja</button>
            <button type="button" aria-pressed={gemeld === false} onClick={() => { setGemeld(false); setBijWie(""); }} className="flex-1 rounded-xl text-center" style={{ height: 48, fontSize: 15, fontWeight: 500, background: gemeld === false ? "#F5B400" : "#123459", color: gemeld === false ? "#081C33" : "#fff" }}>Nee</button>
          </div>
          {gemeld === true && (
            <label className="flex flex-col gap-1.5" style={{ fontSize: 13, color: "#C9DDF2" }}>Bij wie heb je het gemeld?
              <input value={bijWie} onChange={(e) => setBijWie(e.target.value)} maxLength={120} placeholder="Naam van de uitvoerder" className="px-3" style={{ ...veld, height: 48 }} />
            </label>
          )}
          {gemeld === false && <p className="rounded-xl px-3 py-2.5" style={{ fontSize: 13, lineHeight: 1.45, color: "#F5B400", background: "rgba(245,180,0,0.12)" }}>Je kunt je aantallen nu doorgeven. Meld het extra werk daarna nog bij de uitvoerder en vul hier in bij wie. Tot die tijd kan kantoor niet over het meerwerk beslissen.</p>}
        </section>
      )}
    </Scherm>
  );
}
