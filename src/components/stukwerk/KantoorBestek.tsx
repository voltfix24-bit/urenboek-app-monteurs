import { useState } from "react";
import { format, parseISO } from "date-fns";
import { nl } from "date-fns/locale";
import { toast } from "sonner";
import { fotoLink, useBestekKantoorActies, useBestekcodes, useKantoorBestek } from "@/hooks/useBestek";
import type { KantoorKlus } from "@/hooks/useStukwerk";
import { foutTekst } from "@/lib/foutmelding";
import {
  aantalTekst, bestekSignalen, eenheidTekst, isBeoordeeld, isMeer, leesAantal, magGoedkeuren, magMeerwerk, standaardAkkoord,
  type BedragRij, type Bestekcode, type BestekRegel,
} from "@/lib/stukwerk/bestek";
import { aantalMetNaam } from "@/lib/stukwerk/notitie";
import { blokStatus, effectiefPlan } from "@/lib/stukwerk/regels";

export const kaart = { background: "var(--bg-surface)", border: "1px solid var(--planning-border-soft)", borderRadius: 16 } as const;
export const knop = { minHeight: 36, padding: "0 12px", borderRadius: 8, fontSize: 13, fontWeight: 600 } as const;
export const invoer = { minHeight: 36, padding: "0 10px", borderRadius: 8, fontSize: 14, border: "1px solid var(--planning-border-soft)", background: "var(--bg-surface)", color: "var(--text-primary)" } as const;
export const euro = (n: number) => new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR" }).format(n);
export const meldFout = (e: unknown) => toast.error(foutTekst(e, "Opslaan lukte niet. Probeer het opnieuw."));
const dag = (d: string) => format(parseISO(d), "EEE d MMM", { locale: nl });
const primair = { ...knop, background: "var(--accent)", color: "#fff" } as const;
const rustig = { ...knop, background: "var(--bg-surface-2)", color: "var(--text-primary)" } as const;
const STATUS: Record<string, { tekst: string; let?: boolean }> = { gepland: { tekst: "Nog niet ingevuld" }, ingevuld: { tekst: "Ingevuld · beoordelen", let: true }, goedgekeurd: { tekst: "Akkoord" }, afgewezen: { tekst: "Afgewezen" } };

