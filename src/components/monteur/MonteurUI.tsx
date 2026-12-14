import { ReactNode } from "react";
import { ChevronRight, type LucideIcon } from "lucide-react";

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
