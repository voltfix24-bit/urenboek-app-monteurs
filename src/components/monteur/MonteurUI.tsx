import { ReactNode, forwardRef, useRef, type InputHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { AlertTriangle, Camera, Check, ChevronRight, Upload, type LucideIcon } from "lucide-react";
import { BottomSheet } from "@/components/ui/BottomSheet";

export function Groep({ kop, children }: { kop?: string; children: ReactNode }) {
  return <section>{kop && <h2 className="md-kop">{kop}</h2>}<div className="md-groep">{children}</div></section>;
}

export function Rij({ icon: Icon, titel, meta, rechts, onClick, chevron, iconKleur = "#C9DDF2" }: {
  icon: LucideIcon; titel: ReactNode; meta?: ReactNode; rechts?: ReactNode; onClick?: () => void; chevron?: boolean; iconKleur?: string;
}) {
  const inhoud = (
    <>
      <span className="md-tegel"><Icon size={18} strokeWidth={2} color={iconKleur} aria-hidden /></span>
      <span className="flex-1 min-w-0">
        <span className="block truncate" style={{ fontSize: 15, fontWeight: 500 }}>{titel}</span>
        {meta && <span className="block truncate" style={{ fontSize: 13, color: "#9DB8D6" }}>{meta}</span>}
      </span>
      {rechts}
      {chevron && <ChevronRight size={18} strokeWidth={2} color="#9DB8D6" aria-hidden />}
    </>
  );
  return onClick ? <button type="button" className="md-rij" onClick={onClick}>{inhoud}</button> : <div className="md-rij">{inhoud}</div>;
}

export type PilSoort = "vandaag" | "gepland" | "ingediend" | "goedgekeurd" | "niet_geboekt" | "afgekeurd" | "neutraal";
const PIL: Record<PilSoort, React.CSSProperties> = {
  vandaag: { border: "1px solid #C9DDF2", color: "#fff" },
  gepland: { background: "#1A4675", color: "#C9DDF2" },
  ingediend: { background: "#1A4675", color: "#C9DDF2" },
  goedgekeurd: { background: "rgba(24,168,74,0.18)", color: "#7BD99A" },
  niet_geboekt: { background: "rgba(245,180,0,0.16)", color: "#F5B400" },
  afgekeurd: { background: "rgba(240,112,112,0.18)", color: "#FF9C9C" },
  neutraal: { background: "#1A4675", color: "#C9DDF2" },
};
export function Pil({ soort, icon: Icon, children }: { soort: PilSoort; icon?: LucideIcon; children: ReactNode }) {
  return <span className="md-pil md-num" style={PIL[soort]}>{Icon && <Icon size={14} strokeWidth={2} aria-hidden />}{children}</span>;
}

export function Initialen({ namen }: { namen: string[] }) {
  return (
    <span className="flex -space-x-2">
      {namen.slice(0, 3).map((n, i) => (
        <span key={i} title={n} className="inline-flex items-center justify-center rounded-full" style={{ width: 32, height: 32, background: "#1A4675", border: "2px solid #123459", fontSize: 12, fontWeight: 500 }}>
          {n.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase()}
        </span>
      ))}
    </span>
  );
}

/* ── Formulier- en statusbouwstenen voor alle monteurschermen ── */

/** Veld met label, optionele uitleg en foutregel; koppelt label en fout aan het invoerveld via `id`. */
export function Veld({ id, label, hint, fout, children }: { id: string; label: ReactNode; hint?: ReactNode; fout?: string | null; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} style={{ fontSize: 13, color: "#C9DDF2" }}>{label}</label>
      {children}
      {hint && !fout && <p id={`${id}-hint`} style={{ fontSize: 13, color: "#9DB8D6", lineHeight: 1.4 }}>{hint}</p>}
      {fout && <p id={`${id}-fout`} role="alert" className="flex items-start gap-1.5" style={{ fontSize: 13, color: "#FF9C9C", lineHeight: 1.4 }}><AlertTriangle size={14} strokeWidth={2} className="shrink-0 mt-0.5" aria-hidden />{fout}</p>}
    </div>
  );
}