/** Eén bestekregel bij kantoor: wat er gepland en uitgevoerd is, eerst het meerwerk, dan akkoord of afwijzen met toelichting. */
function RegelRij({ r, code, bedrag }: { r: BestekRegel; code: Bestekcode | undefined; bedrag: BedragRij | undefined }) {
  const a = useBestekKantoorActies();
  const eenheid = code?.eenheid ?? "stuk";
  const std = standaardAkkoord(r);
  const [aantal, setAantal] = useState(aantalTekst(std));
  const [toelichting, setToelichting] = useState("");
  const [gepland, setGepland] = useState(r.gepland === null ? "" : aantalTekst(r.gepland));
  const n = leesAantal(aantal, eenheid);
  const bezig = a.beoordelen.isPending || a.meerwerk.isPending || a.regelOpslaan.isPending || a.regelVerwijderen.isPending;
  const st = STATUS[r.status];
  const beoordeel = (besluit: "open" | "goedgekeurd" | "afgewezen") => a.beoordelen.mutate({ regelId: r.id, besluit, aantal: besluit === "goedgekeurd" ? n : null, toelichting }, { onSuccess: () => { setToelichting(""); toast.success(besluit === "open" ? "Beoordeling teruggezet" : besluit === "goedgekeurd" ? "Post akkoord" : "Post afgewezen"); }, onError: meldFout });
  const bekijkFoto = async () => { try { window.open(await fotoLink(r.foto_pad!), "_blank", "noopener,noreferrer"); } catch (e) { meldFout(e); } };
  const nieuwGepland = leesAantal(gepland, eenheid);

  return (
    <li className="px-4 py-3 flex flex-col gap-2" style={{ borderTop: "1px solid var(--planning-border-soft)" }} aria-label={`${r.code} ${code?.omschrijving ?? ""}`}>
      <div className="flex items-start gap-3 flex-wrap">
        <div className="flex-1 min-w-0" style={{ minWidth: 220 }}>
          <p className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}><span style={{ fontFamily: "DM Mono, monospace", marginRight: 8 }}>{r.code}</span>{code?.omschrijving ?? "Bestekpost"}{r.specificatie ? ` (${r.specificatie})` : ""}</p>
          <p className="text-xs" style={{ color: "var(--text-muted)" }}>{[r.locatie, r.bron === "monteur" ? "extra post van de monteur" : null].filter(Boolean).join(" · ")}</p>
        </div>
        <p className="text-sm" style={{ fontFamily: "DM Mono, monospace", color: "var(--text-primary)" }}>
          gepland {r.gepland === null ? "–" : aantalTekst(r.gepland)} · uitgevoerd {r.uitgevoerd === null ? "–" : aantalTekst(r.uitgevoerd)} {eenheidTekst(eenheid, 2)}
        </p>
        <span className="rounded-md px-2 py-0.5 text-xs font-semibold" style={{ background: st.let ? "var(--warn-bg, #FBEFC9)" : "var(--bg-surface-2)", color: st.let ? "var(--warn-text)" : "var(--text-muted)" }}>{st.tekst}{r.status === "goedgekeurd" ? ` voor ${aantalTekst(r.goedgekeurd_aantal ?? 0)}` : ""}</span>
      </div>
      {(r.reden_minder || r.afwijking || r.correctie_toelichting || r.foto_pad) && (
        <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
          {[r.reden_minder ? `Reden minder: ${r.reden_minder}` : null, r.afwijking ? `Afwijking: ${r.afwijking}` : null, r.correctie_toelichting ? `Toelichting kantoor: ${r.correctie_toelichting}` : null].filter(Boolean).join(" · ")}
          {r.foto_pad && <button type="button" className="underline ml-2" onClick={bekijkFoto}>Foto bekijken</button>}
        </p>
      )}
      {bedrag && <p className="text-xs" style={{ color: "var(--text-muted)", fontFamily: "DM Mono, monospace" }}>Vastgelegd bij akkoord: inkoop {euro(bedrag.inkoop_tarief)} · verkoop {euro(bedrag.verkoop_tarief)} per {eenheid}</p>}

      {isMeer(r) && (
        <div className="flex items-center gap-2 flex-wrap text-xs" style={{ color: "var(--text-secondary)" }}>
          <span className="flex-1" style={{ minWidth: 200 }}>Meerwerk: {r.meerwerk_gemeld === true ? `gemeld bij ${r.meerwerk_gemeld_bij ?? "de uitvoerder"}` : "nog niet gemeld bij de uitvoerder"} · {r.meerwerk_status === "open" ? "besluit staat open" : r.meerwerk_status}</span>
          {magMeerwerk(r) && r.meerwerk_status === "open" && <>
            <button type="button" style={primair} disabled={bezig} onClick={() => a.meerwerk.mutate({ regelId: r.id, status: "goedgekeurd" }, { onError: meldFout })}>Meerwerk goedkeuren</button>
            <button type="button" style={rustig} disabled={bezig} onClick={() => a.meerwerk.mutate({ regelId: r.id, status: "afgewezen" }, { onError: meldFout })}>Meerwerk afwijzen</button>
          </>}
          {!isBeoordeeld(r) && r.meerwerk_status !== "open" && <button type="button" style={rustig} disabled={bezig} onClick={() => a.meerwerk.mutate({ regelId: r.id, status: "open" }, { onError: meldFout })}>Meerwerkbesluit terugzetten</button>}
        </div>
      )}

      {r.uitgevoerd === null && r.bron === "kantoor" && (
        <div className="flex items-end gap-2 flex-wrap">
          <label className="text-xs flex flex-col gap-1" style={{ color: "var(--text-muted)" }}>Gepland aantal
            <input value={gepland} onChange={(e) => setGepland(e.target.value)} inputMode="decimal" style={{ ...invoer, width: 110 }} /></label>
          <button type="button" style={rustig} disabled={bezig || nieuwGepland === null || nieuwGepland <= 0 || nieuwGepland === r.gepland}
            onClick={() => a.regelOpslaan.mutate({ planningId: r.planning_id!, regelId: r.id, code: r.code, gepland: nieuwGepland!, locatie: r.locatie ?? "", specificatie: r.specificatie }, { onSuccess: () => toast.success("Gepland aantal aangepast"), onError: meldFout })}>Aantal aanpassen</button>
          <button type="button" style={rustig} disabled={bezig} onClick={() => a.regelVerwijderen.mutate({ regelId: r.id }, { onSuccess: () => toast.success("Post verwijderd"), onError: meldFout })}>Post verwijderen</button>
        </div>
      )}

      {r.uitgevoerd !== null && !isBeoordeeld(r) && (
        <div className="flex items-end gap-2 flex-wrap">
          <label className="text-xs flex flex-col gap-1" style={{ color: "var(--text-muted)" }}>Akkoord voor
            <input value={aantal} onChange={(e) => setAantal(e.target.value)} inputMode="decimal" aria-invalid={n === null} style={{ ...invoer, width: 110 }} /></label>
          <label className="text-xs flex flex-col gap-1 flex-1" style={{ color: "var(--text-muted)", minWidth: 200 }}>Toelichting (verplicht bij correctie of afwijzen)
            <input value={toelichting} onChange={(e) => setToelichting(e.target.value)} maxLength={500} style={{ ...invoer, width: "100%" }} /></label>
          <button type="button" style={primair} disabled={bezig || n === null || !magGoedkeuren(r) || (n !== std && !toelichting.trim())} onClick={() => beoordeel("goedgekeurd")}>Akkoord</button>
          <button type="button" style={rustig} disabled={bezig || !toelichting.trim()} onClick={() => beoordeel("afgewezen")}>Afwijzen</button>
          {!magGoedkeuren(r) && <p className="text-xs w-full" style={{ color: "var(--warn-text)" }}>Beoordeel eerst het meerwerk. {r.meerwerk_gemeld !== true ? "De monteur moet het eerst bij de uitvoerder melden." : ""}</p>}
        </div>
      )}
      {isBeoordeeld(r) && <div><button type="button" style={rustig} disabled={bezig} onClick={() => beoordeel("open")}>Beoordeling terugzetten</button></div>}
    </li>
  );
}

