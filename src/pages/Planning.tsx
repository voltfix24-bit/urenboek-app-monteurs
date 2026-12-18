import { foutTekst } from "@/lib/foutmelding";
import type { TablesUpdate } from "@/integrations/supabase/types";
import { useState, useEffect, useCallback, useRef, useLayoutEffect } from "react";
import { UitleenInfo } from "@/components/planning/UitleenInfo";
import { HeaderLogo } from "@/components/HeaderLogo";
import { MobileHeader } from "@/components/MobileHeader";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/hooks/useProfile";
import { supabase } from "@/integrations/supabase/client";
import { PageShell } from "@/components/PageShell";
import { PullToRefresh } from "@/components/PullToRefresh";
import { volledigAdres } from "@/lib/utils";
import { EmptyState } from "@/components/ui/EmptyState";

import { format, startOfISOWeek, addDays, addWeeks, getISOWeek } from "date-fns";
import { useNavigate } from "react-router-dom";
import { nl } from "date-fns/locale";
import { toast } from "sonner";
import { cachePlanning, getCachedPlanning } from "@/lib/offlineQueue";
import { mutate } from "@/lib/supabaseHelpers";
import { BottomNav } from "@/components/BottomNav";
import { useNavBadges } from "@/hooks/useNavBadges";
import { useActiveMedewerker } from "@/hooks/useActiveMedewerker";
import { MonteurSwitcher } from "@/components/MonteurSwitcher";
import { boekingsRuimte, magGeplandeDagBoeken } from "@/lib/planningHours";

interface PlanningItem { id: string; datum: string; starttijd: string; eindtijd: string; notitie: string; project_naam: string; project_nummer: string; project_id: string; project_straat: string | null; project_postcode: string | null; project_stad: string | null; project_adres: string | null; activiteit: string | null; activiteit_kleur: string | null; collega_ids: string[] | null; week_opmerking: string | null; werklocatie?: string | null; contactpersoon?: string | null; contact_telefoon?: string | null; }
interface BeschikbaarheidItem { id: string; type: string; datum_van: string; datum_tot: string; status: string; }
interface ExistingBoeking { id: string; uren: number; status: string; type: string; beschrijving: string; }

const DAGEN = ["Ma", "Di", "Wo", "Do", "Vr", "Za", "Zo"];

