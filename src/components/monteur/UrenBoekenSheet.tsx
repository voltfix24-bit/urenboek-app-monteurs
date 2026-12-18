import { foutTekst } from "@/lib/foutmelding";
import { useEffect, useState } from "react";
import { format } from "date-fns";
import { nl } from "date-fns/locale";
import { Minus, Plus, X, Check, Hourglass } from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { supabase } from "@/integrations/supabase/client";
import { useDoelMedewerker } from "@/hooks/useMonteurData";
import { boekingsRuimte, magGeplandeDagBoeken } from "@/lib/planningHours";
import { checkOveruren } from "@/lib/overurenCheck";
import { fmtDuur, groepeerPerProject, hhmm, locatieVan, minuten, type MijnPlanningRegel } from "@/lib/monteurView";
import type { MijnBoeking } from "@/hooks/useMonteurData";

const STAP = 15;
const MAX = 12 * 60;

/** Geplande netto uren per planningsregel, gelijk aan de bestaande Planning-berekening (60 min pauze, op halve uren). */
export function geplandeUren(r: Pick<MijnPlanningRegel, "starttijd" | "eindtijd">): number {
  const diff = (minuten(hhmm(r.eindtijd)) - minuten(hhmm(r.starttijd))) / 60 - 1;
  return Math.max(0.5, Math.round(diff * 2) / 2);
}

/** Opmerking is verplicht zodra het totaal afwijkt van de planning. */
export function opmerkingVerplicht(totaalMin: number, geplandMin: number): boolean {
  return totaalMin !== geplandMin;
}

interface Props {
  open: boolean;
  onClose: () => void;
  regels: MijnPlanningRegel[];
  dagRegels: MijnPlanningRegel[];
  dagBoekingen: MijnBoeking[];
}

