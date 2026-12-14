import { useEffect, useState } from "react";
import { format } from "date-fns";
import { nl } from "date-fns/locale";
import { Minus, Plus } from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { supabase } from "@/integrations/supabase/client";
import { useProfile } from "@/hooks/useProfile";
import { boekingsRuimte, magGeplandeDagBoeken } from "@/lib/planningHours";
import { checkOveruren } from "@/lib/overurenCheck";
import { fmtDuur, fmtTijd, hhmm, locatieVan, minuten, nettoMinuten, type MijnPlanningRegel } from "@/lib/monteurView";
import type { MijnBoeking } from "@/hooks/useMonteurData";

const PAUZE_STANDAARD = 60; // bedrijfsregel: pauze is 60 minuten
const STAP = 15;

/** Geplande netto uren per planningsregel, gelijk aan de bestaande Planning-berekening (60 min pauze, op halve uren). */
export function geplandeUren(r: Pick<MijnPlanningRegel, "starttijd" | "eindtijd">): number {
  const diff = (minuten(hhmm(r.eindtijd)) - minuten(hhmm(r.starttijd))) / 60 - 1;
  return Math.max(0.5, Math.round(diff * 2) / 2);
}

interface Props {
  open: boolean;
  onClose: () => void;
  /** Planningsregels van deze locatie op deze dag (zelfde project). */
  regels: MijnPlanningRegel[];
  /** Alle planningsregels van die dag (voor het dagmaximum). */
  dagRegels: MijnPlanningRegel[];
  /** Boekingen van die dag. */
  dagBoekingen: MijnBoeking[];
}

