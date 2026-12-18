import { useState, useEffect, useCallback, useRef } from "react";
import { useFocusParam, useClearFocusOnClose } from "@/hooks/useFocusParam";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/hooks/useProfile";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { format } from "date-fns";
import { nl } from "date-fns/locale";
import { useNavBadges } from "@/hooks/useNavBadges";

/* ─── types ─── */
export interface Gesprek {
  id: string;
  medewerker_id: string;
  onderwerp: string;
  laatste_bericht_op: string;
  laatste_bericht_preview: string;
  created_at: string;
  medewerker_naam: string;
  ongelezen: number;
}

export interface ChatBericht {
  id: string;
  gesprek_id: string;
  afzender_id: string;
  inhoud: string;
  gelezen_op: string | null;
  created_at: string;
  afzender_naam: string;
  is_eigen: boolean;
}

/* ─── helpers ─── */
export function initialen(naam: string) {
  return naam.split(" ").map(w => w[0]).join("").toUpperCase().slice(0, 2);
}

export function datumLabel(dateStr: string) {
  const d = new Date(dateStr);
  const nu = new Date();
  const vandaag = new Date(nu.getFullYear(), nu.getMonth(), nu.getDate());
  const gisteren = new Date(vandaag); gisteren.setDate(gisteren.getDate() - 1);
  if (d >= vandaag) return "Vandaag";
  if (d >= gisteren) return "Gisteren";
  return format(d, "d MMM yyyy", { locale: nl });
}

/**
 * Gesprekken en chat: laden, live bijwerken, gelezen markeren, versturen en een nieuw gesprek starten.
 * Gedeeld door het kantoorscherm (Mededelingen) en het donkere monteurscherm, zodat de werking één keer bestaat.
 */