export function UrenBoekenSheet({ open, onClose, regels, dagRegels, dagBoekingen }: Props) {
  // Uren gaan op naam van jezelf, of van het gekozen ploeglid bij een onderaannemer.
  const { id: profileId, isAnder } = useDoelMedewerker();
  const qc = useQueryClient();
  const klussen = groepeerPerProject(regels);
  const [actiefProject, setActiefProject] = useState<string | null>(null);
  const actief = klussen.find((k) => k.regels[0].project_id === actiefProject) ?? klussen[0];
  const eerste = actief?.regels[0];
  const geplandMin = Math.round((actief?.regels ?? []).reduce((s, r) => s + geplandeUren(r), 0) * 60);
  const bestaand = eerste ? dagBoekingen.find((b) => b.project_id === eerste.project_id && b.status !== "goedgekeurd") : undefined;
  const [totaal, setTotaal] = useState(geplandMin);
  const [opmerking, setOpmerking] = useState("");
  const [fout, setFout] = useState(false);
  const [bezig, setBezig] = useState(false);
  const [klaar, setKlaar] = useState<{ min: number; overMin: number; opmerking: string } | null>(null);

  // Bij meerdere klussen opent de eerste die nog geen geldige boeking heeft.
  useEffect(() => {
    if (!open) return;
    const volgende = klussen.find((k) => !dagBoekingen.some((b) => b.project_id === k.regels[0].project_id && b.status !== "afgekeurd"));
    setActiefProject((volgende ?? klussen[0])?.regels[0].project_id ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open || !eerste) return;
    setTotaal(bestaand && bestaand.status !== "afgekeurd" ? Math.round(bestaand.uren * 60) : geplandMin);
    setOpmerking(""); setFout(false); setKlaar(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, geplandMin, eerste?.project_id]);
  if (!eerste) return null;

  const verschil = totaal - geplandMin;
  const dagMax = dagRegels.reduce((s, r) => s + geplandeUren(r), 0);
  const overig = dagBoekingen.filter((b) => b.status !== "afgekeurd" && b.id !== bestaand?.id).reduce((s, b) => s + b.uren, 0);
  const ruimte = boekingsRuimte(dagMax, overig);
  // Alleen weergave: bij een volle dag weigert boek() hieronder; dan geen belofte van een overurenmelding tonen.
  const dagVol = ruimte <= 0;
  const alGoedgekeurd = dagBoekingen.some((b) => b.project_id === eerste.project_id && b.status === "goedgekeurd");
  const locatie = locatieVan(eerste) ?? eerste.project_naam;
  const datumKort = format(new Date(eerste.datum + "T12:00:00"), "EEE d MMM", { locale: nl });

  async function boek() {
    if (!profileId || bezig) return;
    if (alGoedgekeurd) { toast.error("De uren voor deze klus zijn al goedgekeurd. Wijzigen kan niet meer."); return; }
    if (opmerkingVerplicht(totaal, geplandMin) && !opmerking.trim()) { setFout(true); return; }
    if (!magGeplandeDagBoeken(eerste.datum, format(new Date(), "yyyy-MM-dd"))) { toast.error("Uren indienen kan vanaf de geplande werkdag, niet eerder."); return; }
    if (!navigator.onLine) { toast.error("Je hebt geen verbinding. Dien je uren in zodra je weer bereik hebt."); return; }
    const gevraagd = totaal / 60;
    // Namens een ploeglid kan geen overurenmelding worden ingediend: meer dan het dagmaximum wordt geweigerd, zoals voorheen.
    if (isAnder && gevraagd > ruimte) { toast.error(`Voor deze dag kun je nog maximaal ${fmtDuur(Math.max(ruimte, 0) * 60)} uur indienen. Was het meer, laat dan eerst de planning aanpassen.`); return; }
    const teBoeken = Math.min(gevraagd, ruimte);
    if (teBoeken <= 0) { toast.error("De geplande uren van deze dag zijn al ingediend. Was het meer, vraag je planner dan om de planning aan te passen."); return; }
    setBezig(true);
    try {
      const opm = opmerking.trim();
      const beschrijving = verschil !== 0
        ? `monteren — afwijking ${verschil > 0 ? "+" : "-"}${fmtDuur(Math.abs(verschil))}: ${opm}`
        : "monteren";
      if (bestaand) {
        const { error } = await supabase.from("uren_boekingen").update({ uren: teBoeken, beschrijving, type: "monteren", status: "ingediend", afkeur_reden: null }).eq("id", bestaand.id);
        if (error) throw error;
      } else {
        const { data, error } = await supabase.from("uren_boekingen").insert({ medewerker_id: profileId, project_id: eerste.project_id, datum: eerste.datum, uren: teBoeken, type: "monteren", beschrijving, status: "concept" }).select("id").single();
        if (error || !data) throw error ?? new Error("");
        const { error: e2 } = await supabase.from("uren_boekingen").update({ status: "ingediend" }).eq("id", data.id);
        if (e2) throw e2;
      }
      if (gevraagd > teBoeken) {
        const { error: meldFout } = await supabase.from("overuren_meldingen").insert({
          medewerker_id: profileId, datum: eerste.datum, type: "boven_planning", geboekte_uren: gevraagd,
          limiet_uren: dagMax, ingeplande_uren: dagMax, toelichting: opm, status: "open",
        });
        if (meldFout) {
          // De geplande uren staan erin; de extra uren zijn niet gemeld. Nooit als geslaagd tonen.
          qc.invalidateQueries({ queryKey: ["mijn-boekingen"] });
          toast.error(`${fmtDuur(teBoeken * 60)} uur is ingediend. De overurenmelding voor de extra tijd is niet verstuurd. Geef die zelf door aan je planner.`);
          return;
        }
      }
      await checkOveruren(profileId, eerste.datum, eerste.project_id, teBoeken).catch(() => undefined);
      qc.invalidateQueries({ queryKey: ["mijn-boekingen"] });
      setKlaar({ min: Math.round(teBoeken * 60), overMin: Math.round((gevraagd - teBoeken) * 60), opmerking: opm });
    } catch (e) {
      toast.error(foutTekst(e, "De uren zijn niet opgeslagen. Controleer je verbinding en probeer het opnieuw."));
    } finally {
      setBezig(false);
    }
  }

  const stapKnop = (richting: -1 | 1) => (
    <button type="button" aria-label={richting < 0 ? "15 minuten minder" : "15 minuten meer"}
      disabled={richting < 0 ? totaal - STAP < 0 : totaal + STAP > MAX}
      onClick={() => { setTotaal(totaal + richting * STAP); setFout(false); }}
      className="inline-flex items-center justify-center disabled:opacity-40" style={{ width: 64, height: 64, borderRadius: 20, background: "#1A4675" }}>
      {richting < 0 ? <Minus size={26} strokeWidth={2} /> : <Plus size={26} strokeWidth={2} />}
    </button>
  );

  return (
    <BottomSheet open={open} onClose={onClose} className="monteur-dark" ariaLabel="Uren boeken" topRadius={24}>
      <div className="flex items-center justify-between">
        <h2 style={{ fontSize: 20, fontWeight: 500 }}>{klaar ? "" : "Uren boeken"}</h2>
        <button type="button" aria-label="Sluiten" onClick={onClose} className="inline-flex items-center justify-center rounded-xl" style={{ width: 44, height: 44, background: "#1A4675" }}><X size={20} strokeWidth={2} /></button>
      </div>
      {klaar ? (
        <div className="text-center pt-2 pb-2">
          <span className="inline-flex items-center justify-center rounded-full mb-3" style={{ width: 72, height: 72, background: "#18A84A" }}><Check size={36} strokeWidth={2} color="#081C33" /></span>
          <p style={{ fontSize: 22, fontWeight: 500 }}>Uren ingediend</p>
          <p className="md-num" style={{ fontSize: 15, color: "#C9DDF2" }}>{fmtDuur(klaar.min)} uur · {datumKort}</p>
          {klaar.overMin > 0 && <p className="md-num" style={{ fontSize: 15, color: "#C9DDF2", marginTop: 4 }}>{fmtDuur(klaar.overMin)} extra is als aparte overurenmelding naar je planner gestuurd.</p>}
          {klaar.opmerking && <blockquote className="my-3 mx-auto rounded-xl px-4 py-3 text-left" style={{ background: "#123459", fontSize: 15, color: "#C9DDF2", borderLeft: "3px solid #4A6F96" }}>"{klaar.opmerking}"</blockquote>}
          <div className="my-3"><span className="md-pil" style={{ background: "#1A4675", color: "#C9DDF2" }}><Hourglass size={14} strokeWidth={2} /> Wacht op goedkeuring</span></div>
          <div className="grid grid-cols-2 gap-3 mt-4">
            <button type="button" className="md-btn-sec" style={{ minHeight: 52 }} onClick={() => { setKlaar(null); setOpmerking(klaar.opmerking); }}>Wijzigen</button>
            <button type="button" className="md-btn-primair" onClick={onClose}>Klaar</button>
          </div>
        </div>
      ) : (
        <>
          {klussen.length > 1 && (
            <div className="mb-4">
              <p style={{ fontSize: 13, color: "#9DB8D6", marginBottom: 8 }}>Kies een klus</p>
              <div className="grid gap-2" role="group" aria-label="Klus waarvoor je uren boekt">
                {klussen.map((k) => {
                  const r = k.regels[0];
                  const b = dagBoekingen.find((x) => x.project_id === r.project_id && x.status !== "afgekeurd");
                  const vast = b?.status === "goedgekeurd";
                  const geselecteerd = eerste.project_id === r.project_id;
                  return (
                    <button key={r.project_id} type="button" disabled={vast} aria-pressed={geselecteerd}
                      onClick={() => setActiefProject(r.project_id)}
                      className="flex items-center gap-3 px-3 disabled:opacity-60"
                      style={{ minHeight: 64, borderRadius: 14, background: geselecteerd ? "#1A4675" : "#123459", border: geselecteerd ? "1px solid #C9DDF2" : "1px solid transparent" }}>
                      <span className="flex-1 min-w-0 text-left">
                        <span className="block truncate" style={{ fontSize: 15, fontWeight: 500 }}>{locatieVan(r) ?? r.project_naam}</span>
                        <span className="block truncate md-num" style={{ fontSize: 12, color: "#9DB8D6" }}>#{r.project_nummer} · {hhmm(k.regels[0].starttijd)} – {hhmm(k.regels[k.regels.length - 1].eindtijd)}</span>
                      </span>
                      <span className="shrink-0 md-num" style={{ fontSize: 12, color: vast ? "#7BD99A" : "#C9DDF2" }}>
                        {vast ? "Goedgekeurd" : b ? `${fmtDuur(b.uren * 60)} ${b.status === "ingediend" ? "ingediend" : "geboekt"}` : "Nog boeken"}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          <p className="capitalize-first" style={{ fontSize: 15, color: "#C9DDF2", marginBottom: 18 }}><span className="capitalize">{datumKort}</span> · {locatie}</p>
          {bestaand?.status === "afgekeurd" && <p className="rounded-xl p-3 mb-3" style={{ background: "rgba(240,112,112,0.18)", fontSize: 13, color: "#FF9C9C" }}>Afgekeurd. Reden: {bestaand.afkeur_reden || "geen reden opgegeven"}. Pas je uren aan en dien ze opnieuw in.</p>}
          <p className="text-center" style={{ fontSize: 13, color: "#9DB8D6" }}>Gewerkte uren</p>
          <div className="flex items-center justify-between my-2">
            {stapKnop(-1)}
            <span className="md-num" style={{ fontSize: 52, fontWeight: 500 }} aria-live="polite">{fmtDuur(totaal)}</span>
            {stapKnop(1)}
          </div>
          <div className="text-center my-3">
            {verschil > 0 ? (
              <>
                <span className="md-pil md-num" style={{ background: "#F5B400", color: "#081C33" }}>{fmtDuur(verschil)} meer dan gepland</span>
                {!dagVol && <p style={{ fontSize: 13, color: "#9DB8D6", marginTop: 6 }}>{totaal / 60 <= ruimte ? "Past nog binnen je geplande uren van deze dag"
                  : isAnder ? "Meer dan gepland indienen kan alleen na een aangepaste planning"
                  : `Je dient ${fmtDuur(ruimte * 60)} in. De rest gaat als aparte overurenmelding naar je planner`}</p>}
              </>
            ) : verschil < 0 ? (
              <span className="md-pil md-num" style={{ background: "#1A4675", color: "#C9DDF2" }}>{fmtDuur(-verschil)} minder dan gepland</span>
            ) : (
              <span className="md-pil" style={{ background: "#1A4675", color: "#C9DDF2" }}>Volgens je planning</span>
            )}
          </div>
          {verschil !== 0 && (
            <div className="mb-3">
              <label htmlFor="opm-planner" style={{ fontSize: 13, color: "#9DB8D6" }}>Opmerking voor je planner</label>
              <textarea id="opm-planner" value={opmerking} onChange={(e) => { setOpmerking(e.target.value); setFout(false); }} rows={2}
                placeholder="Bijvoorbeeld: storing, later klaar" className="w-full mt-1 rounded-xl px-3 py-3"
                style={{ background: "#123459", color: "#fff", fontSize: 15, border: fout ? "1px solid #F5B400" : "1px solid transparent" }} />
              {fout && <p role="alert" style={{ fontSize: 13, color: "#F5B400", marginTop: 4 }}>Schrijf kort waarom het afweek van de planning.</p>}
            </div>
          )}
          {dagVol && !alGoedgekeurd && (
            <p role="status" className="rounded-xl p-3 mb-3" style={{ background: "rgba(245,180,0,0.12)", border: "1px solid rgba(245,180,0,0.45)", fontSize: 13, lineHeight: 1.45, color: "#C9DDF2" }}>
              Deze dag is vol: de geplande uren zijn al ingediend. Indienen voor deze klus kan nu niet. Was het meer, vraag je planner dan om de planning aan te passen.
            </p>
          )}
          <button type="button" className="md-btn-primair w-full sticky bottom-0" disabled={bezig} onClick={boek}>
            {bezig ? "Bezig…" : `${fmtDuur(totaal)} uur indienen`}
          </button>
        </>
      )}
    </BottomSheet>
  );
}
