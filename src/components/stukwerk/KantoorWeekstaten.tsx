import { useState } from "react";
import { format, parseISO } from "date-fns";
import { nl } from "date-fns/locale";
import { toast } from "sonner";
import { useBestekKantoorActies, useBestekcodes, useKantoorBestek, useKantoorNamen } from "@/hooks/useBestek";
import { foutTekst } from "@/lib/foutmelding";
import {
  ORDER_STATUS_NAAM, isBeoordeeld, margeOverzicht, maakExport, orderExport, volgendeStappen, weekLabel, weekVoortgang,
  type BestekRegel, type ExportBron, type MargeRij, type OrderRegel, type OrderStap, type StukwerkOrder, type Weekstaat,
} from "@/lib/stukwerk/bestek";
import { exportExcel, exportPdf } from "@/lib/stukwerk/bestekExport";
import { euro, invoer, kaart, knop, meldFout } from "./KantoorBestek";

const primair = { ...knop, background: "var(--accent)", color: "#fff" } as const;
const rustig = { ...knop, background: "var(--bg-surface-2)", color: "var(--text-primary)" } as const;
const moment = (t: string | null) => (t ? format(parseISO(t), "d MMM yyyy, HH:mm", { locale: nl }) : "");
const WS_NAAM: Record<string, string> = { open: "Nog niet ingediend", ingediend: "Ingediend door de monteur", goedgekeurd: "Goedgekeurd", teruggezet: "Teruggezet naar de monteur" };
const download = async (fn: () => Promise<void>) => { try { await fn(); } catch (e) { toast.error(foutTekst(e, "Het bestand kon niet worden gemaakt.")); } };

/** Productiestaat richting de opdrachtgever: alleen verkoopprijzen, met de vaste volgorde verzonden, akkoord of afgewezen, inkooporder ontvangen, gefactureerd. */
function Productiestaat({ order, regels, kop }: { order: StukwerkOrder; regels: OrderRegel[]; kop: string[] }) {
  const { orderStatus } = useBestekKantoorActies();
  const [stap, setStap] = useState<OrderStap | null>(null);
  const [waarde, setWaarde] = useState("");
  const doc = () => orderExport({ titel: `Productiestaat ${order.nummer}`, regels: kop }, regels);
  const voer = (s: OrderStap) => orderStatus.mutate({ orderId: order.id, status: s.status, referentie: s.vraagt === "referentie" ? waarde : "", toelichting: s.vraagt === "toelichting" ? waarde : "" }, { onSuccess: () => { setStap(null); setWaarde(""); toast.success("Status vastgelegd"); }, onError: meldFout });
  return (
    <div className="px-4 py-3 flex flex-col gap-2" style={{ borderTop: "1px solid var(--planning-border-soft)" }}>
      <div className="flex items-center gap-2 flex-wrap">
        <p className="flex-1 text-sm font-semibold" style={{ color: "var(--text-primary)", minWidth: 200 }}>Productiestaat <span style={{ fontFamily: "DM Mono, monospace" }}>{order.nummer}</span> · {euro(regels.reduce((s, r) => s + r.bedrag, 0))} verkoop</p>
        <span className="rounded-md px-2 py-0.5 text-xs font-semibold" style={{ background: "var(--bg-surface-2)", color: "var(--text-muted)" }}>{ORDER_STATUS_NAAM[order.status]}</span>
        <button type="button" style={rustig} onClick={() => download(() => exportPdf(doc()))}>PDF</button>
        <button type="button" style={rustig} onClick={() => download(() => exportExcel(doc()))}>Excel</button>
      </div>
      <p className="text-xs" style={{ color: "var(--text-muted)" }}>
        {[order.verzonden_op ? `verzonden ${moment(order.verzonden_op)}` : "nog niet verzonden", order.status === "akkoord" ? "akkoord, wacht op het inkoopordernummer van de opdrachtgever" : null, order.inkoopordernummer_opdrachtgever ? `inkoopordernummer ${order.inkoopordernummer_opdrachtgever}` : null, order.afwijs_reden ? `afgewezen: ${order.afwijs_reden}` : null, order.factuur_referentie ? `gefactureerd ${moment(order.gefactureerd_op)}, referentie ${order.factuur_referentie}` : null].filter(Boolean).join(" · ")}
        . Werkboek verstuurt niets; je registreert hier wat je zelf hebt gedaan. Dit document bevat alleen verkoopprijzen.
      </p>
      <div className="flex items-end gap-2 flex-wrap">
        {volgendeStappen(order.status).map((s) => stap?.status === s.status && s.vraagt ? (
          <form key={s.status} className="flex items-end gap-2 flex-wrap" onSubmit={(e) => { e.preventDefault(); voer(s); }}>
            <label className="text-xs flex flex-col gap-1" style={{ color: "var(--text-muted)" }}>{s.veld}
              <input autoFocus value={waarde} onChange={(e) => setWaarde(e.target.value)} maxLength={s.vraagt === "toelichting" ? 500 : 80} style={{ ...invoer, width: 240 }} /></label>
            <button type="submit" style={primair} disabled={!waarde.trim() || orderStatus.isPending}>Vastleggen</button>
            <button type="button" style={rustig} onClick={() => { setStap(null); setWaarde(""); }}>Annuleren</button>
          </form>
        ) : <button key={s.status} type="button" style={s.status === "afgewezen" ? rustig : primair} disabled={orderStatus.isPending} onClick={() => (s.vraagt ? (setStap(s), setWaarde("")) : voer(s))}>{s.knop}</button>)}
      </div>
    </div>
  );
}