export function useGesprekken() {
  const { user, isManager } = useAuth();
  const { badges } = useNavBadges();
  const { profileId } = useProfile();
  const [gesprekken, setGesprekken] = useState<Gesprek[]>([]);
  const [activeGesprek, setActiveGesprek] = useState<Gesprek | null>(null);
  const [berichten, setBerichten] = useState<ChatBericht[]>([]);
  const [nieuwBericht, setNieuwBericht] = useState("");
  const [loading, setLoading] = useState(true);
  const [chatLoading, setChatLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [showNieuwGesprek, setShowNieuwGesprek] = useState(false);
  const [medewerkers, setMedewerkers] = useState<{ id: string; full_name: string }[]>([]);
  const [nieuwOnderwerp, setNieuwOnderwerp] = useState("");
  const [nieuwMedewerkerId, setNieuwMedewerkerId] = useState("");
  const [nieuwEersteBericht, setNieuwEersteBericht] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  /* ─── fetch gesprekken ─── */
  const fetchGesprekken = useCallback(async () => {
    if (!profileId) return;
    setLoading(true);

    const { data: gData } = await supabase
      .from("gesprekken")
      .select("*")
      .order("laatste_bericht_op", { ascending: false });

    if (!gData) { setLoading(false); return; }

    const medIds = [...new Set(gData.map((g: any) => g.medewerker_id))];
    const { data: profiles } = await supabase
      .from("profiles_public" as any)
      .select("id, full_name")
      .in("id", medIds);
    const nameMap = new Map((profiles || []).map((p: any) => [p.id, p.full_name]));

    // count unread per gesprek
    const { data: unreadData } = await supabase
      .from("chat_berichten")
      .select("gesprek_id")
      .is("gelezen_op", null)
      .neq("afzender_id", profileId);

    const unreadMap = new Map<string, number>();
    (unreadData || []).forEach((b: any) => {
      unreadMap.set(b.gesprek_id, (unreadMap.get(b.gesprek_id) || 0) + 1);
    });

    setGesprekken(gData.map((g: any) => ({
      id: g.id,
      medewerker_id: g.medewerker_id,
      onderwerp: g.onderwerp,
      laatste_bericht_op: g.laatste_bericht_op,
      laatste_bericht_preview: g.laatste_bericht_preview,
      created_at: g.created_at,
      medewerker_naam: nameMap.get(g.medewerker_id) || "Onbekend",
      ongelezen: unreadMap.get(g.id) || 0,
    })));
    setLoading(false);
  }, [profileId]);

  useEffect(() => { if (profileId) fetchGesprekken(); }, [fetchGesprekken, profileId]);

  /* ─── fetch berichten for active gesprek ─── */
  const fetchBerichten = useCallback(async (gesprekId: string) => {
    if (!profileId) return;
    setChatLoading(true);
    const { data } = await supabase
      .from("chat_berichten")
      .select("*")
      .eq("gesprek_id", gesprekId)
      .order("created_at", { ascending: true });

    if (!data) { setChatLoading(false); return; }

    const afzenderIds = [...new Set(data.map((b: any) => b.afzender_id))];
    const { data: profiles } = await supabase
      .from("profiles_public" as any)
      .select("id, full_name")
      .in("id", afzenderIds);
    const nameMap = new Map((profiles || []).map((p: any) => [p.id, p.full_name]));

    setBerichten(data.map((b: any) => ({
      id: b.id,
      gesprek_id: b.gesprek_id,
      afzender_id: b.afzender_id,
      inhoud: b.inhoud,
      gelezen_op: b.gelezen_op,
      created_at: b.created_at,
      afzender_naam: nameMap.get(b.afzender_id) || "Onbekend",
      is_eigen: b.afzender_id === profileId,
    })));
    setChatLoading(false);

    // Mark unread messages as read
    const unread = data.filter((b: any) => !b.gelezen_op && b.afzender_id !== profileId);
    if (unread.length > 0) {
      await supabase
        .from("chat_berichten")
        .update({ gelezen_op: new Date().toISOString() })
        .in("id", unread.map((b: any) => b.id));
    }
  }, [profileId]);

  /* ─── auto scroll ─── */
  useEffect(() => {
    setTimeout(() => {
      scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
    }, 100);
  }, [berichten]);

  /* ─── realtime ─── */
  useEffect(() => {
    if (!activeGesprek) return;
    const ch = supabase.channel(`chat-${activeGesprek.id}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "chat_berichten", filter: `gesprek_id=eq.${activeGesprek.id}` }, () => {
        fetchBerichten(activeGesprek.id);
      }).subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [activeGesprek, fetchBerichten]);

  useEffect(() => {
    if (!profileId) return;
    const ch = supabase.channel("gesprekken-list")
      .on("postgres_changes", { event: "*", schema: "public", table: "gesprekken" }, () => { fetchGesprekken(); })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "chat_berichten" }, () => { fetchGesprekken(); })
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [profileId, fetchGesprekken]);

  /* ─── open gesprek ─── */
  const openGesprek = (g: Gesprek) => {
    setActiveGesprek(g);
    fetchBerichten(g.id);
  };

  /* ─── focus param ─── */
  const { focus, clear: clearFocus } = useFocusParam();
  useClearFocusOnClose(activeGesprek !== null);
  const focusHandledRef = useRef<string | null>(null);
  useEffect(() => {
    if (!focus || loading) return;
    if (focusHandledRef.current === focus) return;
    const g = gesprekken.find(x => x.id === focus);
    focusHandledRef.current = focus;
    if (g) openGesprek(g);
    else { toast.error("Dit bericht is niet gevonden of je mag het niet zien."); clearFocus(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus, gesprekken, loading, clearFocus]);

  /* ─── send message ─── */
  const sendBericht = async () => {
    if (!activeGesprek || !profileId || !nieuwBericht.trim() || sending) return;
    setSending(true);
    const tekst = nieuwBericht.trim();
    setNieuwBericht("");

    const { error } = await supabase.from("chat_berichten").insert({
      gesprek_id: activeGesprek.id,
      afzender_id: profileId,
      inhoud: tekst,
    });

    if (error) { toast.error("Je bericht is niet verstuurd. Controleer je verbinding en probeer het opnieuw."); setSending(false); return; }

    // Update gesprek preview
    await supabase.from("gesprekken").update({
      laatste_bericht_op: new Date().toISOString(),
      laatste_bericht_preview: tekst.slice(0, 100),
    }).eq("id", activeGesprek.id);

    setSending(false);
    inputRef.current?.focus();
  };

  /* ─── nieuw gesprek ─── */
  const startNieuwGesprek = async () => {
    if (!profileId) return;
    const medId = isManager ? nieuwMedewerkerId : profileId;
    if (!medId || !nieuwEersteBericht.trim()) return;

    const { data: gesprek, error } = await supabase.from("gesprekken").insert({
      medewerker_id: medId,
      onderwerp: nieuwOnderwerp.trim() || "Nieuw gesprek",
      laatste_bericht_preview: nieuwEersteBericht.trim().slice(0, 100),
      laatste_bericht_op: new Date().toISOString(),
    }).select("id").single();

    if (error || !gesprek) { toast.error("Het gesprek kon niet worden gestart. Probeer het opnieuw."); return; }

    await supabase.from("chat_berichten").insert({
      gesprek_id: gesprek.id,
      afzender_id: profileId,
      inhoud: nieuwEersteBericht.trim(),
    });

    setShowNieuwGesprek(false);
    setNieuwOnderwerp("");
    setNieuwMedewerkerId("");
    setNieuwEersteBericht("");
    await fetchGesprekken();
    const newG = gesprekken.find(g => g.id === gesprek.id);
    if (newG) openGesprek(newG);
    else {
      // fetch and open
      const { data: gData } = await supabase.from("gesprekken").select("*").eq("id", gesprek.id).single();
      if (gData) {
        const { data: pData } = await supabase.from("profiles_public" as any).select("id, full_name").eq("id", (gData as any).medewerker_id).single();
        openGesprek({
          ...(gData as any),
          medewerker_naam: (pData as any)?.full_name || "Onbekend",
          ongelezen: 0,
        });
      }
    }
  };

  /* ─── fetch medewerkers voor manager dropdown ─── */
  useEffect(() => {
    if (!isManager || !showNieuwGesprek) return;
    supabase.from("profiles").select("id, full_name").neq("id", profileId || "").then(({ data }) => {
      setMedewerkers((data || []).map((p: any) => ({ id: p.id, full_name: p.full_name })));
    });
  }, [isManager, showNieuwGesprek, profileId]);

  return { isManager, badges, profileId, gesprekken, activeGesprek, setActiveGesprek, berichten, setBerichten, nieuwBericht, setNieuwBericht, loading, chatLoading, sending, showNieuwGesprek, setShowNieuwGesprek, medewerkers, nieuwOnderwerp, setNieuwOnderwerp, nieuwMedewerkerId, setNieuwMedewerkerId, nieuwEersteBericht, setNieuwEersteBericht, scrollRef, inputRef, fetchGesprekken, openGesprek, sendBericht, startNieuwGesprek };
}
