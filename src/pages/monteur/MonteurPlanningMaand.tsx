import { useMemo, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { addDays, addMonths, endOfMonth, endOfISOWeek, format, startOfISOWeek, startOfMonth, isSameMonth, parseISO } from "date-fns";
import { nl } from "date-fns/locale";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { MonteurShell, OpdrachtgeverPunt } from "@/components/monteur/MonteurShell";
import { ActiviteitRijen, useVraagPlanner } from "@/pages/monteur/Vandaag";
import { Pil } from "@/components/monteur/MonteurUI";
import { kaartenUrl, hhmm, type LocatieGroep } from "@/lib/monteurView";
import { Navigation, MessageCircle, AlertTriangle, Clock, Users } from "lucide-react";
import { useActiveMedewerker } from "@/hooks/useActiveMedewerker";
import { PloegKiezer } from "@/components/monteur/PloegKiezer";
import { UrenBoekenSheet } from "@/components/monteur/UrenBoekenSheet";
import { LegeToestand } from "@/components/monteur/MonteurUI";
import { fmtDuur } from "@/lib/monteurView";
import { useDoelMedewerker, useGelezenStatus, useMijnBoekingen, useMijnPlanning, useMijnVerlof, usePlanningGezien } from "@/hooks/useMonteurData";
import { isOngezien } from "@/lib/planningRevisies";
import { SyncBalk } from "@/components/monteur/SyncBalk";
import { useVerversen, useZichtbaar } from "@/hooks/useSync";
import { useProfile } from "@/hooks/useProfile";
import { vandaagNL } from "@/lib/datumNL";
import { leesPlanningContext } from "@/lib/monteurNavigatie";
import { toast } from "sonner";
import { groepeerPerLocatie, opdrachtgeverKleur } from "@/lib/monteurView";
import { useMijnMeldingen, useMijnStukwerk } from "@/hooks/useStukwerk";
import { StukwerkKlusKaart } from "@/components/monteur/StukwerkKlusKaart";
import { useBestekcodes, useMijnBestek } from "@/hooks/useBestek";
import { WeekproductieKnop } from "@/components/monteur/WeekproductieKnop";

export default function MonteurPlanningMaand() {
  const [params, setParams] = useSearchParams();
  const vandaag = format(new Date(), "yyyy-MM-dd");
  // Alleen echte datums uit de URL; al het andere valt terug op vandaag.
  const context = leesPlanningContext(params);
  const dag = context.dag;
  const maand = startOfMonth(parseISO(context.maand ?? dag ?? vandaag));
  const maandTekst = format(maand, "yyyy-MM-dd");
  const gridStart = startOfISOWeek(maand);
  const gridEind = endOfISOWeek(endOfMonth(maand));
  const van = format(gridStart, "yyyy-MM-dd");
  const tot = format(gridEind, "yyyy-MM-dd");
  const { data, isLoading, isError, isFetching, refetch } = useMijnPlanning(van, tot);
  const ververs = useVerversen();
  const zichtbaar = useZichtbaar();
  const { profileId } = useProfile();
  const { data: verlof = [] } = useMijnVerlof(van, tot);
  const gelezen = useGelezenStatus();
  // Onderaannemers hebben geen tabblad Uren: zij boeken de uren van hun ploeg vanuit de dag in de planning.
  const { isOnderaannemer, activeLid } = useActiveMedewerker();
  const doel = useDoelMedewerker();
  const { data: boekingen = [] } = useMijnBoekingen(van, tot);
  const [boekDag, setBoekDag] = useState<string | null>(null);
  // Ruimer dan het raster, zodat een blok dat over de maandgrens loopt compleet is en naar de juiste laatste dag wijst.
  const { data: stukwerk = [], isError: stukFout } = useMijnStukwerk(format(addDays(gridStart, -31), "yyyy-MM-dd"), format(addDays(gridEind, 31), "yyyy-MM-dd"));
  const regels = data?.regels ?? [];
  // Wijzigingen horen bij jezelf: bij de planning van een ploeglid tonen we geen "gewijzigd" en melden we niets als bekeken.
  // Alleen dagen vanaf vandaag tellen; de server houdt per dag de versie bij, voor elke bron (publicatie, Planner, verwijdering).
  const revisies = data?.revisies ?? {};
  const gezienRev = data?.gezien ?? {};
  const vanafVandaag = vandaagNL();
  const gewijzigd = useMemo(() => new Set(doel.isAnder ? [] : Object.keys(revisies).filter((d) => d >= vanafVandaag && isOngezien(d, revisies, gezienRev))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, doel.isAnder, vanafVandaag]);
  const bekeken = usePlanningGezien();
  // De dag waarvan het openen is afgehandeld, en de versie die daarbij als bekeken is gemeld.
  const [afgehandeld, setAfgehandeld] = useState<string | null>(null);
  const [netBekeken, setNetBekeken] = useState<string | null>(null);
  const [allesVraag, setAllesVraag] = useState<{ tot: number | null } | null>(null);
  const [allesBezig, setAllesBezig] = useState(false);
  const oudOngelezen = !doel.isAnder && !!gelezen.data?.laatst_gepubliceerd_op && !(gelezen.data.gelezen_op && gelezen.data.gelezen_op >= gelezen.data.laatst_gepubliceerd_op);
  const serverOngelezen = !doel.isAnder && (gewijzigd.size > 0 || oudOngelezen);

  const dagen: string[] = [];
  for (let d = gridStart; d <= gridEind; d = addDays(d, 1)) dagen.push(format(d, "yyyy-MM-dd"));
  const perDag = new Map<string, typeof regels>();
  regels.forEach((r) => perDag.set(r.datum, [...(perDag.get(r.datum) ?? []), r]));
  const isVerlof = (d: string) => verlof.some((v) => d >= v.datum_van && d <= v.datum_tot);
  const legenda = new Map<string, { naam: string; kleur: string }>();
  regels.filter((r) => isSameMonth(parseISO(r.datum), maand) && r.opdrachtgever_id).forEach((r) => legenda.set(r.opdrachtgever_id!, { naam: r.opdrachtgever_naam!, kleur: opdrachtgeverKleur(r.opdrachtgever_rang) }));

  const zet = (upd: Record<string, string | null>) => setParams((prev) => {
    const n = new URLSearchParams(prev);
    Object.entries(upd).forEach(([k, v]) => (v ? n.set(k, v) : n.delete(k)));
    return n;
  }, { replace: true });

  const geselecteerd = dag && perDag ? dag : null;
  const dagRevisie = geselecteerd ? revisies[geselecteerd] : undefined;
  // Alleen het openen van een dag door jou meldt die dag als bekeken, en alleen met planning die nu van de server komt.
  // Ophalen op de achtergrond, offline-voorraad of een verborgen scherm melden niets.
  useEffect(() => { if (!geselecteerd) setAfgehandeld(null); }, [geselecteerd]);
  useEffect(() => {
    if (!geselecteerd || afgehandeld === geselecteerd || doel.isAnder || !zichtbaar) return;
    if (!data || data.offline || data.fout) return;
    setAfgehandeld(geselecteerd);
    const r = data.revisies[geselecteerd];
    if (!r || geselecteerd < vanafVandaag || !isOngezien(geselecteerd, data.revisies, data.gezien)) return;
    setNetBekeken(`${geselecteerd}|${r.revisie}`);
    // Mislukt de melding, dan biedt het scherm de knop "Ik heb het gezien" om het opnieuw te proberen.
    void bekeken.markeerDag(geselecteerd, r.revisie).then((u) => { if (u === "fout") setNetBekeken(null); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geselecteerd, afgehandeld, data, doel.isAnder, zichtbaar]);
  const toonGewijzigd = (d: string) => !doel.isAnder && (gewijzigd.has(d) || (!!revisies[d] && netBekeken === `${d}|${revisies[d].revisie}`));
  // Er kwam een nieuwere versie binnen terwijl de dag al open stond: die bevestig je zelf.
  const nieuwereOpen = !!geselecteerd && !!dagRevisie && afgehandeld === geselecteerd && gewijzigd.has(geselecteerd) && netBekeken !== `${geselecteerd}|${dagRevisie.revisie}`;
  const bevestigGezien = () => {
    if (!geselecteerd || !dagRevisie || data?.offline || data?.fout) return;
    setNetBekeken(`${geselecteerd}|${dagRevisie.revisie}`);
    void bekeken.markeerDag(geselecteerd, dagRevisie.revisie).then((u) => {
      if (u === "fout") { setNetBekeken(null); toast.error("Bevestigen is niet gelukt. Controleer je verbinding en probeer het opnieuw."); }
    });
  };
  const vraagAlles = async () => {
    setAllesVraag({ tot: null });
    // De versie op het moment van vragen: wat daarna nog wijzigt blijft ongelezen.
    try { const tot = profileId ? await bekeken.hoogsteRevisie(profileId) : null; setAllesVraag((v) => (v ? { tot } : v)); }
    catch { setAllesVraag(null); toast.error("Dit kan nu niet. Controleer je verbinding en probeer het opnieuw."); }
  };
  const allesGelezen = async () => {
    setAllesBezig(true);
    let ok = true;
    if (allesVraag?.tot != null) {
      const uit = await bekeken.markeerAlles(allesVraag.tot);
      ok = uit.ok;
      // Kwam er intussen een nieuwere wijziging bij, dan blijft die open staan en zetten we de oude status niet op gelezen.
      if (ok && uit.open > 0) { setAllesBezig(false); setAllesVraag(null); toast("Er is intussen een nieuwe wijziging bijgekomen. Die staat nog open."); return; }
    }
    const tot = gelezen.data?.laatst_gepubliceerd_op;
    if (ok && oudOngelezen && tot) ok = await gelezen.markeerAlles(tot);
    setAllesBezig(false);
    setAllesVraag(null);
    if (!ok) toast.error("Markeren als gelezen is niet gelukt. Controleer je verbinding en probeer het opnieuw.");
  };
  const werkdagen = [...perDag.keys()].filter((d) => isSameMonth(parseISO(d), maand)).length;
  // Stukwerkklussen staan elk apart onder de dag; ander werk blijft per locatie gegroepeerd.
  const stukPerId = new Map(stukwerk.map((s) => [s.planning_id, s]));
  const dagRegels = geselecteerd ? perDag.get(geselecteerd) ?? [] : [];
  const klussen = dagRegels.filter((r) => stukPerId.has(r.id));
  const groepen = groepeerPerLocatie(dagRegels.filter((r) => !stukPerId.has(r.id)));
  const { data: meldingen = [] } = useMijnMeldingen(klussen.map((k) => k.id));
  // Bestekposten van de gekozen dag; alleen opgehaald als er die dag stukwerkklussen zijn.
  const { data: bestek = [] } = useMijnBestek(geselecteerd ?? "", geselecteerd ?? "", klussen.length > 0 && !doel.isAnder);
  const { data: bestekcodes = [] } = useBestekcodes(bestek.length > 0);
  const codeMap = new Map(bestekcodes.map((c) => [c.code, c]));

  return (
    <MonteurShell opVerversen={ververs} titel={isOnderaannemer ? <div className="flex items-center gap-3 min-w-0"><h1 style={{ fontSize: 22, fontWeight: 500 }}>Planning</h1><PloegKiezer /></div> : "Planning"}>
      {doel.zonderPloeg && (
        <div className="pt-4 pb-3">
          <LegeToestand icon={Users} titel="Nog geen monteurs gekoppeld" tekst="Zodra een manager monteurs aan je account koppelt, zie je hier hun planning." />
        </div>
      )}
      {!doel.zonderPloeg && <SyncBalk bijgewerktOp={data?.bijgewerktOp ?? null} offline={!!data?.offline} fout={!!data?.fout || isError} bezig={isFetching} />}
      <WeekproductieKnop dag={geselecteerd} maand={maandTekst} />
      <div className="md-groep p-3">
      <div className="flex items-center justify-between mb-2">
        <button type="button" className="md-icon-btn" aria-label="Vorige maand" onClick={() => zet({ maand: format(addMonths(maand, -1), "yyyy-MM-dd"), dag: null })}><ChevronLeft size={24} strokeWidth={2} /></button>
        <div className="text-center">
          <h2 className="capitalize" style={{ fontSize: 17, fontWeight: 500 }}>{format(maand, "MMMM yyyy", { locale: nl })}</h2>
          <p className="md-num" style={{ fontSize: 13, color: "#9DB8D6" }}>{werkdagen} {werkdagen === 1 ? "werkdag" : "werkdagen"}</p>
        </div>
        <button type="button" className="md-icon-btn" aria-label="Volgende maand" onClick={() => zet({ maand: format(addMonths(maand, 1), "yyyy-MM-dd"), dag: null })}><ChevronRight size={24} strokeWidth={2} /></button>
      </div>
      {isError && <div className="md-groep p-3 mb-2"><span style={{ fontSize: 14 }}>Je planning kon niet worden geladen.</span> <button className="md-btn-sec ml-2" onClick={() => refetch()}>Opnieuw proberen</button></div>}
      <div className="grid grid-cols-7 text-center mb-1" style={{ fontSize: 12, color: "#9DB8D6" }}>
        {["ma", "di", "wo", "do", "vr", "za", "zo"].map((d) => <span key={d}>{d}</span>)}
      </div>
      <div className="grid grid-cols-7 gap-y-1" aria-busy={isLoading}>
        {dagen.map((d) => {
          const items = perDag.get(d) ?? [];
          const inMaand = isSameMonth(parseISO(d), maand);
          const sel = d === geselecteerd;
          const kleuren = [...new Map(items.map((r) => [r.opdrachtgever_id ?? r.project_id, opdrachtgeverKleur(r.opdrachtgever_rang)])).values()].slice(0, 3);
          const verl = isVerlof(d);
          return (
            <button key={d} type="button" onClick={() => zet({ dag: sel ? null : d })}
              aria-label={`${format(parseISO(d), "EEEE d MMMM", { locale: nl })}${items.length ? ", werk" : ""}${gewijzigd.has(d) ? (revisies[d]?.soort === "vervallen" ? ", vervallen" : ", gewijzigd") : ""}${verl ? ", verlof" : ""}`}
              aria-pressed={sel} className="flex flex-col items-center justify-start" style={{ minHeight: 52, opacity: inMaand ? 1 : 0.35 }}>
              <span className="md-num relative flex items-center justify-center" style={{
                width: 38, height: 38, borderRadius: 9999, fontSize: 15,
                background: sel ? "#fff" : "transparent", color: sel ? "#081C33" : items.length || verl || gewijzigd.has(d) ? "#fff" : "#9DB8D6",
                border: d === vandaag && !sel ? "2px solid #fff" : verl ? "2px dashed #C9DDF2" : items.length ? "1px solid #4A6F96" : "1px solid transparent",
              }}>
                {format(parseISO(d), "d")}
                {gewijzigd.has(d) && <span aria-hidden style={{ position: "absolute", top: -1, right: -1, width: 10, height: 10, borderRadius: 9999, background: "#F5B400", border: "2px solid #0C2A4A" }} />}
              </span>
              <span className="flex gap-0.5 mt-1" style={{ height: 6 }}>{kleuren.map((k, i) => <OpdrachtgeverPunt key={i} kleur={k} size={6} />)}</span>
            </button>
          );
        })}
      </div>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 mt-3 mb-1 px-1" style={{ fontSize: 12, color: "#9DB8D6" }}>
        {[...legenda.values()].map((l) => <span key={l.naam} className="inline-flex items-center gap-1.5"><OpdrachtgeverPunt kleur={l.kleur} />{l.naam}</span>)}
        <span className="inline-flex items-center gap-1.5"><span aria-hidden style={{ width: 8, height: 8, borderRadius: 9999, background: "#F5B400" }} />gewijzigd</span>
      </div>
      {serverOngelezen && (
        <div className="px-1 mt-2">
          {allesVraag ? (
            <div className="md-groep p-4 flex flex-col gap-3" role="group" aria-label="Alles als gelezen markeren">
              <p style={{ fontSize: 15, lineHeight: 1.45 }}>Dit geldt voor je hele planning, ook voor dagen en maanden die je nog niet hebt geopend. Kantoor ziet dan dat je de laatste planning hebt gelezen.</p>
              <button type="button" className="md-btn-primair w-full" disabled={allesBezig || (gewijzigd.size > 0 && allesVraag.tot === null)} onClick={allesGelezen}>{allesBezig ? "Bezig…" : "Ja, alles is gelezen"}</button>
              <button type="button" className="md-btn-sec w-full" disabled={allesBezig} onClick={() => setAllesVraag(null)}>Annuleren</button>
            </div>
          ) : (
            <button type="button" className="md-link" style={{ minHeight: 48 }} onClick={vraagAlles}>Alles als gelezen markeren</button>
          )}
        </div>
      )}
      <div style={{ minHeight: 240 }}>
        {geselecteerd && (
          <>
            <div className="md-kop flex items-center gap-2">
              <span className="capitalize">{format(parseISO(geselecteerd), "EEEE d MMMM", { locale: nl })}</span>
              {toonGewijzigd(geselecteerd) && <Pil soort="niet_geboekt" icon={AlertTriangle}>{dagRevisie?.soort === "vervallen" ? "Vervallen" : "Gewijzigd"}</Pil>}
            </div>
            {nieuwereOpen && (
              <div role="status" className="rounded-2xl p-4 mb-3 flex flex-col gap-3" style={{ background: "rgba(245,180,0,0.12)", border: "1px solid rgba(245,180,0,0.45)" }}>
                <p style={{ fontSize: 15, lineHeight: 1.45 }}>Deze dag is zojuist opnieuw gewijzigd. Bekijk wat hieronder staat.</p>
                <button type="button" className="md-btn-sec w-full" onClick={bevestigGezien}>Ik heb het gezien</button>
              </div>
            )}
            {isVerlof(geselecteerd) && <div className="md-groep p-4 mb-3" style={{ fontSize: 15 }}>Verlof</div>}
            {stukFout && dagRegels.length > 0 && <div className="md-groep p-4 mb-3" style={{ fontSize: 15, color: "#C9DDF2" }}>Het stukwerk van deze dag kon niet worden geladen. Probeer het later opnieuw.</div>}
            {klussen.map((k, i) => <StukwerkKlusKaart key={k.id} regel={k} rij={stukPerId.get(k.id)!} alle={stukwerk} melding={meldingen.find((m) => m.planning_id === k.id) ?? null} index={i} totaal={klussen.length} vandaag={vandaag} maand={maandTekst} bestek={bestek.filter((b) => b.planning_id === k.id)} codes={codeMap} />)}
            {groepen.length === 0 && klussen.length === 0 && !isVerlof(geselecteerd) && (
              toonGewijzigd(geselecteerd) && dagRevisie?.soort === "vervallen"
                ? <div className="md-groep p-4" style={{ fontSize: 15, lineHeight: 1.45 }}>Deze dag is vervallen. Je staat niet meer ingepland.</div>
                : <div className="md-groep p-4" style={{ color: "#9DB8D6", fontSize: 15 }}>Niets gepland</div>
            )}
            {groepen.map((g) => <DagDetail key={g.sleutel} groep={g} uurbasis={klussen.length > 0 && !isOnderaannemer} />)}
            {isOnderaannemer && groepen.length > 0 && geselecteerd <= vandaag && (() => {
              const geboekt = boekingen.filter((b) => b.datum === geselecteerd && b.status !== "afgekeurd").reduce((t, b) => t + b.uren, 0);
              const afgekeurd = boekingen.some((b) => b.datum === geselecteerd && b.status === "afgekeurd");
              return (
                <div className="flex flex-col gap-2 mb-3">
                  {afgekeurd && <Pil soort="afgekeurd" icon={AlertTriangle}>Uren afgekeurd, dien opnieuw in</Pil>}
                  <button type="button" className={geboekt > 0 ? "md-btn-sec w-full" : "md-btn-primair w-full"} onClick={() => setBoekDag(geselecteerd)}>
                    <Clock size={20} strokeWidth={2} aria-hidden />
                    {geboekt > 0 ? `Uren wijzigen (${fmtDuur(geboekt * 60)} geboekt)` : `Uren boeken${activeLid && !activeLid.is_self ? ` voor ${activeLid.full_name}` : ""}`}
                  </button>
                </div>
              );
            })()}
          </>
        )}
      </div>
      <UrenBoekenSheet open={!!boekDag} onClose={() => setBoekDag(null)}
        regels={boekDag ? (perDag.get(boekDag) ?? []).filter((r) => !stukPerId.has(r.id)) : []}
        dagRegels={boekDag ? perDag.get(boekDag) ?? [] : []}
        dagBoekingen={boekingen.filter((b) => b.datum === boekDag)} />
    </MonteurShell>
  );
}

function DagDetail({ groep, uurbasis }: { groep: LocatieGroep; uurbasis?: boolean }) {
  const vraag = useVraagPlanner();
  const r = groep.regels[0];
  const eind = groep.regels.map((x) => hhmm(x.eindtijd)).sort().at(-1);
  return (
    <div className="mb-3">
      <div className="md-groep p-4">
        <p className="flex items-center gap-2" style={{ fontSize: 13, color: "#C9DDF2" }}>
          {r.opdrachtgever_naam && <><OpdrachtgeverPunt kleur={opdrachtgeverKleur(r.opdrachtgever_rang)} />{r.opdrachtgever_naam} · </>}<span className="md-num">#{r.project_nummer} · {groep.start} – {eind}</span>
        </p>
        <h3 style={{ fontSize: 20, fontWeight: 500, margin: "4px 0 12px" }}>{groep.locatie ?? r.project_naam}</h3>
        {uurbasis && <p style={{ fontSize: 13, color: "#C9DDF2", margin: "-6px 0 12px" }}>Werk op uurbasis · je uren boek je bij Uren</p>}
        {groep.locatie ? (
          <a className="md-btn-primair w-full" href={kaartenUrl(groep.locatie)} target="_blank" rel="noreferrer"><Navigation size={20} strokeWidth={2} /> Navigeer</a>
        ) : (
          <div className="rounded-2xl p-4" style={{ background: "#0A2440" }}>
            <p style={{ fontSize: 15, color: "#C9DDF2", marginBottom: 10 }}>Er staat geen adres in de planning</p>
            <button type="button" className="md-btn-sec w-full" onClick={() => vraag(`Adres voor ${r.project_naam} op ${r.datum}`)}><MessageCircle size={18} strokeWidth={2} /> Vraag planner</button>
          </div>
        )}
      </div>
      <div className="md-groep mt-2"><ActiviteitRijen groepen={[groep]} /></div>
    </div>
  );
}
