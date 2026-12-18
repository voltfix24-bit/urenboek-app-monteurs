import { useEffect, useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { addDays, format, parseISO } from "date-fns";
import { nl } from "date-fns/locale";
import { ChevronLeft, Minus, Plus } from "lucide-react";
import { toast } from "sonner";
import { TerreVoltWatermerk } from "@/components/monteur/MonteurShell";
import { GeplandeStuks, blokLabel } from "@/components/monteur/StukwerkKlusKaart";
import { useMijnPlanning } from "@/hooks/useMonteurData";
import { useMijnMeldingen, useMijnStukwerk, useStukwerkDoorgeven } from "@/hooks/useStukwerk";
import { locatieVan } from "@/lib/monteurView";
import { STUK_TYPE_VOLGORDE, aantalMetNaam, typeNaam, type StukType } from "@/lib/stukwerk/notitie";
import { afgehandeld, blokStatus, doorgeefHint, effectiefPlan, maakLijnen, meldingOpen, type Uitkomst } from "@/lib/stukwerk/regels";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATUM = /^\d{4}-\d{2}-\d{2}$/;
const OPTIES: { m: Uitkomst; label: string }[] = [{ m: "plan", label: "Volgens planning" }, { m: "minder", label: "Minder gedaan" }, { m: "meer", label: "Meer gedaan" }];
const veld = { borderRadius: 12, border: "1px solid #4A6F96", background: "#123459", color: "#fff", fontSize: 15 } as const;

function Scherm({ titel, sub, terug, children, voet }: { titel: string; sub?: string; terug: string; children: React.ReactNode; voet?: React.ReactNode }) {
  return (
    <div className="monteur-dark min-h-screen relative flex flex-col">
      <TerreVoltWatermerk />
      <header className="sticky top-0 z-30 flex items-center gap-3 px-4" style={{ background: "#0C2A4A", paddingTop: "env(safe-area-inset-top, 0px)", minHeight: 64 }}>
        <Link to={terug} aria-label="Terug naar planning" className="inline-flex items-center justify-center rounded-xl shrink-0" style={{ width: 48, height: 48, background: "#1A4675" }}><ChevronLeft size={22} strokeWidth={2} /></Link>
        <div className="min-w-0 py-2">
          <h1 style={{ fontSize: 22, fontWeight: 500 }}>{titel}</h1>
          {sub && <p className="truncate" style={{ fontSize: 13, color: "#C9DDF2" }}>{sub}</p>}
        </div>
      </header>
      <main className="relative z-10 flex-1 px-4 pb-6 mx-auto w-full flex flex-col gap-4" style={{ maxWidth: 480 }}>{children}</main>
      {voet && <footer className="sticky bottom-0 z-20 px-4 pt-3 mx-auto w-full flex flex-col gap-2" style={{ maxWidth: 480, background: "#0C2A4A", borderTop: "1px solid #1C4570", paddingBottom: "calc(16px + env(safe-area-inset-bottom, 0px))" }}>{voet}</footer>}
    </div>
  );
}

export default function StukwerkDoorgeven() {
  const { planningId = "" } = useParams();
  const [params] = useSearchParams();
  const datum = params.get("datum") ?? "";
  const geldig = UUID.test(planningId) && DATUM.test(datum);
  const basis = geldig ? parseISO(datum) : new Date();
  const van = format(addDays(basis, -31), "yyyy-MM-dd");
  const tot = format(addDays(basis, 31), "yyyy-MM-dd");
  const vandaag = format(new Date(), "yyyy-MM-dd");
  const terug = geldig ? `/planning?dag=${datum}` : "/planning";

  const plan = useMijnPlanning(geldig ? datum : vandaag, geldig ? datum : vandaag);
  const stuk = useMijnStukwerk(van, tot);
  const rij = stuk.data?.find((r) => r.planning_id === planningId) ?? null;
  const meldingen = useMijnMeldingen(rij ? [rij.planning_id] : []);
  const melding = meldingen.data?.[0] ?? null;
  const { doorgeven, alsnogGemeld } = useStukwerkDoorgeven();

  const [uitkomst, setUitkomst] = useState<Uitkomst | null>(null);
  const [act, setAct] = useState<Partial<Record<StukType, number>>>({});
  const [reden, setReden] = useState("");
  const [gemeld, setGemeld] = useState<boolean | null>(null);
  const [bijWie, setBijWie] = useState("");
  const [toevoegen, setToevoegen] = useState(false);
  const [wijzigen, setWijzigen] = useState(false);
  const [alsnog, setAlsnog] = useState("");

  const gepland = useMemo(() => (rij ? effectiefPlan(rij) : null), [rij]);
  const geplandItems = gepland?.items ?? [];
  const lijnen = useMemo(() => maakLijnen(geplandItems.map((i) => ({ type: i.type, aantal: i.aantal })), uitkomst === "plan" ? {} : act), [geplandItems, act, uitkomst]);

  // Wijzigen begint met wat er eerder is doorgegeven.
  useEffect(() => {
    if (!wijzigen || !melding) return;
    const m = melding.regels.some((r) => r.uitgevoerd > r.gepland), l = melding.regels.some((r) => r.uitgevoerd < r.gepland);
    setUitkomst(m ? "meer" : l ? "minder" : "plan");
    setAct(Object.fromEntries(melding.regels.map((r) => [r.type, r.uitgevoerd])));
    setReden(melding.reden_minder ?? "");
    setGemeld(melding.extra_gemeld);
    setBijWie(melding.gemeld_bij ?? "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wijzigen]);

  if (!geldig) return <Scherm titel="Doorgeven" terug="/planning"><div className="md-groep p-4" style={{ fontSize: 15 }}>Deze klus bestaat niet.</div></Scherm>;
  const regel = plan.data?.regels.find((r) => r.id === planningId);
  const sub = `${format(parseISO(datum), "EEE d MMM", { locale: nl })} · ${regel ? (locatieVan(regel) ?? regel.project_naam) : ""}`;
  if (stuk.isLoading || plan.isLoading || meldingen.isLoading) return <Scherm titel="Doorgeven" sub={sub} terug={terug}><div className="md-groep" style={{ minHeight: 200 }} aria-busy="true" /></Scherm>;
  if (stuk.isError || meldingen.isError) return <Scherm titel="Doorgeven" sub={sub} terug={terug}><div className="md-groep p-4"><p style={{ fontSize: 15 }}>Laden mislukt.</p><button className="md-btn-sec mt-3" onClick={() => { stuk.refetch(); meldingen.refetch(); }}>Opnieuw</button></div></Scherm>;
  if (!rij || !gepland) return <Scherm titel="Doorgeven" terug={terug}><div className="md-groep p-4" style={{ fontSize: 15 }}>Deze klus staat niet (meer) in je planning.</div></Scherm>;

  const blok = blokStatus(rij, stuk.data ?? []);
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
      <Scherm titel="Doorgeven" sub={sub} terug={terug} voet={vast
        ? <p className="text-center" style={{ fontSize: 13, color: "#C9DDF2" }}>Kantoor heeft deze klus afgehandeld. Wijzigen kan niet meer.</p>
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
          {meer && melding.extra_gemeld && <p style={{ fontSize: 13, color: "#C9DDF2" }}>Gemeld bij {melding.gemeld_bij}</p>}
        </section>
        {open && (
          <section className="rounded-2xl p-4 flex flex-col gap-2" style={{ background: "rgba(245,180,0,0.12)", border: "1px solid rgba(245,180,0,0.45)" }}>
            <h2 style={{ fontSize: 15, fontWeight: 500, color: "#F5B400" }}>Melding bij uitvoerder staat open</h2>
            <label className="flex flex-col gap-1.5" style={{ fontSize: 13, color: "#C9DDF2" }}>Alsnog gemeld? Bij wie?
              <input value={alsnog} onChange={(e) => setAlsnog(e.target.value)} maxLength={120} placeholder="Naam uitvoerder" className="px-3" style={{ ...veld, height: 48 }} />
            </label>
            <button type="button" className="md-btn-sec w-full" style={{ minHeight: 48 }} disabled={!alsnog.trim() || alsnogGemeld.isPending}
              onClick={() => alsnogGemeld.mutate({ meldingId: melding.id, bijWie: alsnog.trim() }, { onSuccess: () => { setAlsnog(""); toast.success("Melding opgeslagen"); }, onError: (e) => toast.error((e as Error).message || "Opslaan mislukt") })}>
              Melding opslaan
            </button>
          </section>
        )}
      </Scherm>
    );
  }

  // ── Niet te doorgeven: toekomst, blok of nog te controleren ─────
  const blokkade = datum > vandaag ? "Doorgeven kan op de dag zelf of daarna."
    : blok && !blok.isLaatsteDag ? `Je geeft dit blok één keer door, op ${format(parseISO(blok.laatsteDag), "EEE d MMM", { locale: nl })}.`
    : gepland.controleren ? null : null;
  if (blokkade || gepland.controleren) {
    return <Scherm titel="Doorgeven" sub={sub} terug={terug}>{geplandBlok}{blokkade && <div className="md-groep p-4" style={{ fontSize: 15, color: "#C9DDF2" }}>{blokkade}</div>}</Scherm>;
  }

  // ── Invullen ────────────────────────────────────────────────────
  const bewerken = uitkomst === "minder" || uitkomst === "meer";
  const heeftMinder = lijnen.some((l) => l.verschil < 0), heeftMeer = lijnen.some((l) => l.verschil > 0);
  const hint = doorgeefHint({ uitkomst, lijnen, reden, gemeld, bijWie });
  const zet = (t: StukType, n: number) => setAct((a) => ({ ...a, [t]: Math.max(0, Math.min(999, n)) }));
  const kies = (m: Uitkomst) => { setUitkomst(m); setToevoegen(false); if (m === "plan") setAct({}); };
  const verstuur = () => {
    if (hint || doorgeven.isPending) return;
    doorgeven.mutate({
      planningId: rij.planning_id,
      regels: lijnen.map((l) => ({ type: l.type, gepland: l.gepland, uitgevoerd: l.uitgevoerd })),
      reden: heeftMinder ? reden.trim() : "", gemeld: heeftMeer ? gemeld : null, bijWie: heeftMeer && gemeld ? bijWie.trim() : "",
    }, { onSuccess: () => { setWijzigen(false); toast.success("Doorgegeven"); }, onError: (e) => toast.error((e as Error).message || "Doorgeven mislukt") });
  };

  return (
    <Scherm titel="Doorgeven" sub={sub} terug={terug} voet={<>
      {hint && <p className="text-center" style={{ fontSize: 13, color: "#C9DDF2" }}>{hint}</p>}
      <button type="button" className="md-btn-primair w-full" style={{ minHeight: 52 }} disabled={!!hint || doorgeven.isPending} onClick={verstuur}>{doorgeven.isPending ? "Bezig…" : "Doorgeven"}</button>
    </>}>
      {geplandBlok}
      <section className="flex flex-col gap-2">
        <h2 style={{ fontSize: 15, fontWeight: 500 }}>Hoe ging het?</h2>
        {OPTIES.map((o) => (
          <button key={o.m} type="button" aria-pressed={uitkomst === o.m} onClick={() => kies(o.m)} className="px-4 text-left rounded-2xl"
            style={{ minHeight: 52, fontSize: 15, fontWeight: 500, background: uitkomst === o.m ? "#18A84A" : "#123459", color: uitkomst === o.m ? "#081C33" : "#fff" }}>{o.label}</button>
        ))}
      </section>

      {uitkomst === "plan" && <p style={{ fontSize: 15, color: "#C9DDF2", lineHeight: 1.45 }}>Je bevestigt de geplande aantallen: {geplandItems.map((i) => aantalMetNaam(i.type, i.aantal)).join(" en ")}.</p>}

      {bewerken && (
        <section className="flex flex-col gap-2">
          <h2 style={{ fontSize: 15, fontWeight: 500 }}>Wat heb je echt gemaakt?</h2>
          {lijnen.map((l) => (
            <div key={l.type} className="md-groep flex items-center gap-2" style={{ padding: "8px 8px 8px 14px" }}>
              <div className="flex-1 min-w-0">
                <p style={{ fontSize: 15, fontWeight: 500 }}>{typeNaam(l.type)}</p>
                <p className="flex items-center gap-1.5 flex-wrap" style={{ fontSize: 13, color: "#9DB8D6" }}>
                  {l.extra ? "extra, niet gepland" : `gepland ${l.gepland}`}
                  {l.verschil !== 0 && <span className="md-num rounded-md px-1.5" style={{ fontSize: 12, fontWeight: 500, background: l.verschil < 0 ? "rgba(245,180,0,0.16)" : "#1A4675", color: l.verschil < 0 ? "#F5B400" : "#fff" }}>{Math.abs(l.verschil)} {l.verschil < 0 ? "minder" : "meer"}</span>}
                </p>
              </div>
              <button type="button" aria-label={`Eén ${typeNaam(l.type)} minder`} onClick={() => zet(l.type, l.uitgevoerd - 1)} className="inline-flex items-center justify-center rounded-xl" style={{ width: 48, height: 48, background: "#1A4675" }}><Minus size={20} strokeWidth={2} /></button>
              <span className="md-num text-center" aria-live="polite" style={{ width: 32, fontSize: 20, fontWeight: 500 }}>{l.uitgevoerd}</span>
              <button type="button" aria-label={`Eén ${typeNaam(l.type)} meer`} onClick={() => zet(l.type, l.uitgevoerd + 1)} className="inline-flex items-center justify-center rounded-xl" style={{ width: 48, height: 48, background: "#1A4675" }}><Plus size={20} strokeWidth={2} /></button>
            </div>
          ))}
          {uitkomst === "meer" && (
            <>
              <button type="button" aria-expanded={toevoegen} onClick={() => setToevoegen(!toevoegen)} className="rounded-2xl text-center" style={{ minHeight: 48, border: "1px dashed #4A6F96", fontSize: 15, color: "#C9DDF2" }}>+ Extra type mof toevoegen</button>
              {toevoegen && (
                <div className="flex flex-wrap gap-2">
                  {STUK_TYPE_VOLGORDE.map((t) => {
                    const l = lijnen.find((x) => x.type === t);
                    return <button key={t} type="button" onClick={() => { zet(t, (l?.uitgevoerd ?? 0) + 1); setToevoegen(false); }} className="px-3 rounded-xl" style={{ minHeight: 48, background: "#1A4675", fontSize: 13, fontWeight: 500 }}>{typeNaam(t)}</button>;
                  })}
                </div>
              )}
            </>
          )}
        </section>
      )}

      {bewerken && heeftMinder && (
        <label className="flex flex-col gap-1.5" style={{ fontSize: 15, fontWeight: 500 }}>Waarom is er werk blijven liggen?
          <textarea rows={3} value={reden} onChange={(e) => setReden(e.target.value)} maxLength={500} placeholder="Bijvoorbeeld: kabel nog niet vrijgegeven" className="w-full px-3 py-2.5" style={{ ...veld, fontWeight: 400, resize: "none" }} />
        </label>
      )}

      {bewerken && heeftMeer && (
        <section className="flex flex-col gap-2">
          <h2 style={{ fontSize: 15, fontWeight: 500 }}>Heb je het extra werk gemeld bij de uitvoerder van Circet?</h2>
          <div className="flex gap-2">
            <button type="button" aria-pressed={gemeld === true} onClick={() => setGemeld(true)} className="flex-1 rounded-xl text-center" style={{ height: 48, fontSize: 15, fontWeight: 500, background: gemeld === true ? "#18A84A" : "#123459", color: gemeld === true ? "#081C33" : "#fff" }}>Ja</button>
            <button type="button" aria-pressed={gemeld === false} onClick={() => { setGemeld(false); setBijWie(""); }} className="flex-1 rounded-xl text-center" style={{ height: 48, fontSize: 15, fontWeight: 500, background: gemeld === false ? "#F5B400" : "#123459", color: gemeld === false ? "#081C33" : "#fff" }}>Nee</button>
          </div>
          {gemeld === true && (
            <label className="flex flex-col gap-1.5" style={{ fontSize: 13, color: "#C9DDF2" }}>Bij wie?
              <input value={bijWie} onChange={(e) => setBijWie(e.target.value)} maxLength={120} placeholder="Naam uitvoerder" className="px-3" style={{ ...veld, height: 48 }} />
            </label>
          )}
          {gemeld === false && <p className="rounded-xl px-3 py-2.5" style={{ fontSize: 13, lineHeight: 1.45, color: "#F5B400", background: "rgba(245,180,0,0.12)" }}>De melding blijft open staan. Meld het alsnog en vul daarna hier in bij wie.</p>}
        </section>
      )}
    </Scherm>
  );
}
