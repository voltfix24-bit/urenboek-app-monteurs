import { CSSProperties, ReactNode, useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Bell, Sun, CalendarDays, Clock, User, FileText, ChevronLeft, Zap, BarChart3, RefreshCw, type LucideIcon } from "lucide-react";
import { TREK_DREMPEL, useOmlaagTrekken } from "@/hooks/useOmlaagTrekken";
import { useNavBadges } from "@/hooks/useNavBadges";
import { useActiveMedewerker } from "@/hooks/useActiveMedewerker";
import { schermDonker } from "@/lib/monteurStijl";
import { useMijnStukwerkInstelling } from "@/hooks/useWeekproductie";
import { vandaagNL } from "@/lib/datumNL";
import { leesPlanningContext, leesWeek, planningPad, productiePad, weekVoorPlanning } from "@/lib/monteurNavigatie";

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

export interface Tab {
  to: string; label: string; icon: LucideIcon; badge?: number;
  /** Wat het getal betekent, voor schermlezers. */
  badgeLabel?: string;
  /** Andere schermen die onder dit tabblad vallen. */
  ook?: string[];
}

type Badges = { afgekeurdeUren?: number; nieuweOrders?: number; ongelezen?: number };

/**
 * Menu van de monteursapp. Onderaannemers houden hun eigen vier onderdelen.
 * Wie zelf een actieve stukwerkinstelling heeft krijgt Productie in plaats van Uren; Uren blijft bereikbaar vanuit Productie.
 */
export function monteurTabs(isOnderaannemer: boolean, badges: Badges, heeftStukwerk = false): Tab[] {
  if (isOnderaannemer) return [
    { to: "/planning", label: "Planning", icon: CalendarDays, badge: badges.afgekeurdeUren },
    { to: "/mijn-orders", label: "Orders", icon: FileText, badge: badges.nieuweOrders },
    { to: "/mededelingen", label: "Berichten", icon: Bell, badge: badges.ongelezen },
    { to: "/profiel", label: "Profiel", icon: User },
  ];
  const uren = (badges.afgekeurdeUren || 0) + (badges.nieuweOrders || 0);
  if (heeftStukwerk) return [
    { to: "/vandaag", label: "Vandaag", icon: Sun },
    { to: "/planning", label: "Planning", icon: CalendarDays },
    { to: "/mijn-weekproductie", label: "Productie", icon: BarChart3, badge: uren, badgeLabel: "bij Uren en orders", ook: ["/uren"] },
    { to: "/mededelingen", label: "Berichten", icon: Bell, badge: badges.ongelezen, badgeLabel: "ongelezen" },
    { to: "/profiel", label: "Profiel", icon: User },
  ];
  return [
    { to: "/vandaag", label: "Vandaag", icon: Sun },
    { to: "/planning", label: "Planning", icon: CalendarDays },
    { to: "/uren", label: "Uren", icon: Clock, badge: uren },
    { to: "/profiel", label: "Profiel", icon: User },
  ];
}

const valtOnder = (pad: string, basis: string) => pad === basis || pad.startsWith(`${basis}/`);
export const tabActief = (t: Tab, pad: string) => [t.to, ...(t.ook ?? [])].some((b) => valtOnder(pad, b));

/**
 * Planning en Productie nemen elkaars dag, maand en week mee:
 * vanuit Planning opent Productie de week van de gekozen dag, en terug kom je op dezelfde dag of maand uit.
 */
export function tabDoel(t: Tab, pad: string, zoek: string, vandaag: string): string {
  const params = new URLSearchParams(zoek);
  const c = leesPlanningContext(params);
  if (t.to === "/mijn-weekproductie" && pad === "/planning" && (c.dag || c.maand)) return productiePad({ week: weekVoorPlanning(c, vandaag), ...c });
  if (t.to === "/planning" && pad === "/mijn-weekproductie") {
    if (c.dag || c.maand) return planningPad(c);
    return params.get("week") ? planningPad({ maand: leesWeek(params, vandaag) }) : t.to;
  }
  return t.to;
}

