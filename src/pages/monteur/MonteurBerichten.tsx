import { formatDistanceToNow, format } from "date-fns";
import { nl } from "date-fns/locale";
import { Check, CheckCheck, MessageCircle, Plus, Send } from "lucide-react";
import { MonteurShell } from "@/components/monteur/MonteurShell";
import { Blad, Invoer, Laden, LegeToestand, Tekstvak, Veld } from "@/components/monteur/MonteurUI";
import { useGesprekken, datumLabel, type ChatBericht } from "@/hooks/useGesprekken";

/** Berichten en chat met de planner, in de monteursstijl. Gebruikt dezelfde werking als het kantoorscherm. */
export default function MonteurBerichten() {
  const g = useGesprekken();

  if (g.activeGesprek) {
    const groepen: { label: string; items: ChatBericht[] }[] = [];
    g.berichten.forEach((b) => {
      const label = datumLabel(b.created_at);
      const laatste = groepen[groepen.length - 1];
      if (laatste && laatste.label === label) laatste.items.push(b);
      else groepen.push({ label, items: [b] });
    });
    return (
      <MonteurShell titel={g.activeGesprek.onderwerp || "Chat"} sub="Gesprek met je planner" terug={() => { g.setActiveGesprek(null); g.setBerichten([]); g.fetchGesprekken(); }} terugLabel="Terug naar berichten" nav={null} vol>
        <div ref={g.scrollRef} className="flex-1 overflow-y-auto px-4 py-3 flex flex-col gap-2" style={{ minHeight: 0, maxHeight: "calc(100dvh - 60px - 84px - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px))" }} aria-live="polite">
          {g.chatLoading && g.berichten.length === 0 ? <Laden /> : groepen.map((groep) => (
            <div key={groep.label} className="flex flex-col gap-2">
              <p className="self-center md-num" style={{ fontSize: 12, color: "#C9DDF2", background: "#123459", borderRadius: 9999, padding: "3px 10px" }}>{groep.label}</p>
              {groep.items.map((b) => (
                <div key={b.id} className={`flex flex-col ${b.is_eigen ? "items-end" : "items-start"}`}>
                  {!b.is_eigen && <span style={{ fontSize: 12, color: "#9DB8D6", margin: "0 4px 2px" }}>{b.afzender_naam}</span>}
                  <div style={{ maxWidth: "82%", borderRadius: 18, padding: "10px 14px", background: b.is_eigen ? "#18A84A" : "#123459", color: b.is_eigen ? "#081C33" : "#fff", borderBottomRightRadius: b.is_eigen ? 6 : 18, borderBottomLeftRadius: b.is_eigen ? 18 : 6 }}>
                    <p style={{ fontSize: 15, lineHeight: 1.45, whiteSpace: "pre-wrap", wordBreak: "break-word" }}>{b.inhoud}</p>
                    <p className="md-num flex items-center justify-end gap-1" style={{ fontSize: 12, marginTop: 2, color: b.is_eigen ? "#081C33" : "#C9DDF2" }}>
                      {format(new Date(b.created_at), "HH:mm")}
                      {b.is_eigen && (b.gelezen_op
                        ? <CheckCheck size={14} strokeWidth={2} aria-label="Gelezen" />
                        : <Check size={14} strokeWidth={2} aria-label="Verstuurd" />)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          ))}
          {g.berichten.length === 0 && !g.chatLoading && <p className="text-center py-8" style={{ fontSize: 15, color: "#C9DDF2" }}>Nog geen berichten in dit gesprek.</p>}
        </div>
        <form className="sticky bottom-0 flex items-end gap-2 px-4 pt-3" onSubmit={(e) => { e.preventDefault(); g.sendBericht(); }}
          style={{ background: "#0C2A4A", borderTop: "1px solid #1C4570", paddingBottom: "calc(12px + env(safe-area-inset-bottom, 0px))" }}>
          <label htmlFor="chat-bericht" className="sr-only">Bericht</label>
          <Tekstvak id="chat-bericht" ref={g.inputRef} rows={1} value={g.nieuwBericht} onChange={(e) => g.setNieuwBericht(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); g.sendBericht(); } }}
            placeholder="Typ een bericht" style={{ minHeight: 52, maxHeight: 140, resize: "none" }} />
          <button type="submit" aria-label="Bericht versturen" disabled={!g.nieuwBericht.trim() || g.sending} className="md-btn-primair shrink-0" style={{ width: 52, padding: 0 }}>
            <Send size={20} strokeWidth={2} aria-hidden />
          </button>
        </form>
      </MonteurShell>
    );
  }

  const kanStarten = !!g.nieuwEersteBericht.trim();
  return (
    <MonteurShell titel="Berichten">
      <div className="pt-3 flex flex-col gap-3">
        <button type="button" className="md-btn-primair w-full" onClick={() => g.setShowNieuwGesprek(true)}><Plus size={20} strokeWidth={2} aria-hidden /> Nieuw gesprek</button>
        {g.loading && g.gesprekken.length === 0 ? <Laden /> : g.gesprekken.length === 0 ? (
          <LegeToestand icon={MessageCircle} titel="Nog geen gesprekken" tekst="Tik op Nieuw gesprek om je planner een vraag te stellen." />
        ) : (
          <div className="md-groep">
            {g.gesprekken.map((x) => (
              <button key={x.id} type="button" className="md-rij" onClick={() => g.openGesprek(x)} aria-label={`${x.onderwerp || "Gesprek"}${x.ongelezen ? `, ${x.ongelezen} ongelezen` : ""}`}>
                <span className="md-tegel"><MessageCircle size={18} strokeWidth={2} color={x.ongelezen ? "#F5B400" : "#C9DDF2"} aria-hidden /></span>
                <span className="flex-1 min-w-0">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="truncate" style={{ fontSize: 15, fontWeight: 500 }}>{x.onderwerp || "Gesprek"}</span>
                    <span className="shrink-0" style={{ fontSize: 12, color: "#9DB8D6" }}>{formatDistanceToNow(new Date(x.laatste_bericht_op), { locale: nl, addSuffix: true })}</span>
                  </span>
                  <span className="block truncate" style={{ fontSize: 13, color: x.ongelezen ? "#fff" : "#9DB8D6" }}>{x.laatste_bericht_preview || "Nog geen berichten"}</span>
                </span>
                {x.ongelezen > 0 && <span className="md-num inline-flex items-center justify-center shrink-0" style={{ minWidth: 22, height: 22, padding: "0 6px", borderRadius: 9999, background: "#F5B400", color: "#081C33", fontSize: 12, fontWeight: 500 }}>{x.ongelezen}</span>}
              </button>
            ))}
          </div>
        )}
      </div>

      <Blad open={g.showNieuwGesprek} titel="Nieuw gesprek" onClose={() => g.setShowNieuwGesprek(false)}>
        <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); if (kanStarten) g.startNieuwGesprek(); }}>
          <Veld id="gesprek-onderwerp" label="Onderwerp">
            <Invoer id="gesprek-onderwerp" value={g.nieuwOnderwerp} onChange={(e) => g.setNieuwOnderwerp(e.target.value)} placeholder="Bijvoorbeeld: vraag over planning" />
          </Veld>
          <Veld id="gesprek-bericht" label="Bericht">
            <Tekstvak id="gesprek-bericht" value={g.nieuwEersteBericht} onChange={(e) => g.setNieuwEersteBericht(e.target.value)} placeholder="Typ je bericht" />
          </Veld>
          <button type="submit" className="md-btn-primair w-full" disabled={!kanStarten}><Send size={20} strokeWidth={2} aria-hidden /> Versturen</button>
        </form>
      </Blad>
    </MonteurShell>
  );
}
