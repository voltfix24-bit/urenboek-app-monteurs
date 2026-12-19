import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { useProfile } from "@/hooks/useProfile";
import { useBijVerversen } from "@/hooks/useSync";
import { supabase } from "@/integrations/supabase/client";
import { useFocusParam } from "@/hooks/useFocusParam";
import { toast } from "sonner";
import { groepeerOrdersPerWeek, downloadWeekPdfs, laadRegelsVoorOrders } from "@/lib/inkooporderWeekDownload";

/* eslint-disable @typescript-eslint/no-explicit-any */

/** Eigen inkooporders; gedeeld door het kantoorscherm en het donkere monteurscherm. */
export function useMijnOrders() {
  const { profileId } = useProfile();
  const [orders, setOrders] = useState<any[]>([]);
  const [profile, setProfile] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const fetchOrders = useCallback(async (stil = false) => {
    if (!profileId) return;
    if (!stil) setLoading(true);
    const { data } = await supabase.from("inkooporders").select("*").eq("medewerker_id", profileId).order("aangemaakt_op", { ascending: false });
    setOrders(data || []);
    const { data: prof } = await supabase.from("profiles").select("id, full_name").eq("id", profileId).single();
    setProfile(prof);
    setLoading(false);
  }, [profileId]);

  useEffect(() => { fetchOrders(); }, [fetchOrders]);
  // Loopt mee met de centrale verversing, zonder het scherm leeg te maken.
  useBijVerversen(() => { void fetchOrders(true); });

  // MijnOrders heeft geen per-order detailpaneel — we valideren alleen of de focus
  // bestaat (RLS dekt zichtbaarheid) en wissen anders de parameter zodat hij niet
  // achterblijft in de URL.
  const { focus, clear: clearFocus } = useFocusParam();
  const focusHandledRef = useRef<string | null>(null);
  useEffect(() => {
    if (!focus || loading) return;
    if (focusHandledRef.current === focus) return;
    focusHandledRef.current = focus;
    const exists = orders.find(o => o.id === focus);
    if (!exists) {
      toast.error("Deze order is niet gevonden of je mag hem niet zien.");
    }
    clearFocus();
  }, [focus, orders, loading, clearFocus]);

  const totaalBedrag = orders.reduce((sum, o) => sum + (Number(o.totaal_excl_btw) || 0), 0);
  return { orders, profile, loading, totaalBedrag };
}

/** Orders per week met PDF-download; gedeeld door de bestaande lijst en de donkere lijst. */
export function useWeekDownloads(orders: any[]) {
  const [ordersMetRegels, setOrdersMetRegels] = useState<Array<{ order: any; regels: any[] }>>([]);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    laadRegelsVoorOrders(orders)
      .then(res => { if (!cancelled) setOrdersMetRegels(res); })
      .catch(err => { console.error("laadRegelsVoorOrders", err); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [orders]);

  const groepen = useMemo(() => groepeerOrdersPerWeek(ordersMetRegels), [ordersMetRegels]);

  const handleDownload = async (key: string, weekItems: Array<{ order: any; regels: any[] }>) => {
    setBusyKey(key);
    try {
      await downloadWeekPdfs(weekItems);
      toast.success(`${weekItems.length} PDF${weekItems.length === 1 ? "" : "'s"} gedownload`);
    } catch (e) {
      console.error(e);
      toast.error("Downloaden lukte niet. Probeer het opnieuw.");
    } finally {
      setBusyKey(null);
    }
  };

  return { groepen, loading, busyKey, handleDownload };
}
