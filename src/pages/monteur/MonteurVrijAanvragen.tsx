import { Link } from "react-router-dom";
import { DayPicker } from "react-day-picker";
import { format } from "date-fns";
import { nl } from "date-fns/locale";
import { CalendarDays, CheckCircle2, ChevronLeft, ChevronRight, Hourglass, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { MonteurShell } from "@/components/monteur/MonteurShell";
import { FoutBlok, Groep, Rij, Tekstvak, Veld } from "@/components/monteur/MonteurUI";
import { useVerlofAanvraag } from "@/hooks/useVerlofAanvraag";

const TYPES = [["vakantie", "Vakantie"], ["verlof", "Verlof"], ["anders", "Anders"]] as const;

/** Vrij aanvragen in de monteursstijl: type, periode in de kalender, reden en versturen. */
export default function MonteurVrijAanvragen() {
  const v = useVerlofAanvraag();

  if (v.success) {
    return (
      <MonteurShell titel="Vrij aanvragen" terug="/profiel" terugLabel="Terug naar profiel">
        <div className="pt-6 flex flex-col gap-4">
          <div role="status" className="flex flex-col gap-2">
            <span className="md-tegel" style={{ width: 56, height: 56, borderRadius: 18, background: "rgba(24,168,74,0.18)" }}><CheckCircle2 size={28} strokeWidth={2} color="#7BD99A" aria-hidden /></span>
            <h2 style={{ fontSize: 28, fontWeight: 500 }}>Aanvraag verstuurd</h2>
            <p style={{ fontSize: 15, color: "#C9DDF2", lineHeight: 1.5 }}>Je aanvraag wacht op beoordeling. De status zie je in je profiel bij Afwezig.</p>
          </div>
          <Groep>
            <Rij icon={Hourglass} titel="Aangevraagd" meta="Status" />
            <Rij icon={CalendarDays} titel={<span className="md-num">{v.aantalDagen} {v.aantalDagen === 1 ? "dag" : "dagen"}</span>} meta="Periode" />
          </Groep>
          <Link to="/profiel" className="md-btn-primair w-full">Terug naar overzicht</Link>
        </div>
      </MonteurShell>
    );
  }

  return (
    <MonteurShell titel="Vrij aanvragen" terug="/profiel" terugLabel="Terug naar profiel" nav={null}
      voet={<button type="button" className="md-btn-primair w-full" onClick={v.handleVerstuur} disabled={!v.isValid || v.sending}>{v.sending ? "Bezig…" : "Aanvraag versturen"}</button>}>
      <div className="pt-3 pb-6 flex flex-col gap-5">
        <section aria-labelledby="vrij-type">
          <h2 id="vrij-type" className="md-kop" style={{ marginTop: 0 }}>Soort verlof</h2>
          <div role="radiogroup" aria-labelledby="vrij-type" className="grid grid-cols-3 gap-1 p-1" style={{ background: "#123459", borderRadius: 16 }}>
            {TYPES.map(([t, label]) => {
              const aan = v.type === t;
              return (
                <button key={t} type="button" role="radio" aria-checked={aan} onClick={() => v.setType(t)}
                  style={{ minHeight: 48, borderRadius: 12, fontSize: 15, fontWeight: 500, background: aan ? "#18A84A" : "transparent", color: aan ? "#081C33" : "#fff" }}>{label}</button>
              );
            })}
          </div>
          <p style={{ fontSize: 13, lineHeight: 1.45, color: "#C9DDF2", marginTop: 8, padding: "0 4px" }}>Je kiest hier alleen onder welke naam de aanvraag in de planning komt. Elke aanvraag wacht daarna op beoordeling.</p>
        </section>

        <section aria-labelledby="vrij-periode" className="md-groep" style={{ padding: "16px 10px 14px" }}>
          <div className="flex items-start justify-between gap-3 px-2 pb-2">
            <div>
              <h2 id="vrij-periode" style={{ fontSize: 17, fontWeight: 500 }}>Kies je periode</h2>
              <p style={{ fontSize: 13, color: "#C9DDF2", marginTop: 2 }}>Tik op de eerste dag en daarna op de laatste dag. Beide dagen tellen mee; voor één dag tik je twee keer op dezelfde dag.</p>
            </div>
            {(v.range?.from || v.range?.to) && (
              <button type="button" className="md-link gap-1 shrink-0" onClick={() => { v.setRange(undefined); toast.success("Selectie gewist"); }}>
                <RotateCcw size={16} strokeWidth={2} aria-hidden />Wissen
              </button>
            )}
          </div>
          <DayPicker mode="range" selected={v.range} onSelect={v.kiesPeriode} disabled={[{ before: v.today }, { after: v.maxDate }]}
            locale={nl} weekStartsOn={1} showOutsideDays className="md-kalender pointer-events-auto"
            components={{ IconLeft: () => <ChevronLeft size={20} strokeWidth={2} aria-hidden />, IconRight: () => <ChevronRight size={20} strokeWidth={2} aria-hidden /> }} />
          {v.validatieFout && <div className="px-2 pt-2"><FoutBlok tekst={v.validatieFout} /></div>}
          {v.isValid && v.range?.from && v.range?.to && (
            <div className="mx-2 mt-3 flex items-center gap-3 p-3" style={{ borderRadius: 14, background: "#1A4675" }}>
              <CalendarDays size={20} strokeWidth={2} color="#7BD99A" className="shrink-0" aria-hidden />
              <div className="min-w-0">
                <p className="md-num" style={{ fontSize: 15, fontWeight: 500 }}>{format(v.range.from, "d MMM", { locale: nl })} – {format(v.range.to, "d MMM yyyy", { locale: nl })}</p>
                <p className="md-num" style={{ fontSize: 13, color: "#C9DDF2" }}>
                  {v.aantalDagen} {v.aantalDagen === 1 ? "dag" : "dagen"}{v.aantalWerkdagen !== v.aantalDagen && ` · ${v.aantalWerkdagen} ${v.aantalWerkdagen === 1 ? "werkdag" : "werkdagen"}`}
                </p>
              </div>
            </div>
          )}
        </section>

        <Veld id="vrij-reden" label="Reden (niet verplicht)">
          <Tekstvak id="vrij-reden" value={v.reden} onChange={(e) => v.setReden(e.target.value)} placeholder="Bijvoorbeeld: vakantie" />
        </Veld>
      </div>
    </MonteurShell>
  );
}