function MargeTabel({ titel, rijen, totaal }: { titel: string; rijen: MargeRij[]; totaal: MargeRij }) {
  const cel = "px-3 py-2 text-right";
  const rij = (m: MargeRij, vet?: boolean) => (
    <tr key={m.sleutel} style={{ borderTop: "1px solid var(--planning-border-soft)", fontWeight: vet ? 700 : 400 }}>
      <th scope="row" className="px-3 py-2 text-left" style={{ fontWeight: vet ? 700 : 500 }}>{m.naam}</th>
      <td className={cel}>{euro(m.omzet)}</td><td className={cel}>{euro(m.inkoop)}</td><td className={cel}>{euro(m.marge)}</td><td className={cel}>{m.margePct === null ? "–" : `${m.margePct.toLocaleString("nl-NL")}%`}</td>
    </tr>
  );
  return (
    <div style={kaart} className="overflow-x-auto">
      <table className="w-full text-sm" style={{ minWidth: 520, fontFamily: "DM Mono, monospace", color: "var(--text-primary)" }}>
        <caption className="px-3 py-2 text-left text-sm font-bold" style={{ fontFamily: "inherit" }}>{titel}</caption>
        <thead><tr style={{ color: "var(--text-muted)" }}><th scope="col" className="px-3 py-2 text-left font-medium" /><th scope="col" className={cel}>Omzet</th><th scope="col" className={cel}>Inkoop</th><th scope="col" className={cel}>Brutomarge</th><th scope="col" className={cel}>Marge %</th></tr></thead>
        <tbody>{rijen.map((m) => rij(m))}{rij(totaal, true)}</tbody>
      </table>
    </div>
  );
}

