import { Link } from "react-router-dom";
import { CalendarDays, CheckCircle2, Clock, Phone } from "lucide-react";
import { MonteurShell } from "@/components/monteur/MonteurShell";
import { Groep, Invoer, Rij, Tekstvak, Veld } from "@/components/monteur/MonteurUI";
import { useZiekmelding, TERREVOLT_TEL } from "@/hooks/useZiekmelding";

/** Ziek melden in de monteursstijl: eerst bellen, daarna de melding versturen. */
export default function MonteurZiekMelden() {
  const z = useZiekmelding();

  if (z.success) {
    return (
      <MonteurShell titel="Ziek melden" terug="/profiel" terugLabel="Terug naar profiel">
        <div className="pt-6 flex flex-col gap-4">
          <div role="status" className="flex flex-col gap-2">
            <span className="md-tegel" style={{ width: 56, height: 56, borderRadius: 18, background: "rgba(24,168,74,0.18)" }}><CheckCircle2 size={28} strokeWidth={2} color="#7BD99A" aria-hidden /></span>
            <h2 style={{ fontSize: 28, fontWeight: 500 }}>Beterschap!</h2>
            <p style={{ fontSize: 15, color: "#C9DDF2", lineHeight: 1.5 }}>Je ziekmelding is verstuurd. De planning en je leidinggevende zijn nu op de hoogte.</p>
          </div>
          <Groep>
            <Rij icon={CheckCircle2} titel="Afgemeld" meta="Status" iconKleur="#7BD99A" />
            <Rij icon={Clock} titel={<span className="md-num">Vandaag, {z.tijdstip}</span>} meta="Tijdstip" />
          </Groep>
          <Link to="/profiel" className="md-btn-primair w-full">Terug naar overzicht</Link>
          <Link to="/planning" className="md-btn-sec w-full">Bekijk planning</Link>
        </div>
      </MonteurShell>
    );
  }

  return (
    <MonteurShell titel="Ziek melden" terug="/profiel" terugLabel="Terug naar profiel">
      <div className="pt-3 flex flex-col gap-5">
        <section aria-labelledby="ziek-stap1" className="md-groep p-4 flex flex-col gap-3">
          <div>
            <h2 id="ziek-stap1" style={{ fontSize: 17, fontWeight: 500 }}>Stap 1: Bel je leidinggevende</h2>
            <p style={{ fontSize: 15, color: "#C9DDF2", lineHeight: 1.45, marginTop: 4 }}>Volgens de afspraak bel je eerst. Heb je al gebeld? Dan kun je hieronder je ziekmelding invullen.</p>
          </div>
          <a href={`tel:${TERREVOLT_TEL}`} className="md-btn-sec w-full md-num"><Phone size={18} strokeWidth={2} aria-hidden /> Bel TerreVolt · 06 244 69 136</a>
        </section>

        <form aria-labelledby="ziek-stap2" className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); z.handleVerstuur(); }}>
          <div>
            <h2 id="ziek-stap2" style={{ fontSize: 17, fontWeight: 500 }}>Stap 2: Vul je ziekmelding in</h2>
            <p style={{ fontSize: 15, color: "#C9DDF2", lineHeight: 1.45, marginTop: 4 }}>Deze melding gaat direct naar de planning en je leidinggevende.</p>
          </div>
          <Groep><Rij icon={CalendarDays} titel={`Vandaag, ${z.vandaagLabel}`} meta="Eerste ziektedag" /></Groep>
          <Veld id="ziek-terug" label="Wanneer denk je weer te kunnen werken?">
            <Invoer id="ziek-terug" type="date" value={z.datumTerug} min={z.vandaag} onChange={(e) => z.setDatumTerug(e.target.value)} />
          </Veld>
          <Veld id="ziek-opmerking" label="Opmerking (optioneel)">
            <Tekstvak id="ziek-opmerking" rows={4} value={z.opmerking} onChange={(e) => z.setOpmerking(e.target.value)} placeholder="Bijv. huisartsafspraak, telefonisch bereikbaar of andere belangrijke info" />
          </Veld>
          <button type="submit" disabled={z.sending} className="md-btn-primair w-full">{z.sending ? "Versturen..." : "Ziekmelding versturen"}</button>
        </form>
      </div>
    </MonteurShell>
  );
}
