import { useState } from "react";
import { CheckCircle2, ChevronDown, ChevronUp, Download, FileText, Hourglass, Mail } from "lucide-react";
import { useMijnContract } from "@/components/profiel/ContractSectie";
import { Laden, LegeToestand, LetOp } from "@/components/monteur/MonteurUI";
import { formatDatum } from "@/lib/formatting";

/** Eigen contract in de monteursstijl: status, PDF en contractgegevens. */
export function ContractDonker({ profileId }: { profileId: string | null }) {
  const { contract, loading, downloadPdf, contractDays, detailRows } = useMijnContract(profileId);
  const [open, setOpen] = useState(false);
  if (loading) return <Laden />;
  if (!contract) return <div className="pt-2"><LegeToestand icon={FileText} titel="Geen actief contract" /></div>;

  const detailKnop = detailRows.length > 0 && (
    <button type="button" className="md-btn-sec w-full" aria-expanded={open} onClick={() => setOpen(!open)}>
      {open ? <ChevronUp size={18} strokeWidth={2} aria-hidden /> : <ChevronDown size={18} strokeWidth={2} aria-hidden />}{open ? "Verberg details" : "Bekijk details"}
    </button>
  );

  return (
    <div className="pt-2 flex flex-col gap-3">
      {contract.status === "ondertekend_beiden" && (
        <div className="md-groep p-4 flex flex-col gap-3">
          <p className="flex items-center gap-2" style={{ fontSize: 17, fontWeight: 500 }}><CheckCircle2 size={20} strokeWidth={2} color="#7BD99A" aria-hidden />Actief contract</p>
          <div>
            <p className="md-num" style={{ fontSize: 15, color: "#C9DDF2" }}>{contract.contract_nummer}</p>
            {contract.startdatum && contract.einddatum && <p className="md-num" style={{ fontSize: 13, color: "#9DB8D6" }}>Geldig: {formatDatum(contract.startdatum)} – {formatDatum(contract.einddatum)}</p>}
          </div>
          {contractDays !== null && contractDays <= 30 && contractDays >= 0 && <LetOp>Verloopt binnenkort</LetOp>}
          {contract.pdf_path && <button type="button" className="md-btn-primair w-full" onClick={downloadPdf}><Download size={20} strokeWidth={2} aria-hidden /> Download PDF</button>}
          {detailKnop}
        </div>
      )}
      {contract.status === "ondertekend_ot" && (
        <div className="md-groep p-4 flex flex-col gap-3">
          <p className="flex items-center gap-2" style={{ fontSize: 17, fontWeight: 500 }}><Hourglass size={20} strokeWidth={2} color="#85B7EB" aria-hidden />Wacht op TerreVolt</p>
          <p style={{ fontSize: 15, color: "#C9DDF2", lineHeight: 1.45 }}>Je hebt ondertekend. TerreVolt rondt dit zo snel mogelijk af.</p>
          {detailKnop}
        </div>
      )}
      {contract.status === "verstuurd" && (
        <LetOp icon={Mail}>
          <p style={{ fontWeight: 500 }}>Wacht op jouw handtekening</p>
          <p style={{ color: "#C9DDF2" }}>Bekijk je e-mail voor de ondertekeningslink.</p>
          <p style={{ fontSize: 13, color: "#C9DDF2", marginTop: 4 }}>Geen e-mail ontvangen? Neem contact op via info@terrevolt.nl</p>
        </LetOp>
      )}
      {open && detailRows.length > 0 && (
        <section>
          <h2 className="md-kop" style={{ marginTop: 4 }}>Contractgegevens</h2>
          <dl className="md-groep">
            {detailRows.map((r) => (
              <div key={r.label} className="md-rij" style={{ minHeight: 48 }}>
                <dt style={{ fontSize: 13, color: "#9DB8D6", width: 120, flexShrink: 0 }}>{r.label}</dt>
                <dd className="flex-1 text-right" style={{ fontSize: 15, wordBreak: "break-word" }}>{r.value}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
    </div>
  );
}
