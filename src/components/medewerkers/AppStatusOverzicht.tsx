import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, RefreshCw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { planningSyncTekst, versieTekst, wijzigingStand, type AppStatusRij, type GezienStand } from "@/lib/appStatusOverzicht";

/** Alleen managers: de server geeft anderen niets terug, en het blok wordt dan ook niet getoond. */
export function useAppStatusOverzicht(aan: boolean) {
  const { user, isManager } = useAuth();
  return useQuery<Map<string, AppStatusRij>>({
    queryKey: ["app-status-overzicht", user?.id ?? null],
    enabled: aan && !!user && isManager,
    staleTime: 0,
    queryFn: async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data, error } = await (supabase.rpc as any)("get_app_status_overzicht_v1");
      if (error) throw error;
      return new Map(((data ?? []) as AppStatusRij[]).map((r) => [r.medewerker_id, { ...r, wijzigingen_open: Number(r.wijzigingen_open ?? 0), wijzigingen_totaal: Number(r.wijzigingen_totaal ?? 0) }]));
    },
  });
}

const STAND_KLEUR: Record<GezienStand, { bg: string; tekst: string }> = {
  onbekend: { bg: "#f3f4f6", tekst: "#4b5563" },
  niet_gezien: { bg: "#fff7ed", tekst: "#9a3412" },
  gezien: { bg: "#ecfdf5", tekst: "#047857" },
};

/**
 * App en planning per medewerker: laatst gemelde appversie, laatste geslaagde planningssync
 * en of de meest recente wijzigingen in de gepubliceerde planning zijn bekeken. Geen toestelgegevens.
 */
export function AppStatusOverzicht({ medewerkers, breed }: { medewerkers: { id: string; naam: string }[]; breed?: boolean }) {
  const { isManager } = useAuth();
  const [open, setOpen] = useState(false);
  const q = useAppStatusOverzicht(open);
  if (!isManager) return null;
  const rijen = [...medewerkers].sort((a, b) => a.naam.localeCompare(b.naam, "nl"));
  const cel = { fontSize: 13, color: "var(--text-primary, #1f2937)", fontVariantNumeric: "tabular-nums" as const };
  const kop = { fontSize: 12, color: "var(--text-muted, #6b7280)", fontWeight: 700 };
  return (
    <section aria-label="App en planning" style={{ background: "var(--bg-surface, #fff)", border: "1px solid var(--border, #e5e7eb)", borderRadius: 16, marginBottom: 20 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 8px 6px 16px" }}>
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} style={{ flex: 1, minHeight: 44, display: "flex", alignItems: "center", gap: 8, textAlign: "left", fontFamily: "Hanken Grotesk", fontWeight: 700, fontSize: 14, color: "var(--text-primary, #1f2937)" }}>
          <ChevronDown size={18} aria-hidden style={{ transform: open ? "rotate(180deg)" : undefined, transition: "transform .15s" }} />
          App en planning
        </button>
        {open && (
          <button type="button" aria-label="Overzicht verversen" onClick={() => void q.refetch()} disabled={q.isFetching} style={{ width: 44, height: 44, display: "inline-flex", alignItems: "center", justifyContent: "center", borderRadius: 12, color: "var(--text-muted, #6b7280)" }}>
            <RefreshCw size={18} aria-hidden className={q.isFetching ? "animate-spin" : undefined} />
          </button>
        )}
      </div>
      {open && (
        <div style={{ padding: "0 16px 16px" }}>
          <p style={{ fontSize: 12, color: "var(--text-muted, #6b7280)", lineHeight: 1.5, marginBottom: 12 }}>
            Wat de app zelf heeft gemeld. Onbekend betekent dat er nog niets is gemeld, niet dat iets ontbreekt. Wijzigingen tellen vanaf vandaag.
          </p>
          {q.isPending ? <p style={cel}>Laden…</p> : q.isError ? (
            <p role="alert" style={{ ...cel, color: "#b91c1c" }}>Het overzicht kon niet worden geladen. Probeer het opnieuw.</p>
          ) : breed ? (
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead><tr>{["Medewerker", "Appversie", "Laatste planningssync", "Planningswijzigingen"].map((k) => <th key={k} scope="col" style={{ ...kop, textAlign: "left", padding: "6px 8px", borderBottom: "1px solid var(--border, #e5e7eb)" }}>{k}</th>)}</tr></thead>
              <tbody>
                {rijen.map((m) => {
                  const r = q.data?.get(m.id);
                  const w = wijzigingStand(r);
                  return (
                    <tr key={m.id}>
                      <th scope="row" style={{ ...cel, fontWeight: 600, textAlign: "left", padding: 8, borderBottom: "1px solid var(--border, #e5e7eb)" }}>{m.naam}</th>
                      <td style={{ ...cel, padding: 8, borderBottom: "1px solid var(--border, #e5e7eb)" }}>{versieTekst(r)}</td>
                      <td style={{ ...cel, padding: 8, borderBottom: "1px solid var(--border, #e5e7eb)" }}>{planningSyncTekst(r)}</td>
                      <td style={{ padding: 8, borderBottom: "1px solid var(--border, #e5e7eb)" }}><span data-stand={w.stand} style={{ ...cel, display: "inline-block", padding: "3px 10px", borderRadius: 9999, background: STAND_KLEUR[w.stand].bg, color: STAND_KLEUR[w.stand].tekst }}>{w.tekst}</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <ul style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {rijen.map((m) => {
                const r = q.data?.get(m.id);
                const w = wijzigingStand(r);
                return (
                  <li key={m.id} style={{ borderTop: "1px solid var(--border, #e5e7eb)", paddingTop: 10 }}>
                    <p style={{ ...cel, fontWeight: 700, fontSize: 14 }}>{m.naam}</p>
                    <dl style={{ display: "grid", gridTemplateColumns: "auto 1fr", columnGap: 10, rowGap: 2, marginTop: 4 }}>
                      <dt style={kop}>Appversie</dt><dd style={{ ...cel, minWidth: 0, overflowWrap: "anywhere" }}>{versieTekst(r)}</dd>
                      <dt style={kop}>Planningssync</dt><dd style={cel}>{planningSyncTekst(r)}</dd>
                      <dt style={kop}>Wijzigingen</dt><dd style={{ minWidth: 0 }}><span data-stand={w.stand} style={{ ...cel, display: "inline-block", padding: "3px 10px", borderRadius: 12, background: STAND_KLEUR[w.stand].bg, color: STAND_KLEUR[w.stand].tekst }}>{w.tekst}</span></dd>
                    </dl>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