export function MonteurNav() {
  const { badges } = useNavBadges();
  const { isOnderaannemer } = useActiveMedewerker();
  const stukwerk = useMijnStukwerkInstelling();
  const { pathname, search } = useLocation();
  const tabs = monteurTabs(isOnderaannemer, badges, stukwerk.data === true);
  const smal = tabs.length > 4;
  const vandaag = vandaagNL();
  return (
    <nav aria-label="Hoofdnavigatie" className="monteur-dark fixed bottom-0 inset-x-0 z-50"
      style={{ background: "#0A2440", borderTop: "1px solid #1F4A75", paddingBottom: "env(safe-area-inset-bottom, 0px)" }}>
      <div className="flex mx-auto" style={{ maxWidth: KOLOM }}>
        {tabs.map((t) => {
          const isActive = tabActief(t, pathname);
          const badge = t.badge ?? 0;
          return (
            <Link key={t.to} to={tabDoel(t, pathname, search, vandaag)} aria-current={isActive ? "page" : undefined}
              aria-label={badge > 0 && t.badgeLabel ? `${t.label}, ${badge} ${t.badgeLabel}` : undefined}
              className="flex-1 min-w-0 flex items-center justify-center" style={{ height: 64 }}>
              <span className="relative flex flex-col items-center justify-center gap-0.5 rounded-2xl"
                style={{ minWidth: smal ? 0 : 72, width: smal ? "calc(100% - 4px)" : undefined, maxWidth: smal ? 84 : undefined, height: 52, background: isActive ? "#18406A" : "transparent" }}>
                <span className="relative">
                  <t.icon size={22} strokeWidth={2} color={isActive ? "#18A84A" : "#9DB8D6"} aria-hidden />
                  {badge > 0 && (
                    <span className="md-num absolute -top-1.5 -right-3 min-w-[18px] h-[18px] px-1 rounded-full text-[12px] flex items-center justify-center"
                      style={{ background: "#F5B400", color: "#081C33", fontWeight: 500 }}>{badge}</span>
                  )}
                </span>
                <span className="whitespace-nowrap" style={{ fontSize: 12, fontWeight: 500, color: isActive ? "#fff" : "#9DB8D6" }}>{t.label}</span>
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

/**
 * Zet ook de ondergrond van de pagina (body, statusbalk) donker zolang een monteurscherm open is.
 * Zo blijft er geen lichte strook onder de menubalk en erven onderbladen het donkere thema.
 */
export function useDonkereOndergrond() {
  useEffect(() => schermDonker(), []);
}

/** Breedte van de inhoudskolom; op grote schermen dezelfde gecentreerde kolom als op de telefoon. */
export const KOLOM = 560;

const knopStijl = { width: 44, height: 44, background: "#1A4675" } as const;

interface ShellProps {
  titel: ReactNode;
  children: ReactNode;
  /** Eigen menubalk; `null` laat de menubalk weg (bijvoorbeeld bij een vaste voet). */
  nav?: ReactNode | null;
  /** Terugknop links van de titel: een route of een actie. */
  terug?: string | (() => void);
  terugLabel?: string;
  /** Kleine regel onder de titel. */
  sub?: ReactNode;
  /** Vaste voet boven de safe area (alleen zonder menubalk). */
  voet?: ReactNode;
  /** Inhoud zonder zijmarge en zonder ondermarge (bijvoorbeeld chat). */
  vol?: boolean;
  /** Omlaag trekken ververst het scherm; alleen op overzichten zonder invoer. */
  opVerversen?: () => unknown;
}

/** Raamwerk van elk monteurscherm: donkere kop met belletje, gecentreerde kolom en de menubalk onderaan. */
export function MonteurShell({ titel, children, nav, terug, terugLabel = "Terug", sub, voet, vol, opVerversen }: ShellProps) {
  const trek = useOmlaagTrekken(opVerversen);
  const navigate = useNavigate();
  const { badges } = useNavBadges();
  useDonkereOndergrond();
  const metNav = nav !== null;
  const kop = typeof titel === "string"
    ? <div className="min-w-0"><h1 className="truncate" style={{ fontSize: "clamp(17px, 5.6vw, 22px)", fontWeight: 500 }}>{titel}</h1>{sub && <p className="truncate" style={{ fontSize: 13, color: "#C9DDF2" }}>{sub}</p>}</div>
    : titel;
  return (
    <div data-monteur-scherm className="monteur-dark min-h-screen relative flex flex-col" style={{ minHeight: "100dvh", paddingBottom: metNav && !vol ? "calc(64px + env(safe-area-inset-bottom, 0px) + 24px)" : metNav ? "calc(64px + env(safe-area-inset-bottom, 0px))" : 0 }}>
      <TerreVoltWatermerk />
      <header className="sticky top-0 z-30" style={{ background: "#0C2A4A", paddingTop: "env(safe-area-inset-top, 0px)" }}>
        <div className="flex items-center justify-between gap-3 px-4 mx-auto" style={{ maxWidth: KOLOM, minHeight: 60 }}>
          <div className="flex items-center gap-2 min-w-0 py-2">
            {terug && (typeof terug === "string"
              ? <Link to={terug} aria-label={terugLabel} className="inline-flex items-center justify-center rounded-xl shrink-0" style={knopStijl}><ChevronLeft size={20} strokeWidth={2} aria-hidden /></Link>
              : <button type="button" aria-label={terugLabel} onClick={terug} className="inline-flex items-center justify-center rounded-xl shrink-0" style={knopStijl}><ChevronLeft size={20} strokeWidth={2} aria-hidden /></button>)}
            {kop}
          </div>
          <button type="button" className="relative inline-flex items-center justify-center rounded-xl shrink-0" style={knopStijl} aria-label={badges.ongelezen ? `Berichten, ${badges.ongelezen} ongelezen` : "Berichten"} onClick={() => navigate("/mededelingen")}>
            <Bell size={20} strokeWidth={2} color="#fff" aria-hidden />
            {badges.ongelezen > 0 && <span aria-hidden style={{ position: "absolute", top: 8, right: 8, width: 10, height: 10, borderRadius: 9999, background: "#F5B400", border: "2px solid #0C2A4A" }} />}
          </button>
        </div>
      </header>
      {opVerversen && (trek.afstand > 0 || trek.bezig) && (
        <div aria-hidden className="relative z-10 flex items-center justify-center" style={{ height: trek.bezig ? 40 : trek.afstand * 0.6, overflow: "hidden" }}>
          <RefreshCw size={20} strokeWidth={2} color={trek.bezig || trek.afstand >= TREK_DREMPEL ? "#18A84A" : "#9DB8D6"} className={trek.bezig ? "animate-spin" : undefined} style={{ transform: trek.bezig ? undefined : `rotate(${trek.afstand * 4}deg)` }} />
        </div>
      )}
      <main className={`relative z-10 mx-auto w-full flex-1 ${vol ? "flex flex-col" : "px-4"}`} style={{ maxWidth: KOLOM }}>{children}</main>
      {voet && <footer className="sticky bottom-0 z-20 px-4 pt-3 mx-auto w-full flex flex-col gap-2" style={{ maxWidth: KOLOM, background: "#0C2A4A", borderTop: "1px solid #1C4570", paddingBottom: "calc(16px + env(safe-area-inset-bottom, 0px))" }}>{voet}</footer>}
      {nav === undefined ? <MonteurNav /> : nav}
    </div>
  );
}

/** TerreVolt-beeldmerk met naam, voor schermen zonder menubalk. */
export function TerreVoltLogo({ groot }: { groot?: boolean }) {
  const maat = groot ? 56 : 36;
  return (
    <span className="inline-flex items-center gap-3">
      <span className="inline-flex items-center justify-center" style={{ width: maat, height: maat, borderRadius: groot ? 18 : 12, background: "#18A84A" }}>
        <Zap size={groot ? 30 : 20} strokeWidth={2} color="#081C33" fill="#081C33" aria-hidden />
      </span>
      <span style={{ fontSize: groot ? 28 : 20, fontWeight: 500, letterSpacing: "-0.01em" }}>TerreVolt</span>
    </span>
  );
}

/** Kaal raamwerk zonder menubalk en belletje: inloggen, onboarding, contract tekenen, fout- en laadschermen. */
export function MonteurKaal({ children, kop = true, breed, midden, watermerk = true, inhoudStijl }: { children: ReactNode; kop?: boolean; breed?: boolean; midden?: boolean; watermerk?: boolean; inhoudStijl?: CSSProperties }) {
  useDonkereOndergrond();
  return (
    <div data-monteur-scherm className="monteur-dark min-h-screen relative flex flex-col" style={{ minHeight: "100dvh" }}>
      {watermerk && <TerreVoltWatermerk />}
      {kop && (
        <header className="relative z-10" style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}>
          <div className="flex items-center px-4 mx-auto" style={{ maxWidth: breed ? 720 : KOLOM, minHeight: 60 }}><TerreVoltLogo /></div>
        </header>
      )}
      <main className={`relative z-10 mx-auto w-full flex-1 px-4 flex flex-col ${midden ? "justify-center" : ""}`}
        style={{ maxWidth: breed ? 720 : KOLOM, paddingBottom: "calc(32px + env(safe-area-inset-bottom, 0px))", ...inhoudStijl }}>{children}</main>
    </div>
  );
}

export function OpdrachtgeverPunt({ kleur, size = 8 }: { kleur: string; size?: number }) {
  return <span aria-hidden style={{ display: "inline-block", width: size, height: size, borderRadius: 9999, background: kleur, flexShrink: 0 }} />;
}

/**
 * Foutscherm in de monteursstijl, zonder router of gegevens: het moet ook werken als de app zelf is vastgelopen.
 * `volledig` is het scherm bij een fout in de hele app; anders een fout binnen één pagina.
 */
export function MonteurFoutScherm({ volledig, tekst, details, acties }: { volledig?: boolean; tekst: string; details?: ReactNode; acties: { label: string; onClick: () => void; primair?: boolean }[] }) {
  return (
    <div data-monteur-scherm className="monteur-dark flex flex-col items-center justify-center px-4" style={{ minHeight: volledig ? "100dvh" : "70vh" }}>
      <div role="alert" className="w-full flex flex-col gap-4" style={{ maxWidth: 440 }}>
        <TerreVoltLogo />
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 500 }}>Er ging iets mis</h1>
          <p style={{ fontSize: 15, color: "#C9DDF2", lineHeight: 1.5, marginTop: 6 }}>{tekst}</p>
        </div>
        <div className="flex flex-col gap-2">
          {acties.map((a) => <button key={a.label} type="button" onClick={a.onClick} className={a.primair ? "md-btn-primair w-full" : "md-btn-sec w-full"}>{a.label}</button>)}
        </div>
        {details && <div className="md-num" style={{ fontSize: 12, color: "#9DB8D6", wordBreak: "break-word" }}>{details}</div>}
      </div>
    </div>
  );
}