export const Invoer = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { fout?: boolean }>(function Invoer({ fout, className = "", ...rest }, ref) {
  return <input ref={ref} {...rest} aria-invalid={fout || undefined} aria-describedby={fout && rest.id ? `${rest.id}-fout` : rest["aria-describedby"]} className={`md-invoer ${fout ? "md-invoer-fout" : ""} ${className}`} />;
});

export const Tekstvak = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement> & { fout?: boolean }>(function Tekstvak({ fout, className = "", rows = 3, ...rest }, ref) {
  return <textarea ref={ref} rows={rows} {...rest} aria-invalid={fout || undefined} aria-describedby={fout && rest.id ? `${rest.id}-fout` : rest["aria-describedby"]} className={`md-invoer md-tekstvak ${fout ? "md-invoer-fout" : ""} ${className}`} />;
});

/** Keuzelijst als aantikbare rijen (één keuze). Vervangt een select, zodat de lijst in de donkere stijl blijft. */
export function KeuzeLijst<T extends string>({ label, waarde, opties, onKies }: {
  label: string; waarde: T | null; opties: { waarde: T; titel: ReactNode; meta?: ReactNode; icon?: LucideIcon }[]; onKies: (w: T) => void;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="md-groep">
      {opties.map((o) => {
        const aan = o.waarde === waarde;
        return (
          <button key={o.waarde} type="button" role="radio" aria-checked={aan} className="md-rij" onClick={() => onKies(o.waarde)}>
            {o.icon && <span className="md-tegel"><o.icon size={18} strokeWidth={2} color="#C9DDF2" aria-hidden /></span>}
            <span className="flex-1 min-w-0">
              <span className="block" style={{ fontSize: 15, fontWeight: 500 }}>{o.titel}</span>
              {o.meta && <span className="block" style={{ fontSize: 13, color: "#9DB8D6" }}>{o.meta}</span>}
            </span>
            <span aria-hidden className="inline-flex items-center justify-center shrink-0" style={{ width: 24, height: 24, borderRadius: 9999, border: aan ? "none" : "2px solid #4A6F96", background: aan ? "#18A84A" : "transparent" }}>
              {aan && <Check size={16} strokeWidth={3} color="#081C33" />}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** Uploadveld: knop die de bestandskiezer (of camera) opent en de gekozen naam toont. */
export function UploadVeld({ id, label, accept, capture, bestandsnaam, onKies, bezig }: {
  id: string; label: string; accept?: string; capture?: "environment" | "user"; bestandsnaam?: string | null; onKies: (f: File) => void; bezig?: boolean;
}) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <div className="flex flex-col gap-1.5">
      <input ref={ref} id={id} type="file" accept={accept} capture={capture} className="sr-only" tabIndex={-1} aria-hidden
        onChange={(e) => { const f = e.target.files?.[0]; if (f) onKies(f); e.target.value = ""; }} />
      <button type="button" className="md-btn-sec w-full" disabled={bezig} onClick={() => ref.current?.click()}>
        {capture ? <Camera size={18} strokeWidth={2} aria-hidden /> : <Upload size={18} strokeWidth={2} aria-hidden />}{bezig ? "Bezig met uploaden" : label}
      </button>
      {bestandsnaam && <p className="flex items-center gap-1.5 truncate" style={{ fontSize: 13, color: "#7BD99A" }}><Check size={14} strokeWidth={2} aria-hidden />{bestandsnaam}</p>}
    </div>
  );
}

/** Bevestiging in een onderblad, met Annuleren en één duidelijke actie. */
export function BevestigBlad({ open, titel, tekst, bevestig, annuleer = "Annuleren", gevaar, bezig, onBevestig, onClose }: {
  open: boolean; titel: string; tekst?: ReactNode; bevestig: string; annuleer?: string; gevaar?: boolean; bezig?: boolean; onBevestig: () => void; onClose: () => void;
}) {
  return (
    <BottomSheet open={open} onClose={onClose} className="monteur-dark" ariaLabel={titel} topRadius={24}>
      <div className="flex flex-col gap-3 pb-2">
        <h2 style={{ fontSize: 20, fontWeight: 500 }}>{titel}</h2>
        {tekst && <p style={{ fontSize: 15, color: "#C9DDF2", lineHeight: 1.45 }}>{tekst}</p>}
        <div className="flex gap-2">
          <button type="button" className="md-btn-sec flex-1" onClick={onClose}>{annuleer}</button>
          <button type="button" disabled={bezig} onClick={onBevestig} className={gevaar ? "md-btn-gevaar flex-1" : "md-btn-primair flex-1"}>{bevestig}</button>
        </div>
      </div>
    </BottomSheet>
  );
}

/** Onderblad in de monteursstijl met titel. */
export function Blad({ open, titel, onClose, children }: { open: boolean; titel: string; onClose: () => void; children: ReactNode }) {
  return (
    <BottomSheet open={open} onClose={onClose} className="monteur-dark" ariaLabel={titel} topRadius={24}>
      <div className="flex flex-col gap-3 pb-2">
        <h2 style={{ fontSize: 20, fontWeight: 500 }}>{titel}</h2>
        {children}
      </div>
    </BottomSheet>
  );
}

export function LegeToestand({ icon: Icon, titel, tekst, actie }: { icon: LucideIcon; titel: string; tekst?: ReactNode; actie?: ReactNode }) {
  return (
    <div className="md-groep flex flex-col items-center text-center gap-2" style={{ padding: "28px 20px" }}>
      <span className="md-tegel" style={{ width: 48, height: 48, borderRadius: 14 }}><Icon size={22} strokeWidth={2} color="#C9DDF2" aria-hidden /></span>
      <p style={{ fontSize: 17, fontWeight: 500 }}>{titel}</p>
      {tekst && <p style={{ fontSize: 15, color: "#C9DDF2", lineHeight: 1.45 }}>{tekst}</p>}
      {actie && <div className="mt-2 w-full">{actie}</div>}
    </div>
  );
}

export function FoutBlok({ tekst, onOpnieuw }: { tekst: ReactNode; onOpnieuw?: () => void }) {
  return (
    <div role="alert" className="md-groep flex flex-col gap-3 p-4" style={{ border: "1px solid rgba(240,112,112,0.5)" }}>
      <p className="flex items-start gap-2" style={{ fontSize: 15, lineHeight: 1.45 }}><AlertTriangle size={18} strokeWidth={2} color="#FF9C9C" className="shrink-0 mt-0.5" aria-hidden />{tekst}</p>
      {onOpnieuw && <button type="button" className="md-btn-sec" onClick={onOpnieuw}>Opnieuw proberen</button>}
    </div>
  );
}

/** Gele "let op"-melding. */
export function LetOp({ children, icon: Icon = AlertTriangle }: { children: ReactNode; icon?: LucideIcon }) {
  return (
    <div className="flex items-start gap-2.5 p-3.5" style={{ borderRadius: 16, background: "rgba(245,180,0,0.14)", border: "1px solid rgba(245,180,0,0.45)", fontSize: 15, lineHeight: 1.45 }}>
      <Icon size={18} strokeWidth={2} color="#F5B400" className="shrink-0 mt-0.5" aria-hidden /><div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

export function Laden({ label = "Laden", hoog }: { label?: string; hoog?: boolean }) {
  return (
    <div role="status" aria-live="polite" className="flex flex-col items-center justify-center gap-3" style={{ minHeight: hoog ? "60vh" : 120 }}>
      <span className="md-draaier" aria-hidden />
      <span style={{ fontSize: 14, color: "#C9DDF2" }}>{label}</span>
    </div>
  );
}
