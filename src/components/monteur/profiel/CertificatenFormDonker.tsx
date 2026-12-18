import { Camera, Check, ExternalLink, FolderOpen, Info, Paperclip, X } from "lucide-react";
import { CERT_CONFIG, type CertConfig } from "@/lib/certificaten";
import { useCertificatenForm, IS_TOUCH, type CertState } from "@/hooks/useCertificatenForm";
import { Blad, Invoer, Laden, Veld } from "@/components/monteur/MonteurUI";

const LEEG: CertState = { checked: false, niveaus: [], vervaldatum: "", gebieden: [], existingFileUrl: null };

function Chip({ aan, onClick, children, title }: { aan: boolean; onClick: () => void; children: React.ReactNode; title?: string }) {
  return (
    <button type="button" aria-pressed={aan} title={title} onClick={onClick} className="inline-flex items-center gap-1.5"
      style={{ minHeight: 44, padding: "0 14px", borderRadius: 12, fontSize: 15, fontWeight: 500, background: aan ? "#18A84A" : "#1A4675", color: aan ? "#081C33" : "#fff" }}>
      {aan && <Check size={16} strokeWidth={2.5} aria-hidden />}{children}
    </button>
  );
}

/**
 * Certificaten invullen en bewijs uploaden in de monteursstijl.
 * Alle regels (validatie, upload, opslaan) komen uit `useCertificatenForm`, dezelfde als het bestaande formulier.
 */
