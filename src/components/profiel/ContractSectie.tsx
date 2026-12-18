import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Download } from "lucide-react";
import { differenceInDays, parseISO } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { formatDatum } from "@/lib/formatting";

/** Het contract dat voor de medewerker telt: ondertekend gaat voor een verstuurd duplicaat. */
export async function laadMijnContract(profileId: string) {
  const { data, error } = await supabase.from("contracten").select("*").eq("profiel_id", profileId)
    .in("status", ["ondertekend_beiden", "ondertekend_ot", "verstuurd"])
    .order("aangemaakt_op", { ascending: false });
  if (error) throw error;
  const prio: Record<string, number> = { ondertekend_beiden: 0, ondertekend_ot: 1, verstuurd: 2 };
  return (data ?? []).slice().sort((a, b) => (prio[a.status] ?? 9) - (prio[b.status] ?? 9))[0] ?? null;
}

/** Eigen contract: laden, PDF openen en de gegevens voor het detailoverzicht. Gedeeld door het bestaande en het donkere blok. */
export function useMijnContract(profileId: string | null) {
  const [contract, setContract] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  
  useEffect(() => {
    if (!profileId) return;
    laadMijnContract(profileId).then(setContract).catch(() => setContract(null)).finally(() => setLoading(false));
  }, [profileId]);


  async function downloadPdf() {
    if (!contract?.pdf_path) return;
    // Open synchroon zodat iOS Safari de popup-blocker niet triggert
    const newWin = window.open("", "_blank");
    const { data, error } = await supabase.storage.from("contracten").createSignedUrl(contract.pdf_path, 3600);
    if (error || !data?.signedUrl) {
      if (newWin) newWin.close();
      toast.error("Het contract kon niet worden geopend. Probeer het opnieuw.");
      return;
    }
    if (newWin) {
      newWin.location.href = data.signedUrl;
    } else {
      window.location.href = data.signedUrl;
    }
  }

  const contractDays = contract?.einddatum ? differenceInDays(parseISO(contract.einddatum), new Date()) : null;
  const cd = contract?.contract_data as Record<string, any> | null;

  const detailRows: { label: string; value: string }[] = [];
  if (cd) {
    if (cd.ot_handelsnaam) detailRows.push({ label: "Handelsnaam", value: cd.ot_handelsnaam });
    if (cd.uurtarief) detailRows.push({ label: "Uurtarief", value: `€${cd.uurtarief}` });
    if (cd.og_naam) detailRows.push({ label: "Opdrachtgever", value: cd.og_naam });
    if (cd.og_vertegenwoordiger) detailRows.push({ label: "Vertegenwoordiger", value: cd.og_vertegenwoordiger });
    if (cd.onderteken_plaats) detailRows.push({ label: "Plaats", value: cd.onderteken_plaats });
    if (cd.onderteken_datum) detailRows.push({ label: "Ondertekend op", value: cd.onderteken_datum });
    if (cd.ot_kvk) detailRows.push({ label: "KVK", value: cd.ot_kvk });
    if (cd.ot_btw) detailRows.push({ label: "BTW", value: cd.ot_btw });
    if (cd.ot_adres) detailRows.push({ label: "Adres", value: `${cd.ot_adres}${cd.ot_postcode ? `, ${cd.ot_postcode}` : ""}${cd.ot_stad ? ` ${cd.ot_stad}` : ""}` });
  }

  return { contract, loading, downloadPdf, contractDays, detailRows };
}