function PostToevoegen({ klus, codes }: { klus: KantoorKlus; codes: Bestekcode[] }) {
  const { regelOpslaan } = useBestekKantoorActies();
  const [code, setCode] = useState("");
  const [aantal, setAantal] = useState("");
  const [locatie, setLocatie] = useState(klus.locatie ?? "");
  const [spec, setSpec] = useState("");
  const gekozen = codes.find((c) => c.code === code);
  const n = gekozen ? leesAantal(aantal, gekozen.eenheid) : null;
  const id = `post-${klus.sleutel}`;
  return (
    <form className="px-4 py-3 flex items-end gap-2 flex-wrap" style={{ borderTop: "1px solid var(--planning-border-soft)", background: "var(--bg-surface-2)" }}
      onSubmit={(e) => { e.preventDefault(); if (!gekozen || !n || !klus.planning_id) return; regelOpslaan.mutate({ planningId: klus.planning_id, regelId: null, code, gepland: n, locatie, specificatie: spec }, { onSuccess: () => { setCode(""); setAantal(""); setSpec(""); toast.success("Bestekpost gepland"); }, onError: meldFout }); }}>
      <label htmlFor={`${id}-code`} className="text-xs flex flex-col gap-1 flex-1" style={{ color: "var(--text-muted)", minWidth: 240 }}>Bestekpost
        <select id={`${id}-code`} value={code} onChange={(e) => setCode(e.target.value)} style={{ ...invoer, width: "100%" }}>
          <option value="">Kies een bestekpost</option>
          {codes.filter((c) => c.actief).map((c) => <option key={c.code} value={c.code}>{c.code} · {c.omschrijving} ({c.eenheid})</option>)}
        </select></label>
      <label className="text-xs flex flex-col gap-1" style={{ color: "var(--text-muted)" }}>Gepland{gekozen ? ` (${eenheidTekst(gekozen.eenheid, 2)})` : ""}
        <input value={aantal} onChange={(e) => setAantal(e.target.value)} inputMode="decimal" style={{ ...invoer, width: 100 }} /></label>
      <label className="text-xs flex flex-col gap-1" style={{ color: "var(--text-muted)", minWidth: 180 }}>Adres of locatie
        <input value={locatie} onChange={(e) => setLocatie(e.target.value)} maxLength={300} style={{ ...invoer, width: "100%" }} /></label>
      <label className="text-xs flex flex-col gap-1" style={{ color: "var(--text-muted)", minWidth: 160 }}>Specificatie (niet verplicht)
        <input value={spec} onChange={(e) => setSpec(e.target.value)} maxLength={200} style={{ ...invoer, width: "100%" }} /></label>
      <button type="submit" style={primair} disabled={!gekozen || !n || regelOpslaan.isPending}>Post plannen</button>
      {gekozen?.uitleg && <p className="text-xs w-full" style={{ color: "var(--text-secondary)" }}>{gekozen.uitleg}</p>}
    </form>
  );
}