export function CertificatenFormDonker({ medewerkerId, onSaved, onCancel, initialType, annuleerLabel = "Overslaan" }: {
  medewerkerId: string; onSaved: () => void; onCancel?: () => void; initialType?: string; annuleerLabel?: string;
}) {
  const f = useCertificatenForm(medewerkerId, onSaved, initialType);
  if (f.loading) return <Laden />;

  const upload = (cfg: CertConfig, s: CertState) => {
    const file = f.uploads[cfg.type];
    const bezig = f.uploading[cfg.type];
    const hint = cfg.type === "POORT" ? "Schermafbeelding van de behaalde instructie" : cfg.type === "GGI" ? "Schermafbeelding uit Certwell" : "PDF, foto of schermafbeelding";
    const kiezer = <input ref={(el) => { f.fileInputRefs.current[cfg.type] = el; }} type="file" className="sr-only" tabIndex={-1} aria-hidden accept="image/*,application/pdf" onChange={(e) => f.handleFileSelect(cfg.type, e.target.files?.[0] || null)} />;
    if (bezig) return <div role="status" className="flex items-center gap-2 p-3" style={{ borderRadius: 12, background: "#1A4675", fontSize: 15 }}><span className="md-draaier" style={{ width: 18, height: 18, borderWidth: 2 }} aria-hidden />Uploaden…</div>;
    if (file) return (
      <div className="flex items-center gap-2 p-3" style={{ borderRadius: 12, background: "rgba(24,168,74,0.18)" }}>
        <Check size={18} strokeWidth={2} color="#7BD99A" className="shrink-0" aria-hidden />
        <div className="flex-1 min-w-0">
          <p className="truncate" style={{ fontSize: 15 }}>{file.name}</p>
          <p className="md-num" style={{ fontSize: 13, color: "#C9DDF2" }}>{f.formatFileSize(file.size)} · wordt geüpload bij opslaan</p>
        </div>
        <button type="button" aria-label="Gekozen bestand verwijderen" className="md-icon-btn" style={{ minWidth: 44, minHeight: 44 }} onClick={() => f.removeUpload(cfg.type)}><X size={18} strokeWidth={2} aria-hidden /></button>
      </div>
    );
    if (s.existingFileUrl) return (
      <div className="flex flex-col gap-2">
        <p className="inline-flex items-center gap-1.5" style={{ fontSize: 14, color: "#7BD99A" }}><Paperclip size={16} strokeWidth={2} aria-hidden />Bewijs aanwezig</p>
        <div className="flex gap-2">
          <button type="button" className="md-btn-sec flex-1" style={{ fontSize: 14 }} onClick={() => f.openSignedUrl(s.existingFileUrl!)}><ExternalLink size={16} strokeWidth={2} aria-hidden /> Bekijken</button>
          <button type="button" className="md-btn-sec flex-1" style={{ fontSize: 14 }} onClick={() => f.fileInputRefs.current[cfg.type]?.click()}>Vervangen</button>
        </div>
        {kiezer}
      </div>
    );
    return (
      <div className="flex flex-col gap-1.5">
        <div className="flex gap-2">
          {IS_TOUCH && <button type="button" className="md-btn-sec flex-1" style={{ fontSize: 14 }} onClick={() => f.cameraInputRefs.current[cfg.type]?.click()}><Camera size={16} strokeWidth={2} aria-hidden /> Foto maken</button>}
          <button type="button" className="md-btn-sec flex-1" style={{ fontSize: 14 }} onClick={() => f.fileInputRefs.current[cfg.type]?.click()}>
            {IS_TOUCH ? <FolderOpen size={16} strokeWidth={2} aria-hidden /> : <Paperclip size={16} strokeWidth={2} aria-hidden />} {IS_TOUCH ? "Bestand kiezen" : "Bewijs uploaden"}
          </button>
        </div>
        <p style={{ fontSize: 13, color: "#9DB8D6" }}>{hint}</p>
        {IS_TOUCH && <input ref={(el) => { f.cameraInputRefs.current[cfg.type] = el; }} type="file" className="sr-only" tabIndex={-1} aria-hidden accept="image/*" capture="environment" onChange={(e) => f.handleFileSelect(cfg.type, e.target.files?.[0] || null)} />}
        {kiezer}
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-3">
      {CERT_CONFIG.map((cfg) => {
        const s = f.state[cfg.type] || LEEG;
        const naam = cfg.kortLabel || cfg.label;
        const fout = f.errors[cfg.type];
        return (
          <section key={cfg.type} id={`cert-card-${cfg.type}`} className="md-groep" style={{ border: fout ? "1px solid #FF9C9C" : s.checked ? "1px solid rgba(24,168,74,0.6)" : "1px solid transparent" }}>
            <div className="flex items-center">
              <button type="button" role="checkbox" aria-checked={s.checked} className="md-rij" onClick={() => f.toggle(cfg.type)}>
                <span aria-hidden className="inline-flex items-center justify-center shrink-0" style={{ width: 24, height: 24, borderRadius: 7, border: s.checked ? "none" : "2px solid #7FA0C6", background: s.checked ? "#18A84A" : "transparent" }}>
                  {s.checked && <Check size={16} strokeWidth={3} color="#081C33" />}
                </span>
                <span className="flex-1 min-w-0" style={{ fontSize: 15, fontWeight: 500 }}>{naam}</span>
              </button>
              {cfg.type === "POORT" && <button type="button" aria-label="Uitleg poortinstructie" className="md-icon-btn shrink-0 mr-1" onClick={() => f.setShowPoortInfo(true)}><Info size={20} strokeWidth={2} color="#F5B400" aria-hidden /></button>}
            </div>
            {s.checked && (
              <div className="flex flex-col gap-4 px-3.5 pb-4">
                {cfg.heeftNiveau && cfg.niveaus && (
                  <div role="group" aria-label={`Niveau ${naam}`} className="flex flex-col gap-1.5">
                    <span style={{ fontSize: 13, color: "#C9DDF2" }}>Niveau</span>
                    <div className="flex flex-wrap gap-2">{cfg.niveaus.map((n) => <Chip key={n} aan={s.niveaus.includes(n)} onClick={() => f.setNiveau(cfg.type, n)}>{n}</Chip>)}</div>
                  </div>
                )}
                {cfg.heeftGebieden && cfg.gebieden && (
                  <div role="group" aria-label={`Gebieden ${naam}`} className="flex flex-col gap-1.5">
                    <span style={{ fontSize: 13, color: "#C9DDF2" }}>Vink aan welke gebieden je hebt en voeg per gebied een schermafbeelding uit Certwell toe</span>
                    <div className="flex flex-wrap gap-2">{cfg.gebieden.map((g) => <Chip key={g.code} aan={s.gebieden.includes(g.code)} title={g.info || undefined} onClick={() => f.setGebied(cfg.type, g.code)}>{g.label}</Chip>)}</div>
                  </div>
                )}
                {cfg.heeftVervaldatum && (
                  <Veld id={`cert-datum-${cfg.type}`} label="Geldig tot">
                    <Invoer id={`cert-datum-${cfg.type}`} type="date" value={s.vervaldatum} onChange={(e) => f.setDatum(cfg.type, e.target.value)} />
                  </Veld>
                )}
                {cfg.type === "POORT" && <p className="inline-flex items-center gap-1.5" style={{ fontSize: 14, color: "#7BD99A" }}><Check size={16} strokeWidth={2} aria-hidden />Geregistreerd als behaald</p>}
                {upload(cfg, s)}
                {fout && <p role="alert" style={{ fontSize: 14, color: "#FF9C9C" }}>{fout}</p>}
              </div>
            )}
          </section>
        );
      })}

      <button type="button" className="md-btn-primair w-full mt-2" onClick={f.handleSave} disabled={f.saving}>{f.saving ? "Opslaan…" : "Opslaan"}</button>
      {onCancel && <button type="button" className="md-btn-sec w-full" onClick={onCancel}>{annuleerLabel}</button>}

      <Blad open={f.showPoortInfo} titel="Poortinstructie TSO/DSO" onClose={() => f.setShowPoortInfo(false)}>
        <p className="whitespace-pre-line" style={{ fontSize: 15, color: "#C9DDF2", lineHeight: 1.5 }}>{CERT_CONFIG.find((c) => c.type === "POORT")?.info}</p>
        <a href="https://www.poortinstructienetbeheernederland.nl" target="_blank" rel="noopener noreferrer" className="md-link gap-1.5"><ExternalLink size={16} strokeWidth={2} aria-hidden />www.poortinstructienetbeheernederland.nl</a>
        <button type="button" className="md-btn-sec w-full" onClick={() => f.setShowPoortInfo(false)}>Sluiten</button>
      </Blad>
    </div>
  );
}
