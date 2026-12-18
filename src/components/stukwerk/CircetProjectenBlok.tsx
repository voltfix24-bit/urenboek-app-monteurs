import { foutTekst } from "@/lib/foutmelding";
import { useState } from "react";
import { Loader2, FolderInput, Info } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

interface Kandidaat { planner_id: string; nummer: string; naam: string; straat: string | null; postcode: string | null; stad: string | null; jaar: number | null; status: string | null; blokkade: string | null }
interface Resultaat { planner_id: string; uitkomst: "overgenomen" | "overgeslagen" | "teruggedraaid" | "fout"; reden?: string; nummer?: string }

const BLOKKADE: Record<string, string> = {
  geen_casenummer: "Geen casenummer in de Planner",
  nummer_bestaat_al: "Dit nummer bestaat al in Werkboek. Koppel het hieronder bij Bestaande gegevens koppelen",
};
const MAX = 25;

async function roep(body: unknown) {
  const { data, error } = await supabase.functions.invoke("overnemen-planner-projecten", { body });
  if (error) {
    let msg = error.message ?? "";
    try { const b = await (error as any)?.context?.json?.(); if (typeof b?.error === "string") msg = b.error; } catch { /* negeren */ }
    throw new Error(msg);
  }
  return data as { veld_ontbreekt?: boolean; kandidaten?: Kandidaat[]; resultaten?: Resultaat[] };
}