/** Weekstaten, orders, productiestaten en marge. Alleen managers: verkoop en marge komen nooit bij een monteur. */
export function KantoorWeekstaten({ weekStart, weekEind }: { weekStart: string; weekEind: string }) {
  const bestek = useKantoorBestek(weekStart, weekEind);
  const namen = useKantoorNamen();
  const codesQ = useBestekcodes();
  const a = useBestekKantoorActies();
  const [terug, setTerug] = useState<{ id: string; tekst: string } | null>(null);
  if (bestek.isLoading || namen.isLoading || codesQ.isLoading) return <div style={{ ...kaart, minHeight: 160 }} aria-busy="true" />;
  if (bestek.isError || namen.isError || codesQ.isError || !bestek.data || !namen.data) return <div style={kaart} className="p-4 text-sm" role="alert">De weekstaten konden niet worden geladen. Controleer de verbinding. <button type="button" className="underline ml-1" onClick={() => { bestek.refetch(); namen.refetch(); codesQ.refetch(); }}>Opnieuw proberen</button></div>;

  const { regels, bedragen, weekstaten, orders, orderRegels } = bestek.data;
  const n = namen.data;
  const groepen = new Map<string, { medewerker: string; opdrachtgever: string; regels: BestekRegel[] }>();
  regels.forEach((r) => { const k = `${r.medewerker_id}|${r.opdrachtgever_id}`; const g = groepen.get(k) ?? { medewerker: r.medewerker_id, opdrachtgever: r.opdrachtgever_id, regels: [] }; g.regels.push(r); groepen.set(k, g); });
  weekstaten.forEach((w) => { const k = `${w.medewerker_id}|${w.opdrachtgever_id}`; if (!groepen.has(k)) groepen.set(k, { medewerker: w.medewerker_id, opdrachtgever: w.opdrachtgever_id, regels: [] }); });
  const project = (id: string) => { const p = n.projecten.get(id); return p ? `${p.nummer} ${p.naam}`.trim() : "Onbekend project"; };
  const perMonteur = margeOverzicht(regels, bedragen, (r) => ({ sleutel: r.medewerker_id, naam: n.medewerkers.get(r.medewerker_id) ?? "Onbekend" }));
  const perProject = margeOverzicht(regels, bedragen, (r) => ({ sleutel: r.project_id, naam: project(r.project_id) }));

  if (!groepen.size) return <div style={kaart} className="p-4 text-sm">In deze week staan geen bestekposten. Plan ze eerst bij Bestekposten.</div>;

  return (
    <div className="space-y-4">
      {[...groepen.values()].map((g) => {
        const ws: Weekstaat | null = weekstaten.find((w) => w.medewerker_id === g.medewerker && w.opdrachtgever_id === g.opdrachtgever) ?? null;
        const v = weekVoortgang(g.regels, ws);
        const monteur = n.medewerkers.get(g.medewerker) ?? "Onbekend", opdrachtgever = n.opdrachtgevers.get(g.opdrachtgever) ?? "Opdrachtgever";
        const eigenOrders = orders.filter((o) => ws && o.weekstaat_id === ws.id);
        const inkoop = eigenOrders.find((o) => o.soort === "inkoop"), staat = eigenOrders.find((o) => o.soort === "productiestaat");
        const regelsVan = (o: StukwerkOrder) => orderRegels.filter((r) => r.order_id === o.id);
        const allesBeoordeeld = g.regels.length > 0 && g.regels.every(isBeoordeeld);
        const kop = [`${weekLabel(weekStart)} · ${format(parseISO(weekStart), "d MMM", { locale: nl })} t/m ${format(parseISO(weekEind), "d MMM yyyy", { locale: nl })}`, `Opdrachtgever: ${opdrachtgever}`];
        const codes = new Map((codesQ.data ?? []).filter((c) => c.opdrachtgever_id === g.opdrachtgever).map((c) => [c.code, c]));
        const bron = (): ExportBron[] => g.regels.map((r) => ({ regel: r, project: project(r.project_id), omschrijving: codes.get(r.code)?.omschrijving ?? r.code, eenheid: codes.get(r.code)?.eenheid ?? "stuk" }));
        const aantallen = () => maakExport({ titel: `Weekstaat stukwerk ${weekLabel(weekStart)} ${monteur}`, regels: [...kop, `Monteur: ${monteur}`, "Alleen aantallen, zonder bedragen"] }, bron(), null);
        return (
          <section key={`${g.medewerker}|${g.opdrachtgever}`} style={kaart} aria-label={`Weekstaat ${monteur} ${opdrachtgever}`}>
            <header className="px-4 py-3 flex items-start gap-3 flex-wrap">
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>{monteur} · {opdrachtgever}</p>
                <p className="text-sm" style={{ color: "var(--text-secondary)" }}>{v.ingevuld} van {v.posten} posten ingevuld · {v.beoordeeld} beoordeeld{ws?.ingediend_op && ws.status !== "teruggezet" ? ` · ingediend ${moment(ws.ingediend_op)}` : ""}</p>
                {ws?.toelichting && ws.status === "teruggezet" && <p className="text-xs" style={{ color: "var(--text-muted)" }}>Toelichting bij terugzetten: {ws.toelichting}</p>}
              </div>
              <span className="rounded-md px-2 py-0.5 text-xs font-semibold" style={{ background: ws?.status === "ingediend" ? "var(--warn-bg, #FBEFC9)" : "var(--bg-surface-2)", color: ws?.status === "ingediend" ? "var(--warn-text)" : "var(--text-muted)" }}>{WS_NAAM[ws?.status ?? "open"]}</span>
            </header>
            <div className="px-4 pb-3 flex items-end gap-2 flex-wrap">
              {ws?.status === "ingediend" && <button type="button" style={primair} disabled={!allesBeoordeeld || a.weekstaat.isPending} onClick={() => a.weekstaat.mutate({ id: ws.id, besluit: "goedgekeurd", toelichting: "" }, { onSuccess: () => toast.success("Weekstaat goedgekeurd"), onError: meldFout })}>Weekstaat goedkeuren</button>}
              {ws && ws.status !== "teruggezet" && !eigenOrders.length && (terug?.id === ws.id ? (
                <form className="flex items-end gap-2 flex-wrap" onSubmit={(e) => { e.preventDefault(); a.weekstaat.mutate({ id: ws.id, besluit: "teruggezet", toelichting: terug.tekst }, { onSuccess: () => { setTerug(null); toast.success("Weekstaat teruggezet"); }, onError: meldFout }); }}>
                  <label className="text-xs flex flex-col gap-1" style={{ color: "var(--text-muted)" }}>Toelichting voor de monteur
                    <input autoFocus value={terug.tekst} onChange={(e) => setTerug({ id: ws.id, tekst: e.target.value })} maxLength={500} style={{ ...invoer, width: 280 }} /></label>
                  <button type="submit" style={rustig} disabled={!terug.tekst.trim() || a.weekstaat.isPending}>Terugzetten</button>
                  <button type="button" style={rustig} onClick={() => setTerug(null)}>Annuleren</button>
                </form>
              ) : <button type="button" style={rustig} onClick={() => setTerug({ id: ws.id, tekst: "" })}>Terugzetten naar de monteur</button>)}
              {g.regels.length > 0 && <>
                <button type="button" style={rustig} onClick={() => download(() => exportPdf(aantallen()))}>Aantallen PDF</button>
                <button type="button" style={rustig} onClick={() => download(() => exportExcel(aantallen()))}>Aantallen Excel</button>
              </>}
              {ws?.status === "ingediend" && !allesBeoordeeld && <p className="text-xs w-full" style={{ color: "var(--warn-text)" }}>Beoordeel eerst alle posten bij Bestekposten; daarna kun je de weekstaat goedkeuren.</p>}
              {!ws && <p className="text-xs w-full" style={{ color: "var(--text-muted)" }}>De monteur dient de weekstaat zelf in zodra alle posten zijn ingevuld.</p>}
            </div>

            {ws?.status === "goedgekeurd" && (
              <div className="px-4 py-3 flex flex-col gap-2" style={{ borderTop: "1px solid var(--planning-border-soft)" }}>
                {inkoop ? (
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="flex-1 text-sm font-semibold" style={{ color: "var(--text-primary)", minWidth: 200 }}>Inkooporder <span style={{ fontFamily: "DM Mono, monospace" }}>{inkoop.nummer}</span> · {euro(regelsVan(inkoop).reduce((s, r) => s + r.bedrag, 0))} inkoop</p>
                    <span className="text-xs" style={{ color: "var(--text-muted)" }}>{inkoop.vrijgegeven_op ? `vrijgegeven ${moment(inkoop.vrijgegeven_op)}` : "niet vrijgegeven aan de monteur"}</span>
                    <button type="button" style={rustig} onClick={() => download(() => exportPdf(orderExport({ titel: `Inkooporder ${inkoop.nummer}`, regels: [...kop, `Monteur: ${monteur}`] }, regelsVan(inkoop))))}>PDF</button>
                    <button type="button" style={inkoop.vrijgegeven_op ? rustig : primair} disabled={a.orderVrijgeven.isPending} onClick={() => a.orderVrijgeven.mutate({ orderId: inkoop.id, aan: !inkoop.vrijgegeven_op }, { onError: meldFout })}>{inkoop.vrijgegeven_op ? "Vrijgave intrekken" : "Vrijgeven aan de monteur"}</button>
                  </div>
                ) : <div><button type="button" style={primair} disabled={a.orderMaken.isPending} onClick={() => a.orderMaken.mutate({ weekstaatId: ws.id, soort: "inkoop" }, { onSuccess: () => toast.success("Inkooporder gemaakt"), onError: meldFout })}>Inkooporder voor de monteur maken</button></div>}
                {inkoop && <p className="text-xs" style={{ color: "var(--text-muted)" }}>De monteur ziet deze order alleen na vrijgave én als bij zijn account het getekende contract is gekoppeld en "Eigen stukprijzen tonen" aan staat.</p>}
                {!staat && <div><button type="button" style={primair} disabled={a.orderMaken.isPending} onClick={() => a.orderMaken.mutate({ weekstaatId: ws.id, soort: "productiestaat" }, { onSuccess: () => toast.success("Productiestaat gemaakt"), onError: meldFout })}>Productiestaat voor {opdrachtgever} maken</button></div>}
              </div>
            )}
            {staat && <Productiestaat order={staat} regels={regelsVan(staat)} kop={[...kop, `Uitgevoerd door: ${monteur}`]} />}
          </section>
        );
      })}

      <h2 className="text-sm font-bold pt-2" style={{ color: "var(--text-primary)" }}>Omzet, inkoop en brutomarge · {weekLabel(weekStart)}</h2>
      <p className="text-xs" style={{ color: "var(--text-secondary)" }}>Alleen goedgekeurde posten, met het tarief dat op de werkdatum gold en bij het akkoord is vastgelegd. Alleen zichtbaar voor managers.</p>
      {perMonteur.totaal.posten === 0 ? <div style={kaart} className="p-4 text-sm">Nog geen goedgekeurde posten in deze week.</div> : <>
        <MargeTabel titel="Per monteur" rijen={perMonteur.rijen} totaal={perMonteur.totaal} />
        <MargeTabel titel="Per project" rijen={perProject.rijen} totaal={perProject.totaal} />
      </>}
      {perMonteur.zonderTarief > 0 && <p role="alert" className="text-sm rounded-xl px-4 py-3" style={{ background: "var(--warn-bg, #FBEFC9)", color: "var(--warn-text)" }}>{perMonteur.zonderTarief} goedgekeurde {perMonteur.zonderTarief === 1 ? "post heeft" : "posten hebben"} geen vastgelegd tarief en {perMonteur.zonderTarief === 1 ? "telt" : "tellen"} niet mee. Zet de beoordeling terug en keur opnieuw goed.</p>}
    </div>
  );
}