export function UrenBoekenSheet({ open, onClose, regels, dagRegels, dagBoekingen }: Props) {
  const { profileId } = useProfile();
  const qc = useQueryClient();
  const eerste = regels[0];
  const startPlan = eerste ? Math.min(...regels.map((r) => minuten(hhmm(r.starttijd)))) : 420;
  const eindPlan = eerste ? Math.max(...regels.map((r) => minuten(hhmm(r.eindtijd)))) : 960;
  const [begin, setBegin] = useState(startPlan);
  const [eind, setEind] = useState(eindPlan);
  const [pauze, setPauze] = useState(PAUZE_STANDAARD);
  const [bezig, setBezig] = useState(false);

  useEffect(() => { if (open) { setBegin(startPlan); setEind(eindPlan); setPauze(PAUZE_STANDAARD); } }, [open, startPlan, eindPlan]);
  if (!eerste) return null;

  const afgekeurd = dagBoekingen.find((b) => b.project_id === eerste.project_id && b.status === "afgekeurd");
  const totaalMin = nettoMinuten(begin, eind, pauze);
  const geplandMin = Math.round(regels.reduce((s, r) => s + geplandeUren(r), 0) * 60);
  const verschil = totaalMin - geplandMin;
  const dagMax = dagRegels.reduce((s, r) => s + geplandeUren(r), 0);
  const overig = dagBoekingen.filter((b) => b.status !== "afgekeurd" && b.id !== afgekeurd?.id).reduce((s, b) => s + b.uren, 0);
  const ruimte = boekingsRuimte(dagMax, overig);
  const locatie = locatieVan(eerste) ?? eerste.project_naam;
  const datumLabel = format(new Date(eerste.datum + "T12:00:00"), "EEE d MMM", { locale: nl });

  async function bevestig() {
    if (!profileId || bezig) return;
    const vandaag = format(new Date(), "yyyy-MM-dd");
    if (!magGeplandeDagBoeken(eerste.datum, vandaag)) { toast.error("Uren boeken kan pas op de geplande dag of daarna."); return; }
    if (!navigator.onLine) { toast.error("Geen verbinding, boek later."); return; }
    const gevraagd = totaalMin / 60;
    const teBoeken = Math.min(gevraagd, ruimte);
    if (teBoeken <= 0) { toast.error("Je planning voor deze dag is al volledig geboekt. Vraag je planner om de planning aan te passen."); return; }
    setBezig(true);
    try {
      const beschrijving = `monteren — ${fmtTijd(begin)}–${fmtTijd(eind)}, pauze ${fmtDuur(pauze)}${gevraagd > teBoeken ? ` (gewerkt ${fmtDuur(totaalMin)})` : ""}`;
      let id = afgekeurd?.id;
      if (id) {
        const { error } = await supabase.from("uren_boekingen").update({ uren: teBoeken, beschrijving, type: "monteren", status: "ingediend", afkeur_reden: null }).eq("id", id);
        if (error) throw error;
      } else {
        const { data, error } = await supabase.from("uren_boekingen").insert({ medewerker_id: profileId, project_id: eerste.project_id, datum: eerste.datum, uren: teBoeken, type: "monteren", beschrijving, status: "concept" }).select("id").single();
        if (error || !data) throw error ?? new Error("Opslaan mislukt");
        id = data.id;
        const { error: e2 } = await supabase.from("uren_boekingen").update({ status: "ingediend" }).eq("id", id);
        if (e2) throw e2;
      }
      if (gevraagd > teBoeken) {
        await supabase.from("overuren_meldingen").insert({
          medewerker_id: profileId, datum: eerste.datum, type: "boven_planning", geboekte_uren: gevraagd,
          limiet_uren: dagMax, ingeplande_uren: dagMax, toelichting: `${fmtDuur((gevraagd - teBoeken) * 60)} meer dan gepland (${fmtTijd(begin)}–${fmtTijd(eind)}, pauze ${fmtDuur(pauze)})`, status: "open",
        });
      }
      await checkOveruren(profileId, eerste.datum, eerste.project_id, teBoeken).catch(() => undefined);
      toast.success("Ingediend · wacht op akkoord");
      qc.invalidateQueries({ queryKey: ["mijn-boekingen"] });
      onClose();
    } catch (e) {
      toast.error("Uren konden niet worden opgeslagen: " + ((e as Error)?.message ?? "onbekende fout"));
    } finally {
      setBezig(false);
    }
  }

  const Rij = ({ label, waarde, set, min, max }: { label: string; waarde: number; set: (n: number) => void; min: number; max: number }) => (
    <div className="flex items-center justify-between py-2" style={{ borderBottom: "1px solid #1F4A75" }}>
      <span style={{ fontSize: 16, color: "#C9DDF2" }}>{label}</span>
      <div className="flex items-center gap-2">
        <button type="button" aria-label={`${label} 15 minuten eerder`} className="md-btn-sec !p-0" style={{ width: 48 }} disabled={waarde - STAP < min} onClick={() => set(waarde - STAP)}><Minus size={20} /></button>
        <span className="md-num text-center" style={{ minWidth: 64, fontSize: 20, fontWeight: 500 }}>{label === "Pauze" ? fmtDuur(waarde) : fmtTijd(waarde)}</span>
        <button type="button" aria-label={`${label} 15 minuten later`} className="md-btn-sec !p-0" style={{ width: 48 }} disabled={waarde + STAP > max} onClick={() => set(waarde + STAP)}><Plus size={20} /></button>
      </div>
    </div>
  );

  return (
    <BottomSheet open={open} onClose={onClose} className="monteur-dark" ariaLabel="Uren boeken" topRadius={24}>
      <p style={{ fontSize: 13, color: "#9DB8D6" }}>Uren boeken</p>
      <h2 style={{ fontSize: 18, fontWeight: 500, marginBottom: 12 }}><span className="capitalize">{datumLabel}</span> · {locatie}</h2>
      {afgekeurd && <p className="md-card p-3 mb-3" style={{ fontSize: 14, borderColor: "#F07070" }}>Afgekeurd: {afgekeurd.afkeur_reden || "geen reden"} — corrigeer en bevestig opnieuw.</p>}
      <Rij label="Begin" waarde={begin} set={setBegin} min={0} max={eind - STAP} />
      <Rij label="Eind" waarde={eind} set={setEind} min={begin + STAP} max={1440 - STAP} />
      <Rij label="Pauze" waarde={pauze} set={setPauze} min={0} max={180} />
      <div className="text-center my-4">
        <div className="md-num" style={{ fontSize: 44, fontWeight: 500 }}>{fmtDuur(totaalMin)}</div>
        <div style={{ fontSize: 13, color: "#9DB8D6" }}>Gepland {fmtDuur(geplandMin)}</div>
      </div>
      {verschil > 0 && (
        <p className="md-geel rounded-xl p-3 mb-3" style={{ fontSize: 14 }}>{fmtDuur(verschil)} meer dan gepland. Gaat als overuren naar je planner.</p>
      )}
      {verschil < 0 && (
        <p className="md-card p-3 mb-3" style={{ fontSize: 14, color: "#C9DDF2" }}>{fmtDuur(-verschil)} minder dan gepland.</p>
      )}
      <button type="button" className="md-btn-primair w-full" disabled={bezig || totaalMin <= 0} onClick={bevestig}>
        {bezig ? "Bezig…" : `Bevestig ${fmtDuur(totaalMin)} uur`}
      </button>
    </BottomSheet>
  );
}