/** Planner-projecten van Circet die nog niet in Urenboek staan: tonen, overnemen en koppelen (alleen managers). */
export function CircetProjectenBlok({ cardStyle }: { cardStyle: React.CSSProperties }) {
  const [bezig, setBezig] = useState<null | "lijst" | "overnemen">(null);
  const [geladen, setGeladen] = useState(false);
  const [veldOntbreekt, setVeldOntbreekt] = useState(false);
  const [kandidaten, setKandidaten] = useState<Kandidaat[]>([]);
  const [bevestig, setBevestig] = useState(false);
  const over = kandidaten.filter((k) => !k.blokkade);

  async function laad() {
    setBezig("lijst");
    try {
      const d = await roep({ actie: "lijst" });
      setVeldOntbreekt(!!d.veld_ontbreekt);
      setKandidaten(d.kandidaten ?? []);
      setGeladen(true);
    } catch (e) { toast.error(foutTekst(e, "De lijst uit de Planner kon niet worden opgehaald. Probeer het opnieuw.")); }
    finally { setBezig(null); }
  }

  async function neemOver() {
    if (bezig || !over.length) return;
    setBezig("overnemen");
    try {
      const d = await roep({ actie: "overnemen", planner_ids: over.slice(0, MAX).map((k) => k.planner_id) });
      const r = d.resultaten ?? [];
      const ok = r.filter((x) => x.uitkomst === "overgenomen").length;
      const half = r.filter((x) => x.reden === "terugdraaien_mislukt");
      const mis = r.length - ok - half.length;
      if (half.length) toast.error(`Let op: ${half.map((x) => x.nummer ?? "een project").join(", ")} staat in Werkboek maar is niet gekoppeld aan de Planner. Verwijder het project of koppel het hieronder.`, { duration: 15000 });
      if (ok) toast.success(`${ok} Circet-${ok === 1 ? "project" : "projecten"} overgenomen en gekoppeld`);
      if (mis) toast.error(`${mis} niet overgenomen. Daarvan is niets blijven staan.`);
      await laad();
    } catch (e) { toast.error(foutTekst(e, "Overnemen lukte niet. Er is niets gewijzigd. Probeer het opnieuw.")); }
    finally { setBezig(null); setBevestig(false); }
  }

  return (
    <section style={cardStyle} className="space-y-3" aria-label="Circet-projecten uit de Planner">
      <div className="flex items-center gap-2 flex-wrap">
        <FolderInput className="h-4 w-4" style={{ color: "var(--accent)" }} />
        <h2 className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>Circet-projecten uit de Planner</h2>
        <button type="button" onClick={laad} disabled={!!bezig} className="ml-auto px-3 py-2 rounded-lg text-xs font-semibold flex items-center gap-2"
          style={{ border: "1px solid var(--planning-border-soft)", color: "var(--text-primary)", opacity: bezig ? 0.5 : 1 }}>
          {bezig === "lijst" && <Loader2 className="h-3.5 w-3.5 animate-spin" />}{geladen ? "Vernieuwen" : "Ophalen"}
        </button>
      </div>
      <p className="text-xs flex items-start gap-1.5" style={{ color: "var(--text-muted)" }}>
        <Info className="h-3 w-3 mt-0.5 shrink-0" />
        Toont Planner-projecten met opdrachtgever Circet die nog niet als project in Werkboek staan, ook als ze op concept staan. Overnemen maakt het project aan onder opdrachtgever Circet en koppelt beide kanten. Andere projecten worden niet aangeraakt.
      </p>

      {geladen && veldOntbreekt && (
        <p role="status" className="text-sm rounded-lg px-3 py-2" style={{ background: "var(--warn-bg)", color: "var(--warn-text)" }}>
          De Planner stuurt de opdrachtgever nog niet mee. Pas eerst de Planner aan; daarna verschijnen de Circet-projecten hier.
        </p>
      )}
      {geladen && !veldOntbreekt && kandidaten.length === 0 && <p className="text-sm" style={{ color: "var(--text-secondary)" }}>Alle Circet-projecten uit de Planner staan al in Werkboek.</p>}

      {geladen && !veldOntbreekt && kandidaten.length > 0 && (
        <ul className="divide-y" style={{ borderColor: "var(--planning-border-soft)" }}>
          {kandidaten.map((k) => (
            <li key={k.planner_id} className="py-2 text-sm flex items-start gap-3">
              <span className="shrink-0" style={{ fontFamily: "DM Mono, monospace", color: "var(--text-secondary)" }}>{k.nummer || "–"}</span>
              <span className="flex-1 min-w-0">
                <span className="block font-semibold" style={{ color: "var(--text-primary)" }}>{k.naam || "Zonder naam"}</span>
                <span className="block text-xs" style={{ color: "var(--text-muted)" }}>{[k.straat, k.stad].filter(Boolean).join(", ") || "Geen adres"}{k.status ? ` · ${k.status}` : ""}</span>
                {k.blokkade && <span className="block text-xs" style={{ color: "var(--warn-text)" }}>{BLOKKADE[k.blokkade] ?? k.blokkade}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}

      <div className="flex items-center gap-3 flex-wrap">
        <button type="button" disabled={!!bezig || !geladen || veldOntbreekt || over.length === 0} onClick={() => setBevestig(true)}
          className="px-3 py-2 rounded-lg text-xs font-semibold text-white flex items-center gap-2"
          style={{ background: "var(--accent)", opacity: !!bezig || !geladen || veldOntbreekt || over.length === 0 ? 0.5 : 1 }}>
          {bezig === "overnemen" && <Loader2 className="h-3.5 w-3.5 animate-spin" />}Overnemen en koppelen{over.length ? ` (${Math.min(over.length, MAX)})` : ""}
        </button>
        {!geladen && <span className="text-xs" style={{ color: "var(--text-muted)" }}>Haal eerst de lijst op.</span>}
        {over.length > MAX && <span className="text-xs" style={{ color: "var(--text-muted)" }}>Per keer maximaal {MAX}; herhaal daarna.</span>}
      </div>

      {bevestig && (
        <div role="dialog" aria-modal="true" aria-label="Bevestig overnemen" className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: "rgba(0,0,0,0.4)" }}>
          <div className="w-full max-w-md rounded-2xl p-5 space-y-3" style={{ background: "var(--bg-surface)" }}>
            <h3 className="font-bold text-base" style={{ color: "var(--text-primary)" }}>Circet-projecten overnemen</h3>
            <p className="text-sm" style={{ color: "var(--text-secondary)" }}>Er {Math.min(over.length, MAX) === 1 ? "wordt 1 project" : `worden ${Math.min(over.length, MAX)} projecten`} aangemaakt onder opdrachtgever Circet en gekoppeld aan de Planner. Lukt de koppeling niet, dan wordt het project weer verwijderd.</p>
            <div className="flex justify-end gap-2">
              <button type="button" disabled={!!bezig} onClick={() => setBevestig(false)} className="px-3 py-2 rounded-lg text-sm" style={{ border: "1px solid var(--planning-border-soft)", color: "var(--text-primary)" }}>Annuleren</button>
              <button type="button" disabled={!!bezig} onClick={neemOver} className="px-3 py-2 rounded-lg text-sm font-semibold text-white flex items-center gap-2" style={{ background: "var(--accent)" }}>{bezig === "overnemen" && <Loader2 className="h-3.5 w-3.5 animate-spin" />}Overnemen</button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