/** Bestekregistratie voor kantoor: per klus de bestekposten plannen en de ingevulde posten beoordelen. Alleen managers. */
export function KantoorBestek({ van, tot, klussen, alle }: { van: string; tot: string; klussen: KantoorKlus[]; alle: KantoorKlus[] }) {
  const bestek = useKantoorBestek(van, tot);
  const codesQ = useBestekcodes();
  if (bestek.isLoading || codesQ.isLoading) return <div style={{ ...kaart, minHeight: 160 }} aria-busy="true" />;
  if (bestek.isError || codesQ.isError || !bestek.data) return <div style={kaart} className="p-4 text-sm" role="alert">De bestekposten konden niet worden geladen. Controleer de verbinding. <button type="button" className="underline ml-1" onClick={() => { bestek.refetch(); codesQ.refetch(); }}>Opnieuw proberen</button></div>;
  const { regels, bedragen, weekstaten } = bestek.data;
  const codes = codesQ.data ?? [];
  const metPlanning = klussen.filter((k) => k.planning_id && k.rij);
  const bekend = new Set(metPlanning.map((k) => k.planning_id));
  const los = regels.filter((r) => !r.planning_id || !bekend.has(r.planning_id));
  const teSpecificeren = metPlanning.filter((k) => !regels.some((r) => r.planning_id === k.planning_id) && !k.melding).length;
  const teBeoordelen = regels.filter((r) => r.status === "ingevuld").length;

  return (
    <div className="space-y-4">
      <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
        <strong>{teSpecificeren}</strong> {teSpecificeren === 1 ? "klus" : "klussen"} nog te specificeren · <strong>{teBeoordelen}</strong> {teBeoordelen === 1 ? "post" : "posten"} te beoordelen. Alleen klussen met bestekposten komen op de weekstaat, de order en de productiestaat; afkortingen uit de planning worden nooit vanzelf een bestekpost.
      </p>
      {metPlanning.length === 0 && los.length === 0 && <div style={kaart} className="p-4 text-sm">Geen stukwerk gepland in deze week.</div>}
      {metPlanning.map((k) => {
        const eigen = regels.filter((r) => r.planning_id === k.planning_id);
        const og = eigen[0]?.opdrachtgever_id ?? k.opdrachtgever_id ?? null;
        const codesKlus = codes.filter((c) => !og || c.opdrachtgever_id === og);
        const perCode = new Map(codesKlus.map((c) => [c.code, c]));
        const plan = effectiefPlan(k.rij!);
        const blok = blokStatus(k.rij!, alle.filter((x) => x.rij && x.medewerker_id === k.medewerker_id).map((x) => x.rij!));
        const ws = eigen[0] ? weekstaten.find((w) => w.medewerker_id === k.medewerker_id && w.opdrachtgever_id === eigen[0].opdrachtgever_id) : undefined;
        const dicht = !!ws && ws.status !== "teruggezet";
        const signalen = bestekSignalen(eigen);
        return (
          <section key={k.sleutel} style={kaart} aria-label={`${dag(k.datum)} ${k.medewerker_naam} ${k.locatie ?? k.project_naam}`}>
            <header className="px-4 py-3 flex items-start gap-3 flex-wrap">
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold capitalize" style={{ color: "var(--text-primary)" }}>{dag(k.datum)} · {k.medewerker_naam}</p>
                <p className="text-sm" style={{ color: "var(--text-secondary)" }}>{[k.project_naam, k.locatie, k.activiteit].filter(Boolean).join(" · ")}</p>
              </div>
              {!eigen.length && <span className="rounded-md px-2 py-0.5 text-xs font-semibold" style={{ background: "var(--warn-bg, #FBEFC9)", color: "var(--warn-text)" }}>{k.melding ? "Al per type doorgegeven" : "Te specificeren"}</span>}
            </header>
            {!eigen.length && (
              <p className="px-4 pb-3 text-xs" style={{ color: "var(--text-secondary)" }}>
                Uit de planning: {plan.items.length ? plan.items.map((i) => aantalMetNaam(i.type, i.aantal)).join(", ") : "geen aantallen leesbaar"}{plan.overig.length ? ` · ${plan.overig.join(", ")}` : ""}.
                {k.melding ? " De monteur heeft deze klus al per type doorgegeven; bestekposten toevoegen zou dubbel tellen." : " Kies hieronder de bestekposten; zolang dat niet is gedaan komt deze klus niet op een order of productiestaat."}
              </p>
            )}
            {blok && !blok.isLaatsteDag && !eigen.length && <p className="px-4 pb-3 text-xs" style={{ color: "var(--text-muted)" }}>Dit is een blok: plan de posten op de laatste dag, {dag(blok.laatsteDag)}.</p>}
            {eigen.length > 0 && <ul>{eigen.map((r) => <RegelRij key={`${r.id}-${r.status}-${r.uitgevoerd}-${r.gepland}-${r.meerwerk_status}`} r={r} code={perCode.get(r.code)} bedrag={bedragen.find((b) => b.regel_id === r.id)} />)}</ul>}
            {signalen.map((s) => <p key={s} role="note" className="px-4 py-2 text-xs" style={{ borderTop: "1px solid var(--planning-border-soft)", color: "var(--warn-text)", background: "var(--warn-bg, #FBEFC9)" }}>{s}</p>)}
            {dicht ? <p className="px-4 py-3 text-xs" style={{ borderTop: "1px solid var(--planning-border-soft)", color: "var(--text-muted)" }}>De weekstaat van deze week is {ws!.status}. Posten toevoegen kan na terugzetten.</p>
              : !k.melding && (!blok || blok.isLaatsteDag) && <PostToevoegen klus={k} codes={codesKlus} />}
          </section>
        );
      })}
      {los.length > 0 && (
        <section style={kaart} aria-label="Posten zonder planning">
          <header className="px-4 py-3"><p className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>Posten waarvan de planning is verwijderd of verplaatst</p></header>
          <ul>{los.map((r) => <RegelRij key={`${r.id}-${r.status}-${r.meerwerk_status}`} r={r} code={codes.find((c) => c.code === r.code && c.opdrachtgever_id === r.opdrachtgever_id)} bedrag={bedragen.find((b) => b.regel_id === r.id)} />)}</ul>
        </section>
      )}
    </div>
  );
}
