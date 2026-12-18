import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/hooks/useProfile";
import { useActiveMedewerker } from "@/hooks/useActiveMedewerker";
import type { MijnPlanningRegel, BoekingKort } from "@/lib/monteurView";

const DESKTOP_QUERY = "(min-width: 1024px)";

export function useIsDesktop(): boolean {
  const [desktop, setDesktop] = useState(() => typeof window !== "undefined" && window.matchMedia(DESKTOP_QUERY).matches);
  useEffect(() => {
    const mq = window.matchMedia(DESKTOP_QUERY);
    const h = () => setDesktop(mq.matches);
    mq.addEventListener("change", h);
    return () => mq.removeEventListener("change", h);
  }, []);
  return desktop;
}

/** True voor monteurs (geen manager/uitvoerder/wv) op een scherm smaller dan lg. */
export function useMonteurMobiel(): boolean {
  const { isManager, isUitvoerder } = useAuth();
  const { profile } = useProfile();
  const { isOnderaannemer } = useActiveMedewerker();
  const desktop = useIsDesktop();
  // Onboarding-accounts en onderaannemers (met monteurwisselaar) houden de bestaande weergave.
  return !isManager && !isUitvoerder && !desktop && profile?.account_status !== "onboarding" && !isOnderaannemer;
}

/**
 * Het donkere profiel geldt voor iedereen zonder manager- of uitvoerdersrol op mobiel,
 * dus ook voor onboarding-accounts en onderaannemers: zij hebben wel een profiel, geen monteurtabs.
 */
export function useMonteurProfielDonker(): boolean {
  const { isManager, isUitvoerder } = useAuth();
  const desktop = useIsDesktop();
  return !isManager && !isUitvoerder && !desktop;
}

const CACHE_PREFIX = "tv_mijn_planning_";

export interface MijnPlanningResultaat { regels: MijnPlanningRegel[]; offline: boolean; bijgewerktOp: number | null }

/** Eigen gepubliceerde planning (tabel planning, nooit concepten) met lokale cache voor offline gebruik. */
export function useMijnPlanning(van: string, tot: string) {
  const { user } = useAuth();
  const key = `${CACHE_PREFIX}${user?.id}_${van}_${tot}`;
  return useQuery<MijnPlanningResultaat>({
    queryKey: ["mijn-planning", user?.id, van, tot],
    enabled: !!user,
    networkMode: "always",
    retry: (n) => navigator.onLine && n < 2,
    queryFn: async () => {
      try {
        if (!navigator.onLine) throw new Error("offline");
        const { data, error } = await supabase.rpc("get_mijn_planning_v1", { _van: van, _tot: tot });
        if (error) throw error;
        const regels = (data ?? []) as unknown as MijnPlanningRegel[];
        const nu = Date.now();
        try { localStorage.setItem(key, JSON.stringify({ regels, t: nu })); } catch { /* opslag vol */ }
        return { regels, offline: false, bijgewerktOp: nu };
      } catch (e) {
        const raw = localStorage.getItem(key);
        if (raw && !navigator.onLine) {
          const c = JSON.parse(raw);
          return { regels: c.regels, offline: true, bijgewerktOp: c.t };
        }
        throw e;
      }
    },
  });
}

export interface MijnBoeking extends BoekingKort { id: string; project_id: string; type: string; beschrijving: string }

export function useMijnBoekingen(van: string, tot: string) {
  const { profileId } = useProfile();
  return useQuery<MijnBoeking[]>({
    queryKey: ["mijn-boekingen", profileId, van, tot],
    enabled: !!profileId,
    queryFn: async () => {
      const { data, error } = await supabase.from("uren_boekingen")
        .select("id, datum, project_id, uren, status, type, beschrijving, afkeur_reden")
        .eq("medewerker_id", profileId!).gte("datum", van).lte("datum", tot);
      if (error) throw error;
      return (data ?? []).map((b) => ({ ...b, uren: Number(b.uren) }));
    },
  });
}

export function useMijnVerlof(van: string, tot: string) {
  const { profileId } = useProfile();
  return useQuery({
    queryKey: ["mijn-verlof", profileId, van, tot],
    enabled: !!profileId,
    queryFn: async () => {
      const { data, error } = await supabase.from("beschikbaarheid").select("id, type, datum_van, datum_tot, status")
        .eq("medewerker_id", profileId!).eq("status", "goedgekeurd").lte("datum_van", tot).gte("datum_tot", van);
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useGelezenStatus() {
  const { profileId } = useProfile();
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["planning-gelezen", profileId],
    enabled: !!profileId,
    queryFn: async () => {
      const { data } = await supabase.from("planning_gelezen").select("gelezen_op, laatst_gepubliceerd_op").eq("medewerker_id", profileId!).maybeSingle();
      return data ?? { gelezen_op: null, laatst_gepubliceerd_op: null };
    },
  });
  const markeer = async () => {
    if (!profileId) return;
    await supabase.from("planning_gelezen").upsert({ medewerker_id: profileId, gelezen_op: new Date().toISOString() }, { onConflict: "medewerker_id" });
    qc.invalidateQueries({ queryKey: ["planning-gelezen", profileId] });
  };
  return { ...q, markeer };
}

export function useCollegaNamen(ids: string[]) {
  const sorted = [...new Set(ids)].sort();
  return useQuery({
    queryKey: ["collega-namen", sorted],
    enabled: sorted.length > 0,
    queryFn: async () => {
      const { data } = await supabase.from("profiles_public" as never).select("id, full_name").in("id", sorted);
      return new Map(((data ?? []) as { id: string; full_name: string }[]).map((p) => [p.id, p.full_name]));
    },
  });
}
