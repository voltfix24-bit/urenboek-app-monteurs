import { useEffect, useMemo, useRef, useState } from "react";
import { useNietHerladen } from "@/hooks/useNietHerladen";
import { format, parseISO } from "date-fns";
import { nl } from "date-fns/locale";
import { Camera, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { MonteurShell } from "@/components/monteur/MonteurShell";
import { useProfile } from "@/hooks/useProfile";
import { fotoLink, uploadKlusFoto, useBestekMonteurActies, useMijnBedragen } from "@/hooks/useBestek";
import { foutTekst } from "@/lib/foutmelding";
import {
  aantalTekst, bestekSignalen, eenheidTekst, invoerHints, isMeer, klusAfgehandeld, leesAantal, naarServerRegels, weekVergrendeld,
  type Bestekcode, type BestekRegel, type InvoerPost, type Weekstaat,
} from "@/lib/stukwerk/bestek";

const veld = { borderRadius: 12, border: "1px solid #4A6F96", background: "#123459", color: "#fff", fontSize: 16 } as const;
const euro = (n: number) => new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR" }).format(n);
const MEERWERK: Record<string, string> = { open: "Meerwerk wacht op besluit", goedgekeurd: "Meerwerk goedgekeurd", afgewezen: "Meerwerk afgewezen: alleen het geplande aantal telt" };

/** Geplande posten van een klus, alleen lezen: code, omschrijving, aantal en eenheid. Nooit een bedrag. */
export function BestekPosten({ regels, codes }: { regels: BestekRegel[]; codes: Map<string, Bestekcode> }) {
  return (
    <ul className="flex flex-col gap-2">
      {regels.map((r) => {
        const c = codes.get(r.code);
        const n = r.uitgevoerd ?? r.gepland ?? 0;
        return (
          <li key={r.id} className="flex items-baseline gap-2">
            <span className="flex-1 min-w-0" style={{ fontSize: 15, overflowWrap: "anywhere" }}>
              <span className="md-num" style={{ fontSize: 12, color: "#9DB8D6", marginRight: 6 }}>{r.code}</span>{c?.omschrijving ?? "Bestekpost"}{r.specificatie ? ` (${r.specificatie})` : ""}
            </span>
            <span className="md-num shrink-0" style={{ fontSize: 15, fontWeight: 500 }}>{r.uitgevoerd !== null && r.gepland !== null && r.uitgevoerd !== r.gepland ? `${aantalTekst(r.uitgevoerd)} van ${aantalTekst(r.gepland)}` : aantalTekst(n)} {eenheidTekst(c?.eenheid ?? "stuk", n)}</span>
          </li>
        );
      })}
    </ul>
  );
}

const nieuwePost = (r: BestekRegel, c: Bestekcode | undefined): InvoerPost => ({
  id: r.id, code: r.code, eenheid: c?.eenheid ?? "stuk", gepland: r.gepland, tekst: r.uitgevoerd === null ? "" : aantalTekst(r.uitgevoerd),
  reden: r.reden_minder ?? "", afwijking: r.afwijking ?? "", specificatie: r.specificatie, fotoPad: r.foto_pad,
});

/** Eén invoer per klus: per geplande bestekpost het werkelijke aantal (ook nul), plus extra posten, reden, afwijking, melding en foto. */
export type InvoerStand = "schoon" | "vuil" | "opgeslagen";

export function BestekKlus({ planningId, datum, regels, codes, weekstaat, sub, terug, opdrachtgever, prijzenVrij, onStand }: {
  planningId: string; datum: string; regels: BestekRegel[]; codes: Bestekcode[]; weekstaat: Weekstaat | null; sub: string; terug: string; opdrachtgever: string; prijzenVrij: boolean;
  /** Meldt of er niet-opgeslagen invoer is, zodat verversen op de achtergrond het formulier niet leegmaakt. */
  onStand?: (stand: InvoerStand) => void;
}) {
  const { profileId } = useProfile();
  const perCode = useMemo(() => new Map(codes.map((c) => [c.code, c])), [codes]);
  const { invullen } = useBestekMonteurActies();
  // Tarieven alleen als de server dat nu toestaat; het antwoord wordt niet bewaard.
  const bedragen = useMijnBedragen(datum, datum, prijzenVrij);
  const tarief = new Map((prijzenVrij ? bedragen.data ?? [] : []).map((b) => [b.regel_id, b]));

  const [posten, setPosten] = useState<InvoerPost[]>(() => regels.map((r) => nieuwePost(r, perCode.get(r.code))));
  const [gemeld, setGemeld] = useState<boolean | null>(regels.find((r) => r.meerwerk_gemeld !== null)?.meerwerk_gemeld ?? null);
  const [bijWie, setBijWie] = useState(regels.find((r) => r.meerwerk_gemeld_bij)?.meerwerk_gemeld_bij ?? "");
  const [extraCode, setExtraCode] = useState("");
  // Niet-opgeslagen invoer: zolang die er is herlaadt de app niet en blijft dit formulier staan bij verversen.
  const [opgeslagen, setOpgeslagen] = useState(false);
  const handtekening = JSON.stringify([posten, gemeld, bijWie]);
  const begin = useRef(handtekening);
  const invoerStand: InvoerStand = opgeslagen ? "opgeslagen" : handtekening !== begin.current ? "vuil" : "schoon";
  const meldStand = useRef(onStand);
  meldStand.current = onStand;
  useEffect(() => { meldStand.current?.(invoerStand); }, [invoerStand]);
  const [bezigFoto, setBezigFoto] = useState<number | null>(null);
  const fotoInvoer = useRef<HTMLInputElement>(null);
  const fotoVoor = useRef<number | null>(null);
  useNietHerladen(invoerStand === "vuil" || bezigFoto !== null, "bestekinvoer");

  const toekomst = datum > format(new Date(), "yyyy-MM-dd");
  const vast = klusAfgehandeld(regels) || weekVergrendeld(weekstaat);
  const alIngevuld = regels.some((r) => r.uitgevoerd !== null);
  const zet = (i: number, upd: Partial<InvoerPost>) => setPosten((p) => p.map((x, j) => (j === i ? { ...x, ...upd } : x)));
  const hints = invoerHints({ posten, gemeld, bijWie });
  const meer = posten.some((p) => { const n = leesAantal(p.tekst, p.eenheid); return n !== null && n > (p.gepland ?? 0); });
  const signalen = bestekSignalen(posten);
  const terugLabel = terug.startsWith("/mijn-weekproductie") ? "Terug naar productie" : "Terug naar planning";

  const kiesFoto = async (bestand: File | undefined) => {
    const i = fotoVoor.current;
    if (!bestand || i === null || !profileId) return;
    setBezigFoto(i);
    try { zet(i, { fotoPad: await uploadKlusFoto(profileId, planningId, bestand) }); }
    catch (e) { toast.error(foutTekst(e, "De foto kon niet worden toegevoegd. Probeer het opnieuw.")); }
    finally { setBezigFoto(null); if (fotoInvoer.current) fotoInvoer.current.value = ""; }
  };
  const bekijkFoto = async (pad: string) => {
    try { window.open(await fotoLink(pad), "_blank", "noopener,noreferrer"); } catch (e) { toast.error(foutTekst(e, "De foto kon niet worden geopend.")); }
  };
  const opslaan = () => invullen.mutate({ planningId, regels: naarServerRegels(posten), gemeld: meer ? gemeld : null, bijWie: meer && gemeld ? bijWie.trim() : "" }, {
    onSuccess: () => { setOpgeslagen(true); toast.success("Aantallen opgeslagen"); },
    onError: (e) => toast.error(foutTekst(e, "Opslaan lukte niet. Je invoer staat er nog; probeer het opnieuw.")),
  });

  const voet = vast || toekomst ? undefined : (
    <div className="flex flex-col gap-2">
      {hints.length > 0 && <ul className="flex flex-col gap-0.5" aria-live="polite">{hints.map((h) => <li key={h} style={{ fontSize: 13, color: "#F5B400" }}>{h}</li>)}</ul>}
      <button type="button" className="md-btn-primair w-full" disabled={hints.length > 0 || invullen.isPending} onClick={opslaan}>{invullen.isPending ? "Bezig…" : alIngevuld ? "Wijzigingen opslaan" : "Aantallen opslaan"}</button>
    </div>
  );

  return (
    <MonteurShell titel="Bestekposten invullen" sub={sub} terug={terug} terugLabel={terugLabel} nav={voet ? null : undefined} voet={voet}>
      <div className="flex flex-col gap-4 pb-6">
        {toekomst && <p className="md-groep p-4" style={{ fontSize: 15, color: "#C9DDF2" }}>Invullen kan vanaf de werkdag zelf. Hieronder staat wat er gepland is.</p>}
        {vast && <p className="md-groep p-4" style={{ fontSize: 15, color: "#C9DDF2" }}>{weekVergrendeld(weekstaat) ? (weekstaat!.status === "goedgekeurd" ? "Je weekstaat is goedgekeurd. Wijzigen kan niet meer." : "Je weekstaat is ingediend. Wijzigen kan niet meer; kantoor kan hem terugzetten.") : "Kantoor heeft deze klus beoordeeld. Wijzigen kan niet meer."}</p>}
        {weekstaat?.status === "teruggezet" && weekstaat.toelichting && <p className="rounded-2xl p-4" style={{ fontSize: 15, background: "rgba(245,180,0,0.12)", border: "1px solid rgba(245,180,0,0.45)", color: "#F5B400" }}>Kantoor heeft je weekstaat teruggezet: {weekstaat.toelichting}</p>}

        {(vast || toekomst) ? (
          <section className="md-groep p-4 flex flex-col gap-3" aria-label="Posten">
            <BestekPosten regels={regels} codes={perCode} />
            {regels.filter((r) => r.status === "afgewezen" || r.correctie_toelichting || r.meerwerk_status !== "nvt").map((r) => (
              <p key={r.id} style={{ fontSize: 13, lineHeight: 1.45, color: "#C9DDF2" }}>
                <span className="md-num">{r.code}</span>: {[r.status === "afgewezen" ? "afgewezen door kantoor" : r.status === "goedgekeurd" ? `akkoord kantoor voor ${aantalTekst(r.goedgekeurd_aantal ?? 0)}` : null, MEERWERK[r.meerwerk_status] ?? null, r.correctie_toelichting ? `toelichting: ${r.correctie_toelichting}` : null].filter(Boolean).join(" · ")}
              </p>
            ))}
          </section>
        ) : (
          <>
            {!alIngevuld && <button type="button" className="md-btn-sec w-full" onClick={() => setPosten((p) => p.map((x) => (x.gepland !== null && !x.tekst ? { ...x, tekst: aantalTekst(x.gepland) } : x)))}>Alles volgens planning invullen</button>}
            <input ref={fotoInvoer} type="file" accept="image/*" className="hidden" aria-hidden tabIndex={-1} onChange={(e) => kiesFoto(e.target.files?.[0])} />
            {posten.map((p, i) => {
              const c = perCode.get(p.code);
              const n = leesAantal(p.tekst, p.eenheid);
              const minder = n !== null && p.gepland !== null && n < p.gepland;
              const t = p.id ? tarief.get(p.id) : undefined;
              const veldId = `post-${i}`;
              return (
                <section key={p.id ?? `extra-${i}`} className="md-groep p-4 flex flex-col gap-3" aria-label={`${p.code} ${c?.omschrijving ?? ""}`}>
                  <div className="flex items-start gap-2">
                    <div className="flex-1 min-w-0">
                      <p className="md-num" style={{ fontSize: 12, color: "#9DB8D6" }}>{p.code}{p.id === null ? " · extra post" : ""}</p>
                      <h2 style={{ fontSize: 17, fontWeight: 500, overflowWrap: "anywhere" }}>{c?.omschrijving ?? "Bestekpost"}</h2>
                      {p.id !== null && p.specificatie && <p style={{ fontSize: 13, color: "#C9DDF2" }}>{p.specificatie}</p>}
                    </div>
                    {p.id === null && <button type="button" className="md-icon-btn" aria-label={`Extra post ${p.code} weghalen`} onClick={() => setPosten((l) => l.filter((_, j) => j !== i))}><Trash2 size={18} aria-hidden /></button>}
                  </div>
                  {c?.uitleg && <details style={{ fontSize: 13, color: "#C9DDF2", lineHeight: 1.45 }}><summary className="cursor-pointer" style={{ minHeight: 28, color: "#7BD99A" }}>Wat hoort hierbij?</summary><p className="mt-1">{c.uitleg}</p></details>}
                  <div className="flex items-end gap-3">
                    <label htmlFor={veldId} className="flex-1 min-w-0 flex flex-col gap-1.5" style={{ fontSize: 13, color: "#C9DDF2" }}>
                      Uitgevoerd ({eenheidTekst(p.eenheid, 2)}){p.gepland !== null ? ` · gepland ${aantalTekst(p.gepland)}` : ""}
                      <input id={veldId} inputMode={p.eenheid === "meter" ? "decimal" : "numeric"} value={p.tekst} onChange={(e) => zet(i, { tekst: e.target.value })} placeholder={p.eenheid === "meter" ? "0,00" : "0"} className="px-3 md-num w-full" style={{ ...veld, height: 52, fontSize: 20 }} aria-invalid={p.tekst !== "" && n === null} />
                    </label>
                    {t?.tarief != null && <p className="md-num pb-1 text-right" style={{ fontSize: 13, color: "#C9DDF2" }}>{euro(t.tarief)} per {p.eenheid}{n !== null && <><br /><span style={{ fontSize: 15, color: "#fff" }}>{euro(Math.round(t.tarief * n * 100) / 100)}</span></>}</p>}
                  </div>
                  {p.id === null && <label className="flex flex-col gap-1.5" style={{ fontSize: 13, color: "#C9DDF2" }}>Specificatie (niet verplicht)
                    <input value={p.specificatie} maxLength={200} onChange={(e) => zet(i, { specificatie: e.target.value })} className="px-3 w-full" style={{ ...veld, height: 48 }} /></label>}
                  {minder && <label className="flex flex-col gap-1.5" style={{ fontSize: 13, color: "#C9DDF2" }}>Waarom minder dan gepland?
                    <textarea value={p.reden} maxLength={500} onChange={(e) => zet(i, { reden: e.target.value })} rows={2} className="px-3 py-2" style={veld} /></label>}
                  <label className="flex flex-col gap-1.5" style={{ fontSize: 13, color: "#C9DDF2" }}>Afwijking (niet verplicht)
                    <input value={p.afwijking} maxLength={500} onChange={(e) => zet(i, { afwijking: e.target.value })} placeholder="Bijvoorbeeld: meer dan 1 m verlengd" className="px-3 w-full" style={{ ...veld, height: 48 }} /></label>
                  <div className="flex items-center gap-3">
                    <button type="button" className="md-btn-sec flex-1" style={{ minHeight: 44, fontSize: 14 }} disabled={bezigFoto !== null} onClick={() => { fotoVoor.current = i; fotoInvoer.current?.click(); }}>
                      <Camera size={18} aria-hidden /> {bezigFoto === i ? "Bezig…" : p.fotoPad ? "Foto vervangen" : "Foto toevoegen"}
                    </button>
                    {p.fotoPad && <button type="button" className="md-link" onClick={() => bekijkFoto(p.fotoPad!)}>Bekijk foto</button>}
                    {p.fotoPad && <button type="button" className="md-icon-btn" aria-label="Foto weghalen" onClick={() => zet(i, { fotoPad: null })}><Trash2 size={18} aria-hidden /></button>}
                  </div>
                </section>
              );
            })}

            <section className="md-groep p-4 flex flex-col gap-2" aria-label="Extra post toevoegen">
              <label htmlFor="extra-post" style={{ fontSize: 13, color: "#C9DDF2" }}>Meer gedaan dan gepland? Voeg een extra post toe.</label>
              <div className="flex gap-2">
                <select id="extra-post" value={extraCode} onChange={(e) => setExtraCode(e.target.value)} className="flex-1 min-w-0 px-2" style={{ ...veld, height: 48, fontSize: 15 }}>
                  <option value="">Kies een bestekpost</option>
                  {codes.filter((c) => c.actief).map((c) => <option key={c.code} value={c.code}>{c.code} · {c.omschrijving}</option>)}
                </select>
                <button type="button" className="md-btn-sec" style={{ minHeight: 48, padding: "0 16px" }} disabled={!extraCode} onClick={() => {
                  const c = perCode.get(extraCode);
                  if (!c) return;
                  setPosten((l) => [...l, { id: null, code: c.code, eenheid: c.eenheid, gepland: null, tekst: "", reden: "", afwijking: "", specificatie: "", fotoPad: null }]);
                  setExtraCode("");
                }}>Toevoegen</button>
              </div>
            </section>

            {signalen.map((s) => <p key={s} role="note" className="rounded-2xl p-4" style={{ fontSize: 14, lineHeight: 1.45, background: "rgba(245,180,0,0.12)", border: "1px solid rgba(245,180,0,0.45)", color: "#F5E3A6" }}>{s}</p>)}

            {meer && (
              <fieldset className="md-groep p-4 flex flex-col gap-3">
                <legend className="sr-only">Extra werk melden</legend>
                <p style={{ fontSize: 15 }}>Je hebt meer gedaan dan gepland. Heb je dat gemeld bij de uitvoerder van {opdrachtgever}?</p>
                <div className="grid grid-cols-2 gap-2">
                  {[{ w: true, l: "Ja, gemeld" }, { w: false, l: "Nog niet" }].map((o) => (
                    <button key={o.l} type="button" aria-pressed={gemeld === o.w} onClick={() => setGemeld(o.w)} className="rounded-xl" style={{ minHeight: 48, fontSize: 15, fontWeight: 500, background: gemeld === o.w ? "#18A84A" : "#1A4675", color: gemeld === o.w ? "#081C33" : "#fff" }}>{o.l}</button>
                  ))}
                </div>
                {gemeld && <label className="flex flex-col gap-1.5" style={{ fontSize: 13, color: "#C9DDF2" }}>Bij wie heb je het gemeld?
                  <input value={bijWie} maxLength={120} onChange={(e) => setBijWie(e.target.value)} placeholder="Naam van de uitvoerder" className="px-3 w-full" style={{ ...veld, height: 48 }} /></label>}
                {gemeld === false && <p style={{ fontSize: 13, lineHeight: 1.45, color: "#C9DDF2" }}>Je kunt opslaan en het later melden. Zolang het niet gemeld is, kan kantoor het extra werk niet beoordelen.</p>}
                <p style={{ fontSize: 13, lineHeight: 1.45, color: "#9DB8D6" }}>Gemeld is nog geen goedkeuring. Extra werk telt pas mee na een besluit over het meerwerk.</p>
              </fieldset>
            )}
            {alIngevuld && regels.some((r) => isMeer(r) && r.meerwerk_gemeld !== true) && <p style={{ fontSize: 13, color: "#F5B400", padding: "0 4px" }}>Het extra werk is nog niet gemeld bij de uitvoerder.</p>}
          </>
        )}
      </div>
    </MonteurShell>
  );
}
