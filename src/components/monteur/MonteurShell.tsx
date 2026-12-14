import { ReactNode } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { Bell, Sun, CalendarDays, Clock, User } from "lucide-react";
import { useNavBadges } from "@/hooks/useNavBadges";

/** TerreVolt-symbool als lijntekening (bliksem met aardingsstreepjes). */
export function TerreVoltWatermerk() {
  return (
    <svg aria-hidden="true" viewBox="0 0 100 120" width={300} height={360}
      style={{ position: "fixed", right: -40, bottom: 40, pointerEvents: "none", zIndex: 0 }}
      fill="none" stroke="#11335A" strokeWidth={5} strokeLinecap="round" strokeLinejoin="round">
      <path d="M58 6 L18 62 L46 62 L36 104 L80 46 L52 46 Z" />
      <path d="M70 92 L96 92" /><path d="M74 102 L92 102" /><path d="M79 112 L87 112" />
    </svg>
  );
}

const TABS = [
  { to: "/vandaag", label: "Vandaag", icon: Sun },
  { to: "/planning", label: "Planning", icon: CalendarDays },
  { to: "/uren", label: "Uren", icon: Clock },
  { to: "/profiel", label: "Profiel", icon: User },
] as const;

export function MonteurNav() {
  const { badges } = useNavBadges();
  const urenBadge = (badges.afgekeurdeUren || 0) + (badges.nieuweOrders || 0);
  return (
    <nav aria-label="Hoofdnavigatie" className="monteur-dark lg:hidden fixed bottom-0 inset-x-0 z-50 flex"
      style={{ background: "#0A2440", borderTop: "1px solid #1F4A75", paddingBottom: "env(safe-area-inset-bottom, 0px)" }}>
      {TABS.map((t) => (
        <NavLink key={t.to} to={t.to} className="flex-1 relative flex flex-col items-center justify-center gap-0.5" style={{ height: 56 }}>
          {({ isActive }) => (
            <>
              {isActive && <span aria-hidden style={{ position: "absolute", top: 0, left: "25%", right: "25%", height: 3, borderRadius: 2, background: "#18A84A" }} />}
              <span className="relative">
                <t.icon size={22} color={isActive ? "#fff" : "#6F8DB0"} />
                {t.to === "/uren" && urenBadge > 0 && (
                  <span className="md-num absolute -top-1.5 -right-3 min-w-[18px] h-[18px] px-1 rounded-full text-[12px] flex items-center justify-center"
                    style={{ background: "#F5B400", color: "#081C33", fontWeight: 500 }}>{urenBadge}</span>
                )}
              </span>
              <span style={{ fontSize: 12, fontWeight: 500, color: isActive ? "#fff" : "#9DB8D6" }}>{t.label}</span>
            </>
          )}
        </NavLink>
      ))}
    </nav>
  );
}

export function MonteurShell({ titel, children }: { titel: ReactNode; children: ReactNode }) {
  const navigate = useNavigate();
  const { badges } = useNavBadges();
  return (
    <div className="monteur-dark min-h-screen relative" style={{ paddingBottom: "calc(56px + env(safe-area-inset-bottom, 0px) + 24px)" }}>
      <TerreVoltWatermerk />
      <header className="sticky top-0 z-30 flex items-center justify-between px-4" style={{ background: "#0C2A4A", paddingTop: "env(safe-area-inset-top, 0px)", minHeight: 60 }}>
        <h1 className="md-num" style={{ fontSize: 18, fontWeight: 500 }}>{titel}</h1>
        <button type="button" className="md-icon-btn relative" aria-label={badges.ongelezen ? `Berichten, ${badges.ongelezen} ongelezen` : "Berichten"} onClick={() => navigate("/mededelingen")}>
          <Bell size={24} color="#fff" />
          {badges.ongelezen > 0 && <span aria-hidden style={{ position: "absolute", top: 10, right: 10, width: 10, height: 10, borderRadius: 9999, background: "#F5B400", border: "2px solid #0C2A4A" }} />}
        </button>
      </header>
      <main className="relative z-10 px-4 mx-auto" style={{ maxWidth: 480 }}>{children}</main>
      <MonteurNav />
    </div>
  );
}

export function OpdrachtgeverPunt({ kleur, size = 8 }: { kleur: string; size?: number }) {
  return <span aria-hidden style={{ display: "inline-block", width: size, height: size, borderRadius: 9999, background: kleur, flexShrink: 0 }} />;
}