export function MonteurContractSection({ profileId }: { profileId: string | null }) {
  const { contract, loading, downloadPdf, contractDays, detailRows } = useMijnContract(profileId);
  const [showDetails, setShowDetails] = useState(false);
  if (loading) return null;

  return (
    <div style={{ background: 'var(--bg-surface)', backdropFilter: 'blur(12px)', border: '1px solid var(--planning-border-soft)', borderRadius: 16, padding: '16px 20px', marginBottom: 12 }} className="space-y-3">
      <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>Mijn contract</p>

      {contract?.status === "ondertekend_beiden" && (
        <div className="rounded-xl p-3.5 space-y-2" style={{ background: "var(--accent-light)", border: "1px solid var(--accent-border)" }}>
          <p className="text-sm font-semibold" style={{ color: "var(--accent)" }}>Actief contract</p>
          <p className="text-xs font-mono" style={{ color: "var(--text-muted)" }}>{contract.contract_nummer}</p>
          {contract.startdatum && contract.einddatum && (
            <p className="text-xs" style={{ color: "var(--text-muted)" }}>Geldig: {formatDatum(contract.startdatum)} — {formatDatum(contract.einddatum)}</p>
          )}
          {contractDays !== null && contractDays <= 30 && contractDays >= 0 && (
            <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold" style={{ background: "var(--warn-light)", color: "var(--warn-text)" }}>Verloopt binnenkort</span>
          )}
          <div className="flex items-center gap-3 mt-1">
            {contract.pdf_path && (
              <button onClick={downloadPdf} className="flex items-center gap-1.5 text-xs font-medium" style={{ color: "var(--accent)" }}>
                <Download size={14} strokeWidth={2} aria-hidden /> Download PDF
              </button>
            )}
            <button onClick={() => setShowDetails(!showDetails)} className="text-xs font-medium" style={{ color: "var(--text-muted)" }}>
              {showDetails ? "Verberg details ▲" : "Bekijk details ▼"}
            </button>
          </div>
        </div>
      )}

      {contract?.status === "ondertekend_ot" && (
        <div className="rounded-xl p-3.5 space-y-2" style={{ background: "rgba(110,155,255,0.1)", border: "1px solid rgba(110,155,255,0.3)" }}>
          <p className="text-sm font-semibold" style={{ color: "var(--info)" }}>Wacht op TerreVolt</p>
          <p className="text-xs" style={{ color: "var(--text-muted)" }}>Je hebt ondertekend. TerreVolt moet nog ondertekenen.</p>
          <button onClick={() => setShowDetails(!showDetails)} className="text-xs font-medium mt-1" style={{ color: "var(--text-muted)" }}>
            {showDetails ? "Verberg details ▲" : "Bekijk details ▼"}
          </button>
        </div>
      )}

      {contract?.status === "verstuurd" && (
        <div className="rounded-xl p-3.5 space-y-1" style={{ background: "var(--warn-light)", border: "1px solid var(--warn-border)" }}>
          <p className="text-sm font-semibold" style={{ color: "var(--warn-text)" }}>Wacht op jouw handtekening</p>
          <p className="text-xs" style={{ color: "var(--text-muted)" }}>Je krijgt van TerreVolt een link om te ondertekenen.</p>
          <p className="text-[10px] mt-1" style={{ color: "var(--text-muted)" }}>Geen link ontvangen? Mail naar info@terrevolt.nl</p>
        </div>
      )}

      {/* Contract details panel */}
      {showDetails && contract && detailRows.length > 0 && (
        <div className="rounded-xl p-3 space-y-1.5" style={{ background: "var(--app-navy)", border: "1px solid var(--planning-border-soft)" }}>
          <p className="text-[10px] font-semibold uppercase tracking-wider mb-2" style={{ color: "var(--text-muted)" }}>Contractgegevens</p>
          {detailRows.map((row, i) => (
            <div key={i} className="flex justify-between items-center py-1" style={{ borderBottom: i < detailRows.length - 1 ? "1px solid var(--planning-border-soft)" : "none" }}>
              <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>{row.label}</span>
              <span className="text-xs font-medium text-right max-w-[60%]" style={{ color: "var(--text-primary)" }}>{row.value}</span>
            </div>
          ))}
        </div>
      )}

      {!contract && (
        <p className="text-xs" style={{ color: "var(--text-muted)" }}>Geen actief contract</p>
      )}
    </div>
  );
}