export default function Planning() {
  const { user, isManager } = useAuth();
  const { badges } = useNavBadges();
  const { profileId, profile: profileData } = useProfile();
  const { activeProfileId, activeLid, isOnderaannemer, team } = useActiveMedewerker();
  const onderaannemerZonderMonteurs = isOnderaannemer && team.length <= 1;
  const queryProfileId = onderaannemerZonderMonteurs ? null : (activeProfileId || profileId);
  const navigate = useNavigate();

  // Stap 4 (Weekplanning v2): registreer dat de medewerker de planning heeft geopend.
  useEffect(() => {
    if (!profileId) return;
    supabase.from("planning_gelezen").upsert(
      { medewerker_id: profileId, gelezen_op: new Date().toISOString() },
      { onConflict: "medewerker_id" },
    ).then(() => undefined);
  }, [profileId]);
  const [weekStart, setWeekStart] = useState(() => startOfISOWeek(new Date()));
  const [items, setItems] = useState<PlanningItem[]>([]);
  const [beschikbaarheid, setBeschikbaarheid] = useState<BeschikbaarheidItem[]>([]);
  const [collegaMap, setCollegaMap] = useState<Map<string, string>>(new Map());
  const [loading, setLoading] = useState(true);
  const [existingBoekingen, setExistingBoekingen] = useState<Map<string, ExistingBoeking>>(new Map());
  const [dagBoekingen, setDagBoekingen] = useState<Array<ExistingBoeking & { datum: string }>>([]);
  const [showUrenModal, setShowUrenModal] = useState(false);
  const [modalItem, setModalItem] = useState<PlanningItem | null>(null);
  const [editingBoekingId, setEditingBoekingId] = useState<string | null>(null);
  const [editingBoekingStatus, setEditingBoekingStatus] = useState<string | null>(null);
  const [urenForm, setUrenForm] = useState({ werkzaamheden: "monteren" as string, uren: 8, toelichting: "" });
  const modalScrollRef = useRef<HTMLDivElement | null>(null);
  const [showScrollHint, setShowScrollHint] = useState(false);
  // Dynamische spacing voor sticky footer + modal-positie wanneer iOS Safari /
  // Android Chrome het visualViewport verkleinen (keyboard, URL-bar). Het sheet
  // wordt omhoog vertaald zodat de Indienen-knop nooit onder het keyboard zit.
  //
  // Verschillen iOS vs Android:
  // - iOS Safari: keyboard verkleint alleen visualViewport.height; innerHeight
  //   blijft gelijk → overlap = innerHeight - vv.height - vv.offsetTop > 0.
  // - Android Chrome ≥108 (default `resizes-visual`): zelfde als iOS, werkt.
  // - Android Chrome legacy / WebView (`resizes-content`): keyboard verkleint
  //   innerHeight zelf → overlap blijft 0. We vangen dit op met focus-scroll.
  // - Android URL-bar: bij scrollen verandert layout viewport; `dvh` in maxHeight
  //   reageert daar correct op zonder JS.
  const [footerOffset, setFooterOffset] = useState(0);
  const [keyboardOffset, setKeyboardOffset] = useState(0);
  const [maxModalHeight, setMaxModalHeight] = useState<string>('92dvh');

  const updateScrollHint = useCallback(() => {
    const el = modalScrollRef.current;
    if (!el) { setShowScrollHint(false); return; }
    const remaining = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowScrollHint(remaining > 16);
  }, []);

  useLayoutEffect(() => {
    if (!showUrenModal) return;
    const id = requestAnimationFrame(updateScrollHint);
    return () => cancelAnimationFrame(id);
  }, [showUrenModal, urenForm, updateScrollHint]);

  // Track safe-area + visualViewport (keyboard / URL-bar) en focus-fallback.
  useEffect(() => {
    if (!showUrenModal) return;

    const readSafeAreaInset = () => {
      const probe = document.createElement('div');
      probe.style.cssText =
        'position:fixed;left:0;bottom:0;width:0;height:0;' +
        'padding-bottom:env(safe-area-inset-bottom,0px);visibility:hidden;';
      document.body.appendChild(probe);
      const inset = parseFloat(getComputedStyle(probe).paddingBottom) || 0;
      document.body.removeChild(probe);
      return inset;
    };

    const compute = () => {
      const safeInset = readSafeAreaInset();
      const vv = window.visualViewport;
      // Pixels waarmee layout-viewport groter is dan zichtbaar visualViewport
      // (= keyboard hoogte op iOS Safari + Android Chrome `resizes-visual`).
      const overlap = vv
        ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop)
        : 0;

      // > 60px → vrijwel zeker keyboard. URL-bar transities (40-56px) negeren.
      const keyboardLikely = overlap > 60;
      const nextKeyboard = keyboardLikely ? Math.round(overlap) : 0;
      // Footer-padding: altijd safe-area, minimaal 12px lucht.
      const nextFooter = Math.round(Math.max(safeInset, 12));
      // Modal-hoogte op zichtbare viewport (keyboard al uitgesloten via vv.height).
      const usable = vv ? vv.height : window.innerHeight;
      const nextMaxPx = Math.round(usable * 0.92);

      // Functional setters + drempelvergelijking → geen re-render bij sub-pixel
      // jitter (iOS rubber-band, Android URL-bar oscillatie). Threshold 2px voor
      // hoogtes (merkbare jump-grens), 1px voor footer (kleinere component).
      setKeyboardOffset(prev => (Math.abs(prev - nextKeyboard) >= 2 ? nextKeyboard : prev));
      setFooterOffset(prev => (Math.abs(prev - nextFooter) >= 1 ? nextFooter : prev));
      setMaxModalHeight(prev => {
        const prevPx = parseInt(prev, 10);
        if (Number.isNaN(prevPx)) return `${nextMaxPx}px`;
        return Math.abs(prevPx - nextMaxPx) >= 2 ? `${nextMaxPx}px` : prev;
      });
    };

    // Fallback voor Android Chrome `resizes-content` mode of WebViews:
    // visualViewport beweegt niet, maar input krijgt focus → scroll input in beeld.
    const handleFocusIn = (e: FocusEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      const tag = target.tagName;
      if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') return;
      // Wacht tot keyboard animatie + visualViewport-resize gebeurd is.
      setTimeout(() => {
        if (keyboardOffset === 0) {
          // Geen viewport-shift gedetecteerd → laat browser zelf scrollen.
          target.scrollIntoView({ block: 'center', behavior: 'smooth' });
        }
      }, 300);
    };

    compute();
    window.addEventListener('resize', compute);
    window.addEventListener('orientationchange', compute);
    window.visualViewport?.addEventListener('resize', compute);
    window.visualViewport?.addEventListener('scroll', compute);
    document.addEventListener('focusin', handleFocusIn);
    return () => {
      window.removeEventListener('resize', compute);
      window.removeEventListener('orientationchange', compute);
      window.visualViewport?.removeEventListener('resize', compute);
      window.visualViewport?.removeEventListener('scroll', compute);
      document.removeEventListener('focusin', handleFocusIn);
    };
  }, [showUrenModal, keyboardOffset]);
  const weekNumber = getISOWeek(weekStart);

  const fetchPlanning = useCallback(async () => {
    if (!user || !queryProfileId) return;
    setLoading(true);
    const startStr = format(weekStart, "yyyy-MM-dd");
    const endStr = format(addDays(weekStart, 6), "yyyy-MM-dd");

    const [{ data }, { data: beschData }, { data: boekData }] = await Promise.all([
      supabase.from("planning").select("id, datum, starttijd, eindtijd, notitie, project_id, activiteit, activiteit_kleur, collega_ids, week_opmerking, werklocatie, contactpersoon, contact_telefoon").eq("medewerker_id", queryProfileId).gte("datum", startStr).lte("datum", endStr).order("datum"),
      supabase.from("beschikbaarheid").select("id, type, datum_van, datum_tot, status").eq("medewerker_id", queryProfileId).eq("status", "goedgekeurd").lte("datum_van", endStr).gte("datum_tot", startStr),
      supabase.from("uren_boekingen").select("id, datum, project_id, uren, status, type, beschrijving").eq("medewerker_id", queryProfileId).gte("datum", startStr).lte("datum", endStr),
    ]);
    setBeschikbaarheid((beschData ?? []) as any);

    // Map existing boekingen by datum+project_id
    const boekMap = new Map<string, ExistingBoeking>();
    (boekData ?? []).forEach((b: any) => {
      boekMap.set(`${b.datum}|${b.project_id}`, { id: b.id, uren: Number(b.uren), status: b.status, type: b.type ?? "monteren", beschrijving: b.beschrijving ?? "" });
    });
    setExistingBoekingen(boekMap);
    setDagBoekingen((boekData ?? []).map((b) => ({ ...b, uren: Number(b.uren), type: b.type ?? "monteren" })));

    if (navigator.onLine) {
      if (data) {
        const projectIds = [...new Set(data.map((d: any) => d.project_id))];
        let projMap = new Map();
        if (projectIds.length > 0) {
          const { data: projects } = await supabase.from("projects_monteur" as any).select("id, naam, nummer, straat, postcode, stad, adres").in("id", projectIds);
          projMap = new Map(projects?.map((p: any) => [p.id, p]) ?? []);
        }

        // Load collega names
        const allCollegaIds = [...new Set(data.flatMap((d: any) => d.collega_ids || []))];
        if (allCollegaIds.length > 0) {
          const { data: collegaProfs } = await supabase.from("profiles_public" as any).select("id, full_name").in("id", allCollegaIds);
          setCollegaMap(new Map((collegaProfs ?? []).map((p: any) => [p.id, p.full_name])));
        } else {
          setCollegaMap(new Map());
        }

        setItems(data.map((d: any) => {
          const proj = projMap.get(d.project_id) || { naam: "Onbekend", nummer: "", straat: null, postcode: null, stad: null, adres: null };
          return { id: d.id, datum: d.datum, starttijd: d.starttijd?.slice(0, 5) || "07:00", eindtijd: d.eindtijd?.slice(0, 5) || "16:00", notitie: d.notitie || "", project_naam: (proj as any).naam, project_nummer: (proj as any).nummer, project_id: d.project_id, project_straat: (proj as any).straat, project_postcode: (proj as any).postcode, project_stad: (proj as any).stad, project_adres: (proj as any).adres, activiteit: d.activiteit || null, activiteit_kleur: d.activiteit_kleur || null, collega_ids: d.collega_ids || null, week_opmerking: d.week_opmerking || null, werklocatie: d.werklocatie ?? ((d.contactpersoon || d.contact_telefoon) ? (proj as any)?.adres ?? null : null), contactpersoon: d.contactpersoon ?? null, contact_telefoon: d.contact_telefoon ?? null };
        }));

        // Cache planning data for offline use
        await cachePlanning(queryProfileId, startStr, data as any[]);
      }
    } else {
      // Offline: use cached data
      const cached = await getCachedPlanning(queryProfileId, startStr);
      if (cached) {
        const projectIds = [...new Set(cached.map((d: any) => d.project_id))];
        let projMap = new Map();
        cached.forEach((d: any) => projMap.set(d.project_id, { naam: "Onbekend", nummer: "" }));

        setItems(cached.map((d: any) => {
          const proj = projMap.get(d.project_id) || { naam: "Onbekend", nummer: "" };
          return { id: d.id, datum: d.datum, starttijd: d.starttijd?.slice(0, 5) || "07:00", eindtijd: d.eindtijd?.slice(0, 5) || "16:00", notitie: d.notitie || "", project_naam: (proj as any).naam, project_nummer: (proj as any).nummer, project_id: d.project_id, project_straat: null, project_postcode: null, project_stad: null, project_adres: null, activiteit: d.activiteit || null, activiteit_kleur: d.activiteit_kleur || null, collega_ids: d.collega_ids || null, week_opmerking: d.week_opmerking || null, werklocatie: d.werklocatie ?? ((d.contactpersoon || d.contact_telefoon) ? (proj as any)?.adres ?? null : null), contactpersoon: d.contactpersoon ?? null, contact_telefoon: d.contact_telefoon ?? null };
        }));
        toast.info("Geen verbinding. Je ziet de laatst geladen planning.");
      }
    }
    setLoading(false);
  }, [user, weekStart, queryProfileId]);

  useEffect(() => { fetchPlanning(); }, [fetchPlanning]);

  const weekDates = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const today = format(new Date(), "yyyy-MM-dd");

  function openNavigatie(adres: string) {
    const encoded = encodeURIComponent(adres);
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
    const isAndroid = /Android/.test(navigator.userAgent);
    if (isIOS) {
      window.location.href = `maps://maps.apple.com/?daddr=${encoded}`;
      setTimeout(() => { window.open(`https://maps.google.com/?daddr=${encoded}`, "_blank"); }, 500);
    } else if (isAndroid) {
      window.location.href = `google.navigation:q=${encoded}`;
      setTimeout(() => { window.open(`https://maps.google.com/?daddr=${encoded}`, "_blank"); }, 500);
    } else {
      window.open(`https://maps.google.com/?daddr=${encoded}`, "_blank");
    }
  }

  function getBeschikbaarheidForDate(dateStr: string): BeschikbaarheidItem | null {
    return beschikbaarheid.find(b => dateStr >= b.datum_van && dateStr <= b.datum_tot) || null;
  }

  function calcDefaultUren(starttijd: string, eindtijd: string): number {
    const [sh, sm] = starttijd.split(":").map(Number);
    const [eh, em] = eindtijd.split(":").map(Number);
    // 1 uur onbetaalde pauze aftrekken
    const diff = (eh * 60 + em - sh * 60 - sm) / 60 - 1;
    return Math.max(0.5, Math.round(diff * 2) / 2);
  }

  function openUrenModal(item: PlanningItem, existing?: ExistingBoeking) {
    if (!magGeplandeDagBoeken(item.datum, today)) {
      toast.error("Uren indienen kan vanaf de geplande werkdag, niet eerder.");
      return;
    }
    setModalItem(item);
    if (existing) {
      setEditingBoekingId(existing.id);
      setEditingBoekingStatus(existing.status || null);
      // Probeer toelichting uit beschrijving te halen (formaat: "type — afwijking +Xu: toelichting" of "type — overwerk +Xu: toelichting")
      const m = existing.beschrijving?.match(/:\s*(.+)$/);
      const toelichting = m && (existing.beschrijving?.includes("afwijking") || existing.beschrijving?.includes("overwerk")) ? m[1] : "";
      setUrenForm({ werkzaamheden: existing.type || "monteren", uren: existing.uren, toelichting });
    } else {
      setEditingBoekingId(null);
      setEditingBoekingStatus(null);
      const gepland = items.filter((p) => p.datum === item.datum).reduce((s, p) => s + calcDefaultUren(p.starttijd, p.eindtijd), 0);
      const geboekt = dagBoekingen.filter((b) => b.datum === item.datum && b.status !== "afgekeurd").reduce((s, b) => s + b.uren, 0);
      setUrenForm({ werkzaamheden: "monteren", uren: Math.min(calcDefaultUren(item.starttijd, item.eindtijd), boekingsRuimte(gepland, geboekt)), toelichting: "" });
    }
    setShowUrenModal(true);
  }

  const dagMaximum = modalItem ? items.filter((p) => p.datum === modalItem.datum).reduce((s, p) => s + calcDefaultUren(p.starttijd, p.eindtijd), 0) : 0;
  const overigeDagUren = modalItem ? dagBoekingen.filter((b) => b.datum === modalItem.datum && b.id !== editingBoekingId && b.status !== "afgekeurd").reduce((s, b) => s + b.uren, 0) : 0;
  const bestaandeDagBoeking = dagBoekingen.find((b) => b.id === editingBoekingId);
  const boekbaarMaximum = Math.max(boekingsRuimte(dagMaximum, overigeDagUren), bestaandeDagBoeking && bestaandeDagBoeking.status !== "afgekeurd" ? bestaandeDagBoeking.uren : 0);

  const saveUren = async (submitDirect: boolean) => {
    if (!queryProfileId || !modalItem) return;
    if (!magGeplandeDagBoeken(modalItem.datum, format(new Date(), "yyyy-MM-dd"))) {
      toast.error("Uren indienen kan vanaf de geplande werkdag, niet eerder.");
      return;
    }
    if (urenForm.uren <= 0 || urenForm.uren > boekbaarMaximum) {
      toast.error(`Voor deze dag kun je nog maximaal ${boekbaarMaximum} uur indienen. Was het meer, laat dan eerst de planning aanpassen.`);
      return;
    }
    const planned = calcDefaultUren(modalItem.starttijd, modalItem.eindtijd);
    const diff = Math.abs(urenForm.uren - planned);
    // Overwerk = dagtotaal over ALLE projecten op deze dag boven de 8u-norm.
    // Los van afwijking t.o.v. de planning op dit ene project.
    const dagTotaalAnders = [...existingBoekingen.entries()]
      .filter(([key, b]) => key.startsWith(`${modalItem.datum}|`) && b.id !== editingBoekingId)
      .reduce((s, [, b]) => s + b.uren, 0);
    const dagTotaal = dagTotaalAnders + urenForm.uren;
    const isOverwerk = dagTotaal > 8;
    const needsToelichting = diff > 0.5 || isOverwerk;
    if (needsToelichting && urenForm.toelichting.trim().length < 3) {
      toast.error(isOverwerk
        ? "Vul een toelichting in bij overwerk."
        : "Vul kort in waarom de uren afwijken van de planning.");
      return;
    }
    const beschrijving = diff > 0.5
      ? `${urenForm.werkzaamheden} — afwijking ${urenForm.uren - planned > 0 ? '+' : ''}${(urenForm.uren - planned).toFixed(1)}u: ${urenForm.toelichting.trim()}`
      : isOverwerk
        ? `${urenForm.werkzaamheden} — overwerk +${(dagTotaal - 8).toFixed(1)}u boven 8u-norm: ${urenForm.toelichting.trim()}`
        : urenForm.werkzaamheden;

    // EDIT modus: bestaande boeking updaten
    if (editingBoekingId) {
      // Voor manager: ook goedgekeurde boekingen mogen worden aangepast.
      // We zetten dan approved_by terug naar null en de status naar 'ingediend'
      // (manager kan daarna desgewenst opnieuw goedkeuren).
      const wasGoedgekeurd = editingBoekingStatus === "goedgekeurd";
      const updatePayload: TablesUpdate<"uren_boekingen"> = {
        uren: urenForm.uren,
        type: urenForm.werkzaamheden,
        beschrijving,
      };
      if (isManager && wasGoedgekeurd) {
        updatePayload.status = submitDirect ? "goedgekeurd" : "ingediend";
        if (!submitDirect) updatePayload.approved_by = null;
      } else {
        updatePayload.status = submitDirect ? "ingediend" : "concept";
      }
      const { error: updErr } = await supabase
        .from("uren_boekingen")
        .update(updatePayload)
        .eq("id", editingBoekingId);
      if (updErr) {
        toast.error(foutTekst(updErr, "De uren zijn niet gewijzigd. Probeer het opnieuw."));
        return;
      }
      toast.success(submitDirect ? "Uren gewijzigd en opnieuw ingediend" : "Uren gewijzigd");
      setShowUrenModal(false);
      setEditingBoekingId(null);
      setEditingBoekingStatus(null);
      fetchPlanning();
      return;
    }

    // NIEUW: Stap 1: altijd eerst als concept inserten (RLS staat alleen 'concept' toe bij insert)
    const { data: inserted, error: insertErr } = await supabase
      .from("uren_boekingen")
      .insert({
        medewerker_id: queryProfileId,
        project_id: modalItem.project_id,
        datum: modalItem.datum,
        uren: urenForm.uren,
        type: urenForm.werkzaamheden,
        beschrijving,
        status: "concept",
      })
      .select("id")
      .single();
    if (insertErr || !inserted) {
      toast.error(foutTekst(insertErr, "De uren zijn niet opgeslagen. Probeer het opnieuw."));
      return;
    }
    // Stap 2: bij direct indienen status updaten naar 'ingediend'
    if (submitDirect) {
      const { error: updErr } = await supabase
        .from("uren_boekingen")
        .update({ status: "ingediend" })
        .eq("id", inserted.id);
      if (updErr) {
        toast.error("De uren staan als concept opgeslagen, maar zijn niet ingediend. Open de boeking en dien ze opnieuw in.");
        console.error("[Werkboek]", updErr);
        setShowUrenModal(false);
        fetchPlanning();
        return;
      }
    }
    toast.success(submitDirect ? "Uren ingediend" : "Uren opgeslagen als concept");
    setShowUrenModal(false);
    fetchPlanning();
  };

  const statusConfig: Record<string, { bg: string; text: string; label: string }> = {
    concept: { bg: "var(--bg-surface-2)", text: "var(--text-muted)", label: "Nog niet ingediend" },
    ingediend: { bg: "var(--warn-light)", text: "var(--warn-text)", label: "Wacht op goedkeuring" },
    goedgekeurd: { bg: "var(--accent-light)", text: "var(--accent)", label: "Goedgekeurd" },
    afgekeurd: { bg: "var(--danger-light)", text: "var(--danger)", label: "Afgekeurd" },
  };

  const vandaagInWeek = weekDates.some(d => format(d, "yyyy-MM-dd") === today);
  const vandaagItems = items.filter(it => it.datum === today);
  const vandaagBeschikbaarheid = getBeschikbaarheidForDate(today);
  // Blokkade voor onboarding accounts
  if (profileData?.account_status === 'onboarding') {
    return (
      <PageShell>
        <header className="sticky top-0 z-30 mobile-safe-header" style={{ background: "color-mix(in srgb, var(--bg-surface) 97%, transparent)", backdropFilter: "blur(12px)", borderBottom: "1px solid var(--planning-border-soft)" }}>
          <div className="px-4 py-3 flex items-center gap-2.5">
            <HeaderLogo />
            <span className="text-base font-bold tracking-tight" style={{ color: "var(--text-primary)" }}>Planning</span>
          </div>
        </header>
        <div style={{ padding: "48px 20px", textAlign: "center" }}>
          <div style={{ fontSize: 40, marginBottom: 16 }}>⏳</div>
          <h2 className="text-lg font-bold" style={{ color: "var(--text-primary)", marginBottom: 8 }}>Account nog niet actief</h2>
          <p className="text-sm" style={{ color: "var(--text-muted)", lineHeight: 1.6, marginBottom: 20 }}>
            Je ziet je planning zodra een manager je account heeft goedgekeurd.
          </p>
          <button
            onClick={() => navigate("/onboarding-welkom")}
            className="px-5 py-2.5 rounded-xl text-sm font-semibold"
            style={{ background: "var(--accent)", color: "var(--on-accent)", border: "none", cursor: "pointer" }}
          >
            Profiel afronden
          </button>
        </div>
      </PageShell>
    );
  }

  return (
    <PageShell>
      <div style={{ background: 'var(--app-navy)', minHeight: '100dvh', paddingBottom: "calc(env(safe-area-inset-bottom, 34px) + 120px)" }}>
        <MobileHeader initials={profileData?.full_name?.charAt(0)?.toUpperCase() || 'U'} />

        <PullToRefresh onRefresh={async () => { await fetchPlanning(); }}>
          <MonteurSwitcher />
          {onderaannemerZonderMonteurs && (
            <div style={{ margin: "0 20px 16px", padding: 16, borderRadius: 14, background: "var(--bg-surface)", border: "1px solid var(--planning-border-soft)" }}>
              <EmptyState
                icoon="👥"
                titel="Nog geen monteurs gekoppeld"
                subtitel="Zodra een manager monteurs aan je account koppelt, zie je hier hun planning."
              />
            </div>
          )}
          <main style={{ padding: '24px 20px' }}>
            {/* ── WEEK HEADER ── */}
            <div style={{
              display: 'flex',
              alignItems: 'flex-start',
              justifyContent: 'space-between',
              marginBottom: 16,
            }}>
              <div>
                <p style={{
                  fontSize: 10, fontWeight: 700,
                  fontFamily: 'Hanken Grotesk',
                  textTransform: 'uppercase',
                  letterSpacing: '0.2em',
                  color: 'var(--accent)', marginBottom: 4,
                }}>
                  {isOnderaannemer && activeLid && !activeLid.is_self ? `Planning · ${activeLid.full_name}` : 'Jouw planning'}
                </p>
                <h2 style={{
                  fontFamily: 'Hanken Grotesk',
                  fontWeight: 800, fontSize: 28,
                  color: 'var(--text-primary)', lineHeight: 1,
                  letterSpacing: '-0.5px',
                  marginBottom: 5,
                }}>
                  Week {weekNumber}
                </h2>
                <p style={{
                  fontSize: 12, color: 'var(--text-muted)',
                  fontFamily: 'Hanken Grotesk',
                }}>
                  {format(weekStart, 'EEE d MMM', { locale: nl })}
                  {' — '}
                  {format(addDays(weekStart, 4), 'EEE d MMM', { locale: nl })}
                </p>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  onClick={() => setWeekStart(w => addWeeks(w, -1))}
                  style={{
                    width: 40, height: 40,
                    borderRadius: 12,
                    background: 'var(--bg-surface-2)',
                    border: '1px solid var(--planning-border-soft)',
                    color: 'var(--text-primary)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                  }}>
                  <span
                    className="material-symbols-outlined"
                    style={{ fontSize: 20, fontVariationSettings: "'wght' 300" }}>
                    chevron_left
                  </span>
                </button>
                <button
                  onClick={() => setWeekStart(w => addWeeks(w, 1))}
                  style={{
                    width: 40, height: 40,
                    borderRadius: 12,
                    background: 'var(--bg-surface-2)',
                    border: '1px solid var(--planning-border-soft)',
                    color: 'var(--text-primary)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                  }}>
                  <span
                    className="material-symbols-outlined"
                    style={{ fontSize: 20, fontVariationSettings: "'wght' 300" }}>
                    chevron_right
                  </span>
                </button>
              </div>
            </div>

            {/* ── WEEK PROGRESS STRIP ── */}
            <div style={{
              display: 'flex', gap: 5,
              marginBottom: 28,
            }}>
              {Array.from({ length: 5 }, (_, i) => addDays(weekStart, i)).map((day, i) => {
                const ds = format(day, 'yyyy-MM-dd');
                const isToday = ds === today;
                const hasItems = items.some(it => it.datum === ds);
                const barColor =
                  isToday ? 'var(--accent)'
                  : hasItems ? 'var(--warn-text)'
                  : 'var(--planning-border-soft)';
                return (
                  <div key={i} style={{ flex: 1 }}>
                    <div style={{
                      height: 3, borderRadius: 2,
                      background: isToday
                        ? `linear-gradient(90deg, var(--accent) 50%, var(--planning-border-soft) 50%)`
                        : barColor,
                      marginBottom: 6,
                    }} />
                    <div style={{
                      fontSize: 9.5,
                      fontFamily: 'Hanken Grotesk',
                      fontWeight: isToday ? 700 : 400,
                      color: isToday ? 'var(--accent)' : '#54617A',
                      letterSpacing: '0.5px',
                      textTransform: 'uppercase',
                    }}>
                      {['MA','DI','WO','DO','VR'][i]}
                      {' '}{format(day, 'd')}
                    </div>
                  </div>
                );
              })}
            </div>

            {vandaagInWeek && !loading && (
              <section style={{
                background: 'var(--bg-surface)',
                border: '1px solid var(--planning-border-soft)',
                borderRadius: 18,
                padding: 16,
                marginBottom: 24,
                boxShadow: '0 8px 24px rgba(18,28,42,0.06)',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 12 }}>
                  <div>
                    <p style={{
                      fontSize: 10,
                      fontWeight: 800,
                      fontFamily: 'Hanken Grotesk',
                      textTransform: 'uppercase',
                      letterSpacing: '0.16em',
                      color: 'var(--accent)',
                      marginBottom: 3,
                    }}>
                      Vandaag
                    </p>
                    <h3 style={{ fontFamily: 'Hanken Grotesk', fontSize: 18, fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                      {format(new Date(), 'EEEE d MMMM', { locale: nl })}
                    </h3>
                  </div>
                  <span className="material-symbols-outlined" style={{ fontSize: 22, color: 'var(--accent)' }}>
                    bolt
                  </span>
                </div>

                {vandaagBeschikbaarheid && (
                  <div style={{
                    padding: '12px 14px',
                    borderRadius: 14,
                    background: 'var(--warn-light)',
                    border: '1px solid var(--warn-border)',
                    color: 'var(--warn-text)',
                    fontSize: 13,
                    fontWeight: 700,
                    fontFamily: 'Hanken Grotesk',
                  }}>
                    Vandaag sta je als {vandaagBeschikbaarheid.type === 'vakantie' ? 'vakantie' : 'afwezig'} geregistreerd.
                  </div>
                )}

                {!vandaagBeschikbaarheid && vandaagItems.length === 0 && (
                  <div style={{
                    padding: '12px 14px',
                    borderRadius: 14,
                    background: 'var(--bg-surface-2)',
                    border: '1px solid var(--planning-border-soft)',
                    color: 'var(--text-muted)',
                    fontSize: 13,
                    fontWeight: 600,
                    fontFamily: 'Hanken Grotesk',
                  }}>
                    Geen werk gepland voor vandaag.
                  </div>
                )}

                {!vandaagBeschikbaarheid && vandaagItems.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {vandaagItems.map((item) => {
                      const boeking = existingBoekingen.get(`${today}|${item.project_id}`);
                      const adres = volledigAdres({
                        straat: item.project_straat,
                        postcode: item.project_postcode,
                        stad: item.project_stad,
                        adres: item.project_adres,
                      });
                      const magUrenBoeken = magGeplandeDagBoeken(item.datum, today) && (!boeking || isManager || boeking.status !== 'goedgekeurd');
                      return (
                        <div key={item.id} style={{
                          padding: 12,
                          borderRadius: 14,
                          background: 'var(--bg-surface-2)',
                          border: '1px solid var(--planning-border-soft)',
                        }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, marginBottom: 10 }}>
                            <div style={{ minWidth: 0 }}>
                              <p style={{ fontSize: 15, fontWeight: 800, color: 'var(--text-primary)', fontFamily: 'Hanken Grotesk', margin: 0 }}>
                                {item.project_naam}
                              </p>
                              <UitleenInfo werklocatie={item.werklocatie} contactpersoon={item.contactpersoon} telefoon={item.contact_telefoon} />
                              <p style={{ fontSize: 12, color: 'var(--text-muted)', fontFamily: 'Hanken Grotesk', marginTop: 2 }}>
                                {item.starttijd}-{item.eindtijd}{item.project_stad ? ` - ${item.project_stad}` : ''}
                              </p>
                            </div>
                            {boeking && (
                              <span style={{
                                alignSelf: 'flex-start',
                                padding: '4px 8px',
                                borderRadius: 9999,
                                background: boeking.status === 'goedgekeurd' ? 'var(--accent-light)' : boeking.status === 'afgekeurd' ? 'var(--danger-light)' : 'var(--warn-light)',
                                border: boeking.status === 'goedgekeurd' ? '1px solid var(--accent-border)' : boeking.status === 'afgekeurd' ? '1px solid var(--danger-border)' : '1px solid var(--warn-border)',
                                color: boeking.status === 'goedgekeurd' ? 'var(--accent)' : boeking.status === 'afgekeurd' ? 'var(--danger)' : 'var(--warn-text)',
                                fontSize: 10,
                                fontWeight: 800,
                                textTransform: 'uppercase',
                                whiteSpace: 'nowrap',
                              }}>
                                {boeking.uren}u
                              </span>
                            )}
                          </div>
                          <div style={{ display: 'grid', gridTemplateColumns: adres ? '1fr 1fr' : '1fr', gap: 8 }}>
                            {adres && (
                              <button
                                onClick={() => openNavigatie(adres)}
                                style={{
                                  minHeight: 42,
                                  borderRadius: 12,
                                  border: '1px solid var(--accent-border)',
                                  background: 'var(--accent-light)',
                                  color: 'var(--accent)',
                                  fontSize: 13,
                                  fontWeight: 800,
                                  fontFamily: 'Hanken Grotesk',
                                }}
                              >
                                Navigeer
                              </button>
                            )}
                            <button
                              onClick={() => boeking ? openUrenModal(item, boeking) : openUrenModal(item)}
                              disabled={!magUrenBoeken}
                              style={{
                                minHeight: 42,
                                borderRadius: 12,
                                border: magUrenBoeken ? 'none' : '1px solid var(--planning-border-soft)',
                                background: magUrenBoeken ? 'var(--accent)' : 'var(--bg-surface)',
                                color: magUrenBoeken ? 'var(--on-accent)' : 'var(--text-muted)',
                                fontSize: 13,
                                fontWeight: 800,
                                fontFamily: 'Hanken Grotesk',
                                opacity: magUrenBoeken ? 1 : 0.7,
                              }}
                            >
                              {boeking ? 'Uren aanpassen' : 'Uren boeken'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {/* LOADING */}
            {loading && (
              <div style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)', fontFamily: 'Hanken Grotesk' }}>Planning laden…</div>
            )}

            {/* PLANNING LIST */}
            {!loading && (
              <div style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 0,
              }}>
                {Array.from({ length: 5 }, (_, i) => addDays(weekStart, i)).map((day, i) => {
                  const dateStr = format(day, 'yyyy-MM-dd');
                  const isToday = dateStr === today;
                  const dayItems = items.filter(it => it.datum === dateStr);
                  const beschItem = getBeschikbaarheidForDate(dateStr);
                  const DOW = ['MA','DI','WO','DO','VR'][i];
                  const isEmpty = !beschItem && dayItems.length === 0;

                  return (
                    <div key={dateStr} style={{
                      display: 'flex',
                      gap: 12,
                      paddingBottom: 16,
                    }}>
                      {/* LEFT RAIL */}
                      <div style={{
                        width: 44,
                        flexShrink: 0,
                        paddingTop: 2,
                      }}>
                        <div style={{
                          fontSize: 10,
                          letterSpacing: '0.8px',
                          fontWeight: 600,
                          fontFamily: 'Hanken Grotesk',
                          textTransform: 'uppercase',
                          color: isToday ? 'var(--accent)' : '#54617A',
                          marginBottom: 2,
                        }}>
                          {DOW}
                        </div>
                        <div style={{
                          fontFamily: 'Hanken Grotesk',
                          fontSize: 26,
                          fontWeight: 700,
                          color: isToday ? 'var(--accent)' : 'var(--text-primary)',
                          lineHeight: 1,
                          letterSpacing: '-0.5px',
                        }}>
                          {format(day, 'd')}
                        </div>
                        {isToday && (
                          <span
                            className="material-symbols-outlined"
                            style={{
                              fontSize: 8,
                              color: 'var(--accent)',
                              marginTop: 4,
                              display: 'block',
                              fontVariationSettings: "'FILL' 1",
                            }}>
                            radio_button_checked
                          </span>
                        )}
                      </div>

                      {/* RIGHT CARD */}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        {/* Absent */}
                        {beschItem && (
                          <div style={{
                            borderRadius: 12,
                            border: '1px solid var(--planning-border-soft)',
                            background: 'var(--bg-surface-2)',
                            padding: '14px 16px',
                            display: 'flex',
                            alignItems: 'center',
                            gap: 10,
                            opacity: 0.5,
                          }}>
                            <span
                              className="material-symbols-outlined"
                              style={{
                                fontSize: 20,
                                color: 'var(--text-muted)',
                                fontVariationSettings: "'wght' 300",
                              }}>
                              beach_access
                            </span>
                            <span style={{
                              fontSize: 13,
                              color: 'var(--text-muted)',
                              fontFamily: 'Hanken Grotesk',
                              fontStyle: 'italic',
                            }}>
                              {beschItem.type === 'vakantie' ? 'Vakantie' : 'Afwezig'}
                            </span>
                          </div>
                        )}

                        {/* No planning */}
                        {isEmpty && (
                          <div style={{
                            borderRadius: 12,
                            border: '1px dashed var(--planning-border-soft)',
                            padding: '14px 16px',
                            display: 'flex',
                            alignItems: 'center',
                            gap: 10,
                            opacity: 0.4,
                          }}>
                            <span
                              className="material-symbols-outlined"
                              style={{
                                fontSize: 18,
                                color: 'var(--text-muted)',
                                fontVariationSettings: "'wght' 300",
                              }}>
                              event_busy
                            </span>
                            <span style={{
                              fontSize: 12,
                              color: 'var(--text-muted)',
                              fontFamily: 'Hanken Grotesk',
                            }}>
                              Geen werk gepland
                            </span>
                          </div>
                        )}

                        {/* Project cards */}
                        {!beschItem && dayItems.length > 0 && (
                          <div style={{
                            borderRadius: 12,
                            border: `1px solid ${isToday ? 'color-mix(in srgb, var(--accent) 25%, transparent)' : 'var(--planning-border-soft)'}`,
                            background: 'var(--bg-surface-2)',
                            overflow: 'hidden',
                            boxShadow: isToday ? 'inset 3px 0 0 var(--accent)' : 'none',
                          }}>
                            {dayItems.map((item, idx) => {
                              const boeking = existingBoekingen.get(`${dateStr}|${item.project_id}`);
                              const isGeboekt = !!boeking;
                              const isLast = idx === dayItems.length - 1;
                              const adres = volledigAdres({
                                straat: item.project_straat,
                                postcode: item.project_postcode,
                                stad: item.project_stad,
                                adres: item.project_adres,
                              });

                              const dagBoekbaar = magGeplandeDagBoeken(item.datum, today);
                              const isBewerkbaar = !!boeking && dagBoekbaar && (isManager || boeking.status !== "goedgekeurd");
                              const klikbaar = dagBoekbaar && (!isGeboekt || isBewerkbaar);
                              // Kleurschema per status van de boeking
                              const boekingKleur = !isGeboekt ? null : (
                                boeking!.status === "goedgekeurd" ? { bg: "var(--accent-light)", border: "color-mix(in srgb, var(--accent) 25%, transparent)", fg: "var(--accent)", icon: "check_circle", fill: true } :
                                boeking!.status === "afgekeurd"   ? { bg: "var(--danger-light)", border: "rgba(255,113,108,0.25)", fg: "var(--danger)", icon: "error", fill: true } :
                                boeking!.status === "ingediend"   ? { bg: "var(--warn-light)",  border: "rgba(254,179,0,0.25)",  fg: "var(--warn-text)", icon: "schedule", fill: false } :
                                                                    { bg: "var(--bg-surface-2)",                border: "var(--planning-border-soft)", fg: "var(--text-muted)", icon: "edit_note", fill: false }
                              );

                              return (
                                <div key={item.id}>
                                  <div
                                    onClick={() => {
                                      if (isBewerkbaar) {
                                        openUrenModal(item, boeking);
                                      } else if (!isGeboekt && dagBoekbaar) {
                                        openUrenModal(item);
                                      }
                                    }}
                                    style={{
                                      padding: '14px 16px',
                                      cursor: klikbaar ? 'pointer' : 'default',
                                      opacity: dagBoekbaar ? 1 : 0.5,
                                    }}>
                                    {/* Top row */}
                                    <div style={{
                                      display: 'flex',
                                      alignItems: 'flex-start',
                                      justifyContent: 'space-between',
                                      gap: 8,
                                      marginBottom: 8,
                                    }}>
                                      <div style={{ flex: 1, minWidth: 0 }}>
                                        {item.activiteit && (
                                          <div style={{
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: 5,
                                            padding: '2px 8px',
                                            borderRadius: 20,
                                            marginBottom: 6,
                                            background: item.activiteit_kleur
                                              ? `${item.activiteit_kleur}22`
                                              : 'var(--accent-light)',
                                            border: `1px solid ${item.activiteit_kleur || 'var(--accent)'}44`,
                                          }}>
                                            <span
                                              className="material-symbols-outlined"
                                              style={{
                                                fontSize: 8,
                                                color: item.activiteit_kleur || 'var(--accent)',
                                                fontVariationSettings: "'FILL' 1",
                                              }}>
                                              fiber_manual_record
                                            </span>
                                            <span style={{
                                              fontSize: 10,
                                              fontWeight: 600,
                                              fontFamily: 'Hanken Grotesk',
                                              color: item.activiteit_kleur || 'var(--accent)',
                                            }}>
                                              {item.activiteit}
                                            </span>
                                          </div>
                                        )}
                                        <div style={{
                                          fontSize: 15,
                                          fontWeight: 700,
                                          fontFamily: 'Hanken Grotesk',
                                          color: 'var(--text-primary)',
                                          marginBottom: 2,
                                          overflow: 'hidden',
                                          textOverflow: 'ellipsis',
                                          whiteSpace: 'nowrap',
                                        }}>
                                          {item.project_naam}
                                        </div>
                                        <div style={{
                                          fontSize: 11,
                                          color: 'var(--text-muted)',
                                          fontFamily: 'Hanken Grotesk',
                                        }}>
                                          #{item.project_nummer}
                                        </div>
                                        <UitleenInfo werklocatie={item.werklocatie} contactpersoon={item.contactpersoon} telefoon={item.contact_telefoon} />
                                      </div>

                                      {/* Status */}
                                      {isGeboekt && boekingKleur ? (() => {
                                        const tooltip =
                                          boeking!.status === "goedgekeurd"
                                            ? (isManager
                                                ? "Goedgekeurd. Als manager kun je deze boeking nog corrigeren. De status wordt dan weer 'Wacht op goedkeuring'."
                                                : "Goedgekeurd. Wijzigen kan niet meer. Klopt er iets niet, vraag dan een manager om de goedkeuring terug te zetten.")
                                            : boeking!.status === "ingediend"
                                              ? "Ingediend, wacht op goedkeuring. Tik om te wijzigen. Daarna sla je op als concept of dien je opnieuw in."
                                              : boeking!.status === "afgekeurd"
                                                ? "Afgekeurd. Tik om de uren aan te passen en opnieuw in te dienen."
                                                : "Concept, nog niet ingediend. Tik om te wijzigen of in te dienen.";
                                        const hint = isBewerkbaar ? "Aanpasbaar" : "Vergrendeld";
                                        return (
                                        <div style={{
                                          display: 'flex',
                                          alignItems: 'center',
                                          gap: 6,
                                          flexShrink: 0,
                                        }}>
                                          <div
                                            title={tooltip}
                                            aria-label={tooltip}
                                            style={{
                                              display: 'flex',
                                              alignItems: 'center',
                                              gap: 4,
                                              padding: '4px 10px',
                                              borderRadius: 9999,
                                              background: boekingKleur.bg,
                                              border: `1px solid ${boekingKleur.border}`,
                                              cursor: isBewerkbaar ? 'pointer' : 'help',
                                            }}>
                                            <span
                                              className="material-symbols-outlined"
                                              style={{
                                                fontSize: 13,
                                                color: boekingKleur.fg,
                                                fontVariationSettings: boekingKleur.fill ? "'FILL' 1" : "'wght' 400",
                                              }}>
                                              {boekingKleur.icon}
                                            </span>
                                            <span style={{
                                              fontSize: 11,
                                              fontWeight: 700,
                                              fontFamily: 'Hanken Grotesk',
                                              color: boekingKleur.fg,
                                            }}>
                                              {boeking!.uren}u
                                            </span>
                                            <span
                                              className="material-symbols-outlined"
                                              style={{
                                                fontSize: 11,
                                                color: boekingKleur.fg,
                                                opacity: 0.75,
                                                marginLeft: 2,
                                                fontVariationSettings: "'wght' 400",
                                              }}>
                                              {isBewerkbaar ? "edit" : "lock"}
                                            </span>
                                          </div>
                                          <span style={{
                                            fontSize: 10,
                                            fontWeight: 700,
                                            fontFamily: 'Hanken Grotesk',
                                            color: boekingKleur.fg,
                                            opacity: 0.7,
                                            textTransform: 'uppercase',
                                            letterSpacing: '0.06em',
                                            whiteSpace: 'nowrap',
                                          }}>
                                            {hint}
                                          </span>
                                        </div>
                                        );
                                      })() : dagBoekbaar ? (
                                        <div style={{
                                          display: 'flex',
                                          alignItems: 'center',
                                          gap: 4,
                                          padding: '4px 10px',
                                          borderRadius: 9999,
                                          background: isToday ? 'var(--warn-text)' : 'var(--warn-light)',
                                          border: isToday ? 'none' : '1px solid rgba(254,179,0,0.25)',
                                          flexShrink: 0,
                                        }}>
                                          <span
                                            className="material-symbols-outlined"
                                            style={{
                                              fontSize: 13,
                                              color: isToday ? '#523700' : 'var(--warn-text)',
                                              fontVariationSettings: "'wght' 300",
                                            }}>
                                            pending
                                          </span>
                                          <span style={{
                                            fontSize: 11,
                                            fontWeight: 700,
                                            fontFamily: 'Hanken Grotesk',
                                            color: isToday ? '#523700' : 'var(--warn-text)',
                                          }}>
                                            Boeken
                                          </span>
                                        </div>
                                      ) : (
                                        <div style={{
                                          display: 'flex',
                                          alignItems: 'center',
                                          gap: 4,
                                          padding: '4px 10px',
                                          borderRadius: 9999,
                                          background: 'var(--bg-surface-2)',
                                          border: '1px solid var(--planning-border-soft)',
                                          flexShrink: 0,
                                        }}>
                                          <span
                                            className="material-symbols-outlined"
                                            style={{
                                              fontSize: 13,
                                              color: 'var(--text-muted)',
                                              fontVariationSettings: "'wght' 300",
                                            }}>
                                            lock
                                          </span>
                                          <span style={{
                                            fontSize: 11,
                                            fontWeight: 700,
                                            fontFamily: 'Hanken Grotesk',
                                            color: 'var(--text-muted)',
                                          }}>
                                            Vanaf de geplande dag
                                          </span>
                                        </div>
                                      )}
                                    </div>

                                    {/* Meta */}
                                    <div style={{
                                      display: 'grid',
                                      gridTemplateColumns: '1fr 1fr',
                                      gap: '5px 12px',
                                      marginBottom:
                                        (item.notitie ||
                                         item.week_opmerking ||
                                         (item.collega_ids?.length ?? 0) > 0 ||
                                         adres)
                                          ? 10 : 0,
                                    }}>
                                      <div style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 5,
                                      }}>
                                        <span
                                          className="material-symbols-outlined"
                                          style={{
                                            fontSize: 14,
                                            color: '#54617A',
                                            fontVariationSettings: "'wght' 300",
                                          }}>
                                          schedule
                                        </span>
                                        <span style={{
                                          fontSize: 12,
                                          color: 'var(--text-muted)',
                                          fontFamily: 'Hanken Grotesk',
                                        }}>
                                          {item.starttijd}–{item.eindtijd}
                                        </span>
                                      </div>
                                      {item.project_stad && (
                                        <div style={{
                                          display: 'flex',
                                          alignItems: 'center',
                                          gap: 5,
                                        }}>
                                          <span
                                            className="material-symbols-outlined"
                                            style={{
                                              fontSize: 14,
                                              color: '#54617A',
                                              fontVariationSettings: "'wght' 300",
                                            }}>
                                            location_on
                                          </span>
                                          <span style={{
                                            fontSize: 12,
                                            color: 'var(--text-muted)',
                                            fontFamily: 'Hanken Grotesk',
                                            overflow: 'hidden',
                                            textOverflow: 'ellipsis',
                                            whiteSpace: 'nowrap',
                                          }}>
                                            {item.project_stad}
                                          </span>
                                        </div>
                                      )}
                                    </div>

                                    {/* Colleagues */}
                                    {(item.collega_ids?.length ?? 0) > 0 && (
                                      <div style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 6,
                                        marginBottom: 8,
                                      }}>
                                        <span
                                          className="material-symbols-outlined"
                                          style={{
                                            fontSize: 14,
                                            color: '#54617A',
                                            fontVariationSettings: "'wght' 300",
                                          }}>
                                          group
                                        </span>
                                        <span style={{
                                          fontSize: 11,
                                          color: 'var(--text-muted)',
                                          fontFamily: 'Hanken Grotesk',
                                        }}>
                                          {item.collega_ids!
                                            .map(id => (collegaMap.get(id) || 'Collega').split(' ')[0])
                                            .join(', ')}
                                        </span>
                                      </div>
                                    )}

                                    {/* Note */}
                                    {item.notitie && (
                                      <div style={{
                                        display: 'flex',
                                        alignItems: 'flex-start',
                                        gap: 6,
                                        padding: '7px 10px',
                                        borderRadius: 8,
                                        background: 'rgba(254,179,0,0.06)',
                                        border: '1px solid rgba(254,179,0,0.15)',
                                        marginBottom: 6,
                                      }}>
                                        <span
                                          className="material-symbols-outlined"
                                          style={{
                                            fontSize: 14,
                                            color: 'var(--warn-text)',
                                            fontVariationSettings: "'wght' 300",
                                            flexShrink: 0,
                                            marginTop: 1,
                                          }}>
                                          info
                                        </span>
                                        <span style={{
                                          fontSize: 11,
                                          color: 'var(--warn-text)',
                                          fontFamily: 'Hanken Grotesk',
                                          lineHeight: 1.4,
                                        }}>
                                          {item.notitie}
                                        </span>
                                      </div>
                                    )}

                                    {/* Week remark */}
                                    {item.week_opmerking && (
                                      <div style={{
                                        display: 'flex',
                                        alignItems: 'flex-start',
                                        gap: 6,
                                        padding: '7px 10px',
                                        borderRadius: 8,
                                        background: 'rgba(254,179,0,0.06)',
                                        border: '1px solid rgba(254,179,0,0.15)',
                                        marginBottom: 6,
                                      }}>
                                        <span
                                          className="material-symbols-outlined"
                                          style={{
                                            fontSize: 14,
                                            color: 'var(--warn-text)',
                                            fontVariationSettings: "'wght' 300",
                                            flexShrink: 0,
                                            marginTop: 1,
                                          }}>
                                          info
                                        </span>
                                        <span style={{
                                          fontSize: 11,
                                          color: 'var(--warn-text)',
                                          fontFamily: 'Hanken Grotesk',
                                          lineHeight: 1.4,
                                        }}>
                                          {item.week_opmerking}
                                        </span>
                                      </div>
                                    )}

                                    {/* Navigate */}
                                    {adres && (
                                      <button
                                        onClick={e => {
                                          e.stopPropagation();
                                          openNavigatie(adres);
                                        }}
                                        style={{
                                          marginTop: 4,
                                          width: '100%',
                                          padding: '9px 12px',
                                          borderRadius: 10,
                                          background: 'var(--accent-light)',
                                          border: '1px solid var(--accent-light)',
                                          color: 'var(--accent)',
                                          fontSize: 12,
                                          fontWeight: 600,
                                          fontFamily: 'Hanken Grotesk',
                                          display: 'flex',
                                          alignItems: 'center',
                                          justifyContent: 'center',
                                          gap: 6,
                                          cursor: 'pointer',
                                        }}>
                                        <span
                                          className="material-symbols-outlined"
                                          style={{
                                            fontSize: 16,
                                            fontVariationSettings: "'wght' 300",
                                          }}>
                                          near_me
                                        </span>
                                        Navigeer
                                      </button>
                                    )}
                                  </div>
                                  {!isLast && (
                                    <div style={{
                                      height: 1,
                                      background: 'var(--border)',
                                      margin: '0 16px',
                                    }} />
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}

                {/* Empty full week */}
                {items.length === 0 && beschikbaarheid.length === 0 && !loading && (
                  <div style={{
                    textAlign: 'center',
                    padding: '48px 20px',
                  }}>
                    <span
                      className="material-symbols-outlined"
                      style={{
                        fontSize: 48,
                        color: 'var(--text-muted)',
                        marginBottom: 12,
                        display: 'block',
                        fontVariationSettings: "'wght' 300",
                      }}>
                      calendar_today
                    </span>
                    <p style={{
                      fontSize: 15,
                      fontWeight: 700,
                      fontFamily: 'Hanken Grotesk',
                      color: 'var(--text-primary)',
                      marginBottom: 6,
                    }}>
                      Geen bevestigde planning
                    </p>
                    <p style={{
                      fontSize: 13,
                      color: 'var(--text-muted)',
                      fontFamily: 'Hanken Grotesk',
                      lineHeight: 1.6,
                    }}>
                      Voor deze week is nog geen planning gepubliceerd.
                    </p>
                  </div>
                )}
              </div>
            )}
          </main>
        </PullToRefresh>

        <BottomNav badges={badges} />

        {/* UREN MODAL */}
        {showUrenModal && modalItem && (
          <div
            style={{
              position: 'fixed', inset: 0,
              zIndex: 100,
              display: 'flex',
              alignItems: 'flex-end',
              justifyContent: 'center',
              background: 'rgba(0,0,0,0.6)',
              backdropFilter: 'blur(6px)',
            }}
            onClick={() => setShowUrenModal(false)}>
            <div
              onClick={e => e.stopPropagation()}
              style={{
                width: '100%',
                maxWidth: 480,
                background: 'var(--bg-surface)',
                backdropFilter: 'blur(24px)',
                borderRadius: '32px 32px 0 0',
                borderTop: '1px solid var(--planning-border-soft)',
                maxHeight: maxModalHeight,
                display: 'flex',
                flexDirection: 'column',
                transform: keyboardOffset ? `translateY(-${keyboardOffset}px)` : undefined,
                transition: 'transform 0.2s ease-out',
                willChange: 'transform',
              }}>
              {/* Sticky top: handle + titel + sluit (altijd zichtbaar, blijft niet weg-scrollen) */}
              <div style={{
                flexShrink: 0,
                background: 'var(--bg-surface)',
                borderTopLeftRadius: 32,
                borderTopRightRadius: 32,
                borderBottom: '1px solid var(--planning-border-soft)',
              }}>
                {/* Handle */}
                <div style={{
                  display: 'flex',
                  justifyContent: 'center',
                  padding: '10px 0 6px',
                }}>
                  <div style={{
                    width: 48, height: 4,
                    borderRadius: 9999,
                    background: 'color-mix(in srgb, var(--bg-surface) 80%, transparent)',
                  }} />
                </div>

                {/* Header rij */}
                <div style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  justifyContent: 'space-between',
                  gap: 12,
                  padding: '6px 20px 14px',
                }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <h2 style={{
                      fontFamily: 'Hanken Grotesk',
                      fontWeight: 800,
                      fontSize: 20,
                      color: 'var(--text-primary)',
                      lineHeight: 1.15,
                      marginBottom: 4,
                    }}>
                      {editingBoekingId ? "Uren aanpassen" : "Uren boeken"}
                    </h2>
                    <p style={{
                      fontSize: 12,
                      color: 'var(--text-muted)',
                      fontFamily: 'Hanken Grotesk',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}>
                      {format(
                        new Date(modalItem.datum + 'T12:00:00'),
                        'EEE d MMM',
                        { locale: nl }
                      )}
                      {' · '}
                      {modalItem.starttijd}–{modalItem.eindtijd}
                      {editingBoekingStatus && (
                        <>
                          {' · '}
                          <span style={{
                            display: 'inline-block',
                            padding: '2px 8px',
                            borderRadius: 9999,
                            fontSize: 10,
                            fontWeight: 700,
                            textTransform: 'uppercase',
                            letterSpacing: '0.08em',
                            verticalAlign: '1px',
                            background:
                              editingBoekingStatus === 'ingediend' ? 'rgba(254,179,0,0.18)'
                              : editingBoekingStatus === 'afgekeurd' ? 'rgba(255,113,108,0.18)'
                              : 'var(--planning-border-soft)',
                            color:
                              editingBoekingStatus === 'ingediend' ? 'var(--warn-text)'
                              : editingBoekingStatus === 'afgekeurd' ? 'var(--danger)'
                              : 'var(--text-muted)',
                          }}>
                            {editingBoekingStatus}
                          </span>
                        </>
                      )}
                    </p>
                  </div>
                  <button
                    onClick={() => { setShowUrenModal(false); setEditingBoekingId(null); setEditingBoekingStatus(null); }}
                    aria-label="Sluiten"
                    style={{
                      flexShrink: 0,
                      width: 44, height: 44,
                      borderRadius: '50%',
                      background: 'var(--planning-border-soft)',
                      border: '1px solid var(--planning-border-soft)',
                      color: 'var(--text-primary)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                    }}>
                    <span
                      className="material-symbols-outlined"
                      style={{
                        fontSize: 22,
                        fontVariationSettings: "'wght' 400",
                      }}>
                      close
                    </span>
                  </button>
                </div>
              </div>

              {/* Scrollable */}
              <div
                ref={modalScrollRef}
                onScroll={updateScrollHint}
                style={{
                  flex: 1,
                  overflowY: 'auto',
                  WebkitOverflowScrolling: 'touch',
                  overscrollBehavior: 'contain',
                  padding: '16px 24px 0',
                }}>
                {/* Project info */}
                <div style={{
                  padding: '12px 14px',
                  borderRadius: 14,
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--planning-border-soft)',
                  marginBottom: 20,
                }}>
                  <p style={{
                    fontSize: 15,
                    fontWeight: 700,
                    fontFamily: 'Hanken Grotesk',
                    color: 'var(--text-primary)',
                    marginBottom: 4,
                  }}>
                    {modalItem.project_naam}
                  </p>
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                  }}>
                    <span
                      className="material-symbols-outlined"
                      style={{
                        fontSize: 13,
                        color: '#54617A',
                        fontVariationSettings: "'wght' 300",
                      }}>
                      schedule
                    </span>
                    <p style={{
                      fontSize: 12,
                      color: 'var(--text-muted)',
                      fontFamily: 'Hanken Grotesk',
                    }}>
                      {format(
                        new Date(modalItem.datum + 'T12:00:00'),
                        'EEEE d MMMM',
                        { locale: nl }
                      )}
                      {' · '}
                      {modalItem.starttijd}
                      {' – '}
                      {modalItem.eindtijd}
                    </p>
                  </div>
                </div>

                {/* Werkzaamheden */}
                <p style={{
                  fontSize: 10,
                  fontWeight: 700,
                  fontFamily: 'Hanken Grotesk',
                  textTransform: 'uppercase',
                  letterSpacing: '0.15em',
                  color: '#54617A',
                  marginBottom: 10,
                }}>
                  Werkzaamheden
                </p>
                <div style={{
                  display: 'flex',
                  gap: 8,
                  marginBottom: 24,
                  padding: 4,
                  background: 'var(--bg-surface)',
                  borderRadius: 14,
                }}>
                  {['schakelen', 'monteren'].map(w => (
                    <button key={w}
                      onClick={() => setUrenForm(f => ({ ...f, werkzaamheden: w }))}
                      style={{
                        flex: 1,
                        padding: '11px 0',
                        borderRadius: 10,
                        border: 'none',
                        background: urenForm.werkzaamheden === w
                          ? 'linear-gradient(135deg,var(--accent),var(--accent))'
                          : 'transparent',
                        color: urenForm.werkzaamheden === w ? 'var(--accent-dark)' : 'var(--text-muted)',
                        fontFamily: 'Hanken Grotesk',
                        fontWeight: 700,
                        fontSize: 13,
                        textTransform: 'capitalize',
                        cursor: 'pointer',
                        letterSpacing: '0.02em',
                      }}>
                      {w}
                    </button>
                  ))}
                </div>

                {/* Aantal uren */}
                <p style={{
                  fontSize: 10,
                  fontWeight: 700,
                  fontFamily: 'Hanken Grotesk',
                  textTransform: 'uppercase',
                  letterSpacing: '0.15em',
                  color: '#54617A',
                  marginBottom: 12,
                  textAlign: 'center',
                }}>
                  Aantal uren
                </p>
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 28,
                  marginBottom: 14,
                }}>
                  <button
                    onClick={() => setUrenForm(f => ({ ...f, uren: Math.max(0.5, f.uren - 0.5) }))}
                    style={{
                      width: 48, height: 48,
                      borderRadius: '50%',
                      background: 'var(--bg-surface-2)',
                      border: '1px solid rgba(255,113,108,0.25)',
                      color: 'var(--text-primary)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                    }}>
                    <span
                      className="material-symbols-outlined"
                      style={{ fontSize: 22, fontVariationSettings: "'wght' 300" }}>
                      remove
                    </span>
                  </button>
                  <div style={{ textAlign: 'center', minWidth: 88 }}>
                    <div style={{
                      fontFamily: 'Hanken Grotesk',
                      fontWeight: 800,
                      fontSize: 52,
                      color: 'var(--text-primary)',
                      lineHeight: 1,
                      letterSpacing: '-1px',
                    }}>
                      {urenForm.uren}
                    </div>
                    <div style={{
                      fontSize: 10,
                      fontWeight: 700,
                      fontFamily: 'Hanken Grotesk',
                      color: 'var(--accent)',
                      letterSpacing: '0.25em',
                      textTransform: 'uppercase',
                      marginTop: 4,
                    }}>
                      UUR
                    </div>
                  </div>
                  <button
                    aria-label="Meer boekingsuren"
                    disabled={urenForm.uren >= boekbaarMaximum}
                    onClick={() => setUrenForm(f => ({ ...f, uren: Math.min(boekbaarMaximum, f.uren + 0.5) }))}
                    style={{
                      width: 48, height: 48,
                      borderRadius: '50%',
                      background: 'var(--accent-light)',
                      border: '1px solid var(--accent-border)',
                      color: 'var(--accent)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                    }}>
                    <span
                      className="material-symbols-outlined"
                      style={{ fontSize: 22, fontVariationSettings: "'wght' 300" }}>
                      add
                    </span>
                  </button>
                </div>

                {/* Presets */}
                <div style={{
                  display: 'flex',
                  justifyContent: 'center',
                  gap: 6,
                  marginBottom: 20,
                  flexWrap: 'wrap',
                }}>
                  {[4, 6, 8, 9, 10].filter((h) => h <= boekbaarMaximum).map(h => {
                    const active = urenForm.uren === h;
                    return (
                      <button key={h}
                        onClick={() => setUrenForm(f => ({ ...f, uren: h }))}
                        style={{
                          padding: '7px 14px',
                          borderRadius: 9999,
                          border: active
                            ? '1px solid var(--accent-border)'
                            : '1px solid var(--planning-border-soft)',
                          background: active
                            ? 'var(--accent-light)'
                            : 'var(--bg-surface)',
                          color: active ? 'var(--accent)' : 'var(--text-muted)',
                          fontFamily: 'Hanken Grotesk',
                          fontWeight: 700,
                          fontSize: 13,
                          cursor: 'pointer',
                        }}>
                        {h}u
                      </button>
                    );
                  })}
                </div>

                {/* Afwijking / overwerk */}
                <p className="mb-4 text-center text-sm text-muted-foreground">Maximaal {boekbaarMaximum} uur boekbaar · {dagMaximum} uur gepland op deze dag</p>
                {(() => {
                  const planned = calcDefaultUren(modalItem.starttijd, modalItem.eindtijd);
                  const delta = urenForm.uren - planned;
                  const dagTotaalAnders = [...existingBoekingen.entries()]
                    .filter(([key, b]) => key.startsWith(`${modalItem.datum}|`) && b.id !== editingBoekingId)
                    .reduce((s, [, b]) => s + b.uren, 0);
                  const dagTotaal = dagTotaalAnders + urenForm.uren;
                  const isOverwerk = dagTotaal > 8;
                  if (Math.abs(delta) <= 0.5 && !isOverwerk) return null;
                  const isMore = delta > 0;
                  return (
                    <div style={{
                      marginBottom: 16,
                      padding: 14,
                      borderRadius: 14,
                      background: 'var(--warn-light)',
                      border: '1px solid rgba(254,179,0,0.25)',
                    }}>
                      <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        marginBottom: 8,
                      }}>
                        <span
                          className="material-symbols-outlined"
                          style={{
                            fontSize: 18,
                            color: 'var(--warn-text)',
                            fontVariationSettings: "'wght' 300",
                          }}>
                          warning
                        </span>
                        <span style={{
                          fontSize: 12,
                          fontWeight: 700,
                          fontFamily: 'Hanken Grotesk',
                          color: 'var(--warn-text)',
                        }}>
                          {isOverwerk
                            ? `Overwerk: ${(dagTotaal - 8).toFixed(1)} uur boven 8 uur (dagtotaal ${dagTotaal.toFixed(1)} uur)`
                            : `Afwijking: ${isMore ? '+' : ''}${delta.toFixed(1)} uur (gepland ${planned} uur)`}
                        </span>
                      </div>
                      <p style={{
                        fontSize: 11,
                        color: 'var(--text-muted)',
                        fontFamily: 'Hanken Grotesk',
                        marginBottom: 8,
                        lineHeight: 1.4,
                      }}>
                        {isOverwerk
                          ? 'Je boekt meer dan 8 uur op deze dag. Vul een toelichting in om het overwerk in te dienen.'
                          : `Geef een korte toelichting waarom je ${isMore ? 'meer' : 'minder'} uren boekt dan ingepland.`}
                      </p>
                      <textarea
                        value={urenForm.toelichting}
                        onChange={e => setUrenForm(f => ({ ...f, toelichting: e.target.value.slice(0, 300) }))}
                        placeholder={isOverwerk
                          ? 'Bijvoorbeeld: storing, spoedklus moest af'
                          : isMore
                            ? 'Bijvoorbeeld: extra werk uitgevoerd'
                            : 'Bijvoorbeeld: eerder klaar'}
                        rows={2}
                        maxLength={300}
                        style={{
                          width: '100%',
                          padding: 10,
                          borderRadius: 10,
                          background: 'var(--bg-surface)',
                          border: '1px solid rgba(254,179,0,0.25)',
                          color: 'var(--text-primary)',
                          fontFamily: 'Hanken Grotesk',
                          fontSize: 13,
                          resize: 'none',
                          outline: 'none',
                        }}
                      />
                      <div style={{
                        fontSize: 10,
                        color: '#54617A',
                        fontFamily: 'Hanken Grotesk',
                        marginTop: 4,
                        textAlign: 'right',
                      }}>
                        {urenForm.toelichting.length}/300
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* Sticky footer */}
              <div style={{
                flexShrink: 0,
                padding: `14px 24px ${Math.round(footerOffset + 18)}px`,
                borderTop: '1px solid var(--planning-border-soft)',
                background: 'var(--bg-surface)',
                position: 'relative',
              }}>
                {/* Scroll hint — fade + chevron when more content below */}
                <div
                  aria-hidden
                  style={{
                    position: 'absolute',
                    left: 0,
                    right: 0,
                    bottom: '100%',
                    height: 56,
                    pointerEvents: 'none',
                    background: 'linear-gradient(to top, var(--bg-surface), transparent)',
                    opacity: showScrollHint ? 1 : 0,
                    transition: 'opacity 220ms ease',
                  }}
                />
                <button
                  type="button"
                  aria-label="Naar de knop Indienen"
                  onClick={() => {
                    const el = modalScrollRef.current;
                    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
                  }}
                  style={{
                    position: 'absolute',
                    left: '50%',
                    bottom: 'calc(100% + 6px)',
                    transform: 'translateX(-50%)',
                    width: 30,
                    height: 30,
                    borderRadius: 9999,
                    background: 'var(--bg-surface)',
                    border: '1px solid color-mix(in srgb, var(--accent) 35%, transparent)',
                    color: 'var(--accent)',
                    display: showScrollHint ? 'flex' : 'none',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    boxShadow: '0 4px 14px rgba(0,0,0,0.4)',
                    animation: 'planningScrollHintBounce 1.6s ease-in-out infinite',
                    padding: 0,
                  }}>
                  <span
                    className="material-symbols-outlined"
                    style={{ fontSize: 18, fontVariationSettings: "'wght' 400" }}>
                    keyboard_arrow_down
                  </span>
                </button>
                <div style={{ display: 'flex', gap: 10 }}>
                  <button
                    onClick={() => saveUren(false)}
                    style={{
                      flex: 1,
                      height: 52,
                      borderRadius: 14,
                      background: 'transparent',
                      border: '1px solid var(--planning-border-soft)',
                      color: 'var(--text-primary)',
                      fontFamily: 'Hanken Grotesk',
                      fontWeight: 700,
                      fontSize: 13,
                      textTransform: 'uppercase',
                      letterSpacing: '0.08em',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 8,
                    }}>
                    <span
                      className="material-symbols-outlined"
                      style={{ fontSize: 18, fontVariationSettings: "'wght' 300" }}>
                      save
                    </span>
                    Concept
                  </button>
                  <button
                    onClick={() => saveUren(true)}
                    style={{
                      flex: 1,
                      height: 52,
                      borderRadius: 14,
                      background: 'linear-gradient(135deg,var(--accent),var(--accent))',
                      border: 'none',
                      color: 'var(--accent-dark)',
                      fontFamily: 'Hanken Grotesk',
                      fontWeight: 800,
                      fontSize: 13,
                      textTransform: 'uppercase',
                      letterSpacing: '0.08em',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 8,
                      boxShadow: '0 8px 32px var(--accent-border)',
                    }}>
                    <span
                      className="material-symbols-outlined"
                      style={{ fontSize: 18, fontVariationSettings: "'FILL' 1" }}>
                      send
                    </span>
                    Indienen
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </PageShell>
  );
}
