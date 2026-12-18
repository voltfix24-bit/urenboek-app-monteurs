import { kopieerTekst } from "@/lib/klembord";
import { foutTekst } from "@/lib/foutmelding";
import type { TablesUpdate } from "@/integrations/supabase/types";
import { useState, useEffect, useCallback, useRef } from "react";
import { useFocusParam, useClearFocusOnClose } from "@/hooks/useFocusParam";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/hooks/useProfile";
import { PageShell } from "@/components/PageShell";
import { Spinner } from "@/components/ui/Spinner";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/input";
import { formatDatumKort, euro } from "@/lib/formatting";
import { KANDIDAAT_STATUS_CONFIG, CONTRACT_STATUS_CONFIG } from "@/lib/contractStatus";
import { kanKandidaatUitnodigen } from "@/lib/kandidaatAccount";
import { generateContractPdf } from "@/lib/contractPdf";
import { HandtekeningCanvas } from "@/components/HandtekeningCanvas";
import { toast } from "sonner";
import { UserPlus, MoreHorizontal, ChevronRight, Copy, AlertTriangle, Trash2, Pause, Play, Pencil } from "lucide-react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import type { Kandidaat, ContractData } from "@/types/app";

const STATUSSEN = ["alle", "gesprek", "tarief_afgesproken", "uitgenodigd", "gecontracteerd", "on_hold", "afgewezen"] as const;
const STATUS_LABELS: Record<string, string> = {
  alle: "Alle",
  gesprek: "Gesprek",
  tarief_afgesproken: "Tarief",
  uitgenodigd: "Uitgenodigd",
  gecontracteerd: "Gecontracteerd",
  on_hold: "On hold",
  afgewezen: "Afgewezen",
};

const CORRECTIE_LABELS: Record<string, string> = {
  naam_handelsnaam: "Naam / handelsnaam",
  adres: "Adres",
  kvk_nummer: "KVK-nummer",
  btw_nummer: "BTW-nummer",
  uurtarief: "Uurtarief",
  looptijd: "Ingangsdatum / einddatum",
  anders: "Anders",
};

function dataUriToBlob(dataUri: string): Blob {
  const parts = dataUri.split(',');
  const mime = parts[0].split(':')[1].split(';')[0];
  const bytes = atob(parts[1]);
  const arr = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) arr[i] = bytes.charCodeAt(i);
  return new Blob([arr], { type: mime });
}

export default function Kandidaten() {
  const { permissies } = useAuth();
  const { profileId, profile: profileCtx } = useProfile();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const signHandledRef = useRef<string | null>(null);
  const [kandidaten, setKandidaten] = useState<Kandidaat[]>([]);
  const [contracten, setContracten] = useState<any[]>([]);
  const [berichten, setBerichten] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("alle");
  const [showNieuw, setShowNieuw] = useState(false);
  const [showTarief, setShowTarief] = useState<string | null>(null);
  const [nieuwForm, setNieuwForm] = useState({ voornaam: "", achternaam: "", email: "", telefoon: "", notities: "" });
  const [tariefForm, setTariefForm] = useState({ tarief: "", notitie: "" });
  const [bewerkKandidaat, setBewerkKandidaat] = useState<Kandidaat | null>(null);
  const [bewerkForm, setBewerkForm] = useState({ voornaam: "", achternaam: "", email: "", telefoon: "" });
  const [saving, setSaving] = useState(false);

  // Manager signing state
  const [signKandidaat, setSignKandidaat] = useState<Kandidaat | null>(null);
  const [signContract, setSignContract] = useState<any>(null);
  const [managerHt, setManagerHt] = useState<string | null>(null);
  const [nieuweHt, setNieuweHt] = useState<string | null>(null);
  const [useOpgeslagen, setUseOpgeslagen] = useState(true);
  const [showCanvas, setShowCanvas] = useState(false);
  const [saveHt, setSaveHt] = useState(true);
  const [signing, setSigning] = useState(false);

  // Correctie modal state
  const [correctieContract, setCorrectieContract] = useState<any>(null);
  const [correctieKandidaat, setCorrectieKandidaat] = useState<Kandidaat | null>(null);
  const [correctieBerichten, setCorrectieBerichten] = useState<any[]>([]);
  const [editFields, setEditFields] = useState<Record<string, string>>({});
  const [resending, setResending] = useState(false);
  const [invitingId, setInvitingId] = useState<string | null>(null);
  const [wachtwoordKandidaat, setWachtwoordKandidaat] = useState<Kandidaat | null>(null);
  const [nieuwWachtwoord, setNieuwWachtwoord] = useState("");

  const { focus, clear: clearFocus } = useFocusParam();
  useClearFocusOnClose(bewerkKandidaat !== null);
  const focusHandledRef = useRef<string | null>(null);
  useEffect(() => {
    if (!focus || loading) return;
    if (focusHandledRef.current === focus) return;
    const k = kandidaten.find(x => x.id === focus);
    focusHandledRef.current = focus;
    if (k) {
      setBewerkKandidaat(k);
      setBewerkForm({ voornaam: k.voornaam, achternaam: k.achternaam, email: k.email, telefoon: k.telefoon || "" });
    } else {
      toast.error("Kandidaat niet gevonden of geen toegang");
      clearFocus();
    }
  }, [focus, kandidaten, loading, clearFocus]);

  async function setBestaandWachtwoord(k: Kandidaat, password: string) {
    if (!permissies.magContractenBeheren || !k.profiel_id || invitingId) return;
    if (password.length < 8) { toast.error("Kies een wachtwoord van minimaal 8 tekens."); return; }
    setInvitingId(k.id);
    try {
      const { data: prof, error: profErr } = await supabase.from("profiles").select("user_id").eq("id", k.profiel_id).maybeSingle();
      if (profErr || !prof?.user_id) { toast.error("Account niet gevonden"); return; }
      const { data, error } = await supabase.functions.invoke("reset-password", { body: { user_id: prof.user_id, password } });
      if (error || data?.error) {
        let msg: string = data?.error || "";
        try {
          const ctx = (error as { context?: Response } | null)?.context;
          if (!msg && ctx) msg = (await ctx.json())?.error || "";
        } catch { /* ignore unreadable body */ }
        if (/weak|easy to guess|pwned/i.test(msg)) msg = "Dit wachtwoord is te zwak of bekend uit datalekken. Kies een ander, uniek wachtwoord.";
        toast.error(msg || "Het wachtwoord is niet ingesteld. Probeer het opnieuw.");
        return;
      }
      setWachtwoordKandidaat(null);
      toast.success(`Wachtwoord ingesteld voor ${k.email}`);
    } catch (err) {
      console.error(err);
      toast.error("Het wachtwoord is niet ingesteld. Probeer het opnieuw.");
    } finally {
      setInvitingId(null);
    }
  }

  async function inviteAccount(k: Kandidaat, password?: string) {
    if (password !== undefined && k.profiel_id) return setBestaandWachtwoord(k, password);
    if (!permissies.magContractenBeheren || !kanKandidaatUitnodigen(k) || invitingId) return;
    if (password !== undefined && password.length < 8) {
      toast.error("Kies een wachtwoord van minimaal 8 tekens.");
      return;
    }
    setInvitingId(k.id);
    try {
      const { data, error } = await supabase.functions.invoke("create-user", {
        body: {
          email: k.email,
          fullName: `${k.voornaam} ${k.achternaam}`,
          role: "monteur",
          telefoon: k.telefoon || "",
          uurtarief: k.afgesproken_tarief || null,
          ...(password ? { password, invite_only: false } : { invite_only: true }),
        },
      });
      if (error || !data?.profile_id) {
        toast.error(data?.error || (password ? "Het account is niet aangemaakt. Probeer het opnieuw." : "De uitnodiging is niet verstuurd. Probeer het opnieuw."));
        return;
      }
      if (password) setWachtwoordKandidaat(null);
      const { error: linkError } = await supabase.from("kandidaten").update({ profiel_id: data.profile_id }).eq("id", k.id);
      if (linkError) {
        toast.error("Account aangemaakt, maar koppelen aan kandidaat mislukt. Verstuur niet opnieuw; controleer de medewerker in Team.");
        return;
      }
      toast.success(password ? `Account aangemaakt voor ${k.email}` : `Uitnodiging verstuurd naar ${k.email}`);
      fetchKandidaten();
    } catch (err) {
      console.error(err);
      toast.error("De uitnodiging is niet verstuurd. Probeer het opnieuw.");
    } finally {
      setInvitingId(null);
    }
  }

  const fetchKandidaten = useCallback(async () => {
    const [{ data: kData }, { data: cData }, { data: bData }] = await Promise.all([
      supabase.from("kandidaten").select("*").order("aangemaakt_op", { ascending: false }),
      supabase.from("contracten").select("id, contract_nummer, kandidaat_id, status, contract_data, ot_naam, ot_handtekening, profiel_id").in("status", ["verstuurd", "ondertekend_ot", "ondertekend_beiden", "correctie_gevraagd"]),
      supabase.from("contract_berichten").select("*").order("aangemaakt_op", { ascending: true }),
    ]);
    setKandidaten((kData as unknown as Kandidaat[]) || []);
    setContracten(cData || []);
    setBerichten(bData || []);
    setLoading(false);
  }, []);

  useEffect(() => { fetchKandidaten(); }, [fetchKandidaten]);

  useEffect(() => {
    const id = searchParams.get("ondertekenen");
    if (!id || loading || !profileId || !permissies.magContractenBeheren || signHandledRef.current === id) return;
    const kandidaat = kandidaten.find(k => k.id === id);
    const contract = contracten.find(c => c.kandidaat_id === id && c.status === "ondertekend_ot");
    signHandledRef.current = id;
    if (kandidaat && contract) void openSignModal(kandidaat);
    else toast.error("Geen contract dat op jouw handtekening wacht");
    const next = new URLSearchParams(searchParams);
    next.delete("ondertekenen");
    setSearchParams(next, { replace: true });
  }, [searchParams, loading, profileId, permissies.magContractenBeheren, kandidaten, contracten, setSearchParams]);

  const gefilterd = filter === "alle" ? kandidaten : kandidaten.filter(k => k.status === filter);

  function getContractForKandidaat(kandidaatId: string) {
    return contracten.find(c => c.kandidaat_id === kandidaatId);
  }

  function getBerichtenForContract(contractId: string) {
    return berichten.filter(b => b.contract_id === contractId);
  }

  async function openCorrectieModal(k: Kandidaat, contract: any) {
    const cb = getBerichtenForContract(contract.id);
    setCorrectieKandidaat(k);
    setCorrectieContract(contract);
    setCorrectieBerichten(cb);

    // Pre-fill editable fields from contract_data
    const cd = contract.contract_data as any;
    setEditFields({
      ot_naam: cd.ot_naam || "",
      ot_handelsnaam: cd.ot_handelsnaam || "",
      ot_adres: cd.ot_adres || "",
      ot_postcode: cd.ot_postcode || "",
      ot_stad: cd.ot_stad || "",
      ot_kvk: cd.ot_kvk || "",
      ot_btw: cd.ot_btw || "",
      uurtarief: cd.uurtarief?.toString() || "",
      startdatum: cd.startdatum || "",
      einddatum: cd.einddatum || "",
    });
  }

  async function opnieuwVersturen() {
    if (!correctieContract || !correctieKandidaat || !profileId) return;
    setResending(true);

    try {
      const cd = { ...(correctieContract.contract_data as any) };

      // Apply edits
      cd.ot_naam = editFields.ot_naam;
      cd.ot_handelsnaam = editFields.ot_handelsnaam;
      cd.ot_adres = editFields.ot_adres;
      cd.ot_postcode = editFields.ot_postcode;
      cd.ot_stad = editFields.ot_stad;
      cd.ot_kvk = editFields.ot_kvk;
      cd.ot_btw = editFields.ot_btw;
      cd.uurtarief = parseFloat(editFields.uurtarief) || cd.uurtarief;
      // startdatum/einddatum are display strings, keep as-is if not changed

      // Update contract data + status (token now lives in contract_tokens, not in JSONB)
      await supabase.from("contracten").update({
        contract_data: cd as any,
        status: "verstuurd",
      }).eq("id", correctieContract.id);

      // Generate fresh signing token via edge function (revokes any prior token)
      const { data: tokenResp, error: tokenErr } = await supabase.functions.invoke("contract-token-create", {
        body: { contract_id: correctieContract.id },
      });
      if (tokenErr || !tokenResp?.token) {
        throw new Error(tokenErr?.message || "De link om te ondertekenen kon niet worden gemaakt. Probeer het opnieuw.");
      }
      const newToken = tokenResp.token as string;

      // Update kandidaat tarief if changed
      const nieuwTarief = parseFloat(editFields.uurtarief);
      if (!isNaN(nieuwTarief) && nieuwTarief > 0 && nieuwTarief !== correctieKandidaat.afgesproken_tarief) {
        await supabase.from("kandidaten").update({ afgesproken_tarief: nieuwTarief }).eq("id", correctieKandidaat.id);
      }

      // Add bericht record
      await supabase.from("contract_berichten").insert({
        contract_id: correctieContract.id,
        richting: "manager_naar_kandidaat",
        bericht_type: "opnieuw_verstuurd",
        toelichting: "Contract is aangepast en opnieuw verstuurd.",
      });

      // Mark correction berichten as read
      const unread = correctieBerichten.filter(b => !b.gelezen_op && b.richting === "kandidaat_naar_manager");
      for (const b of unread) {
        await supabase.from("contract_berichten").update({ gelezen_op: new Date().toISOString() }).eq("id", b.id);
      }

      const link = `${window.location.origin}/contract/ondertekenen/${newToken}`;
      toast.success("Contract aangepast. Stuur de nieuwe link zelf naar de kandidaat.");
      toast.info(
        <div className="space-y-1">
          <p className="text-xs font-semibold">Nieuwe link om te ondertekenen:</p>
          <div className="flex items-center gap-2">
            <code className="text-[10px] break-all flex-1" style={{ color: "var(--accent)" }}>{link}</code>
            <button
              onClick={async () => { if (await kopieerTekst(link)) toast.success("Link gekopieerd"); else toast.error("Kopiëren is niet gelukt. Selecteer de link hierboven en kopieer hem zelf."); }}
              className="shrink-0 px-2 py-1 rounded text-[10px] font-medium"
              style={{ background: "var(--accent)", color: "var(--on-accent)" }}>
              Kopieer
            </button>
          </div>
        </div>,
        { duration: 30000 }
      );

      setCorrectieContract(null);
      setCorrectieKandidaat(null);
      fetchKandidaten();
    } catch (err) {
      toast.error("Opnieuw versturen lukte niet. Probeer het opnieuw.");
      console.error(err);
    } finally {
      setResending(false);
    }
  }

  async function openSignModal(k: Kandidaat) {
    const contract = getContractForKandidaat(k.id);
    if (!contract) return;
    setSignKandidaat(k);
    setSignContract(contract);
    setNieuweHt(null);
    setShowCanvas(false);
    setUseOpgeslagen(true);
    setSaveHt(true);

    if (profileId) {
      const { data } = await supabase.from("manager_handtekeningen").select("handtekening").eq("profiel_id", profileId).maybeSingle();
      setManagerHt(data?.handtekening || null);
      if (!data?.handtekening) setShowCanvas(true);
    }
  }

  async function voltooiContract() {
    if (!signContract || !signKandidaat || !profileId || !permissies.magContractenBeheren || signing) return;
    const htToUse = (useOpgeslagen && managerHt && !showCanvas) ? managerHt : nieuweHt;
    if (!htToUse) { toast.error("Zet eerst je handtekening."); return; }

    setSigning(true);
    try {
      if (saveHt && (nieuweHt || showCanvas)) {
        const { error: signatureError } = await supabase.from("manager_handtekeningen").upsert({
          profiel_id: profileId,
          handtekening: htToUse,
          updated_op: new Date().toISOString(),
        }, { onConflict: "profiel_id" });
        if (signatureError) throw signatureError;
      }

      const managerNaam = profileCtx?.full_name || "";
      const { dataUri, hash } = await generateContractPdf(
        signContract.contract_data as ContractData,
        htToUse,
        signContract.ot_handtekening,
        managerNaam,
        signContract.ot_naam,
      );

      const bestandsnaam = `${signContract.id}.pdf`;
      const blob = dataUriToBlob(dataUri);
      const { error: uploadError } = await supabase.storage.from("contracten").upload(bestandsnaam, blob, { contentType: "application/pdf", upsert: true });
      if (uploadError) throw uploadError;

      const { data: completed, error: completeError } = await supabase.from("contracten").update({
        og_naam: managerNaam,
        og_handtekening: htToUse,
        og_profiel_id: profileId,
        og_timestamp: new Date().toISOString(),
        status: "ondertekend_beiden",
        pdf_path: bestandsnaam,
        pdf_hash: hash,
      }).eq("id", signContract.id).eq("status", "ondertekend_ot").select("id").single();
      if (completeError || !completed) throw completeError || new Error("Het contract is niet afgerond. Probeer het opnieuw.");

      await supabase.from("kandidaten").update({ status: "gecontracteerd" }).eq("id", signKandidaat.id);

      if (signKandidaat.profiel_id) {
        await supabase.from("contracten").update({ profiel_id: signKandidaat.profiel_id }).eq("id", signContract.id);
        await supabase.from("mededelingen").insert({
          titel: "Jouw contract is getekend",
          inhoud: "TerreVolt heeft ook ondertekend. Download het definitieve contract via je profiel.",
          verzonden_door: profileId,
          ontvanger_type: "persoon",
          ontvanger_id: signKandidaat.profiel_id,
        });
      }

      setSignKandidaat(null);
      setSignContract(null);
      fetchKandidaten();
      toast.success("Contract volledig ondertekend");
    } catch (err) {
      toast.error("Het ondertekenen is niet gelukt. Probeer het opnieuw.");
      console.error(err);
    } finally {
      setSigning(false);
    }
  }

  async function opslaan() {
    if (!nieuwForm.voornaam.trim() || !nieuwForm.achternaam.trim() || !nieuwForm.email.trim()) {
      toast.error("Vul de verplichte velden in.");
      return;
    }
    setSaving(true);
    const { error } = await supabase.from("kandidaten").insert({
      voornaam: nieuwForm.voornaam.trim(),
      achternaam: nieuwForm.achternaam.trim(),
      email: nieuwForm.email.trim(),
      telefoon: nieuwForm.telefoon.trim() || null,
      notities: nieuwForm.notities.trim() || null,
      aangemaakt_door: profileId!,
    });
    setSaving(false);
    if (error) { toast.error("Opslaan lukte niet. Probeer het opnieuw."); return; }
    toast.success("Kandidaat toegevoegd");
    setShowNieuw(false);
    setNieuwForm({ voornaam: "", achternaam: "", email: "", telefoon: "", notities: "" });
    fetchKandidaten();
  }

  function openBewerk(k: Kandidaat) {
    setBewerkKandidaat(k);
    setBewerkForm({
      voornaam: k.voornaam,
      achternaam: k.achternaam,
      email: k.email,
      telefoon: k.telefoon || "",
    });
  }

  async function bewerkOpslaan() {
    if (!bewerkKandidaat) return;
    const email = bewerkForm.email.trim();
    if (!bewerkForm.voornaam.trim() || !bewerkForm.achternaam.trim() || !email) {
      toast.error("Vul de verplichte velden in.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      toast.error("Vul een geldig e-mailadres in.");
      return;
    }
    setSaving(true);
    const { error } = await supabase.from("kandidaten").update({
      voornaam: bewerkForm.voornaam.trim(),
      achternaam: bewerkForm.achternaam.trim(),
      email,
      telefoon: bewerkForm.telefoon.trim() || null,
    }).eq("id", bewerkKandidaat.id);
    setSaving(false);
    if (error) { toast.error("Opslaan lukte niet. Probeer het opnieuw."); return; }
    toast.success("Kandidaat bijgewerkt");
    setBewerkKandidaat(null);
    fetchKandidaten();
  }

  async function tariefOpslaan(id: string) {
    const tarief = parseFloat(tariefForm.tarief);
    if (isNaN(tarief) || tarief <= 0) { toast.error("Vul een geldig tarief in"); return; }
    setSaving(true);
    const updates: TablesUpdate<"kandidaten"> = { status: "tarief_afgesproken", afgesproken_tarief: tarief };
    if (tariefForm.notitie.trim()) {
      const k = kandidaten.find(x => x.id === id);
      updates.notities = (k?.notities ? k.notities + "\n" : "") + tariefForm.notitie.trim();
    }
    await supabase.from("kandidaten").update(updates).eq("id", id);
    setSaving(false);
    toast.success("Tarief opgeslagen");
    setShowTarief(null);
    setTariefForm({ tarief: "", notitie: "" });
    fetchKandidaten();
  }

  async function afwijzen(id: string) {
    await supabase.from("kandidaten").update({ status: "afgewezen" }).eq("id", id);
    toast.success("Kandidaat afgewezen");
    fetchKandidaten();
  }

  async function onHold(id: string) {
    await supabase.from("kandidaten").update({ status: "on_hold" as any }).eq("id", id);
    toast.success("Kandidaat on hold gezet");
    fetchKandidaten();
  }

  async function reactiveer(id: string) {
    await supabase.from("kandidaten").update({ status: "gesprek" }).eq("id", id);
    toast.success("Kandidaat weer actief");
    fetchKandidaten();
  }

  const [deleteConfirm, setDeleteConfirm] = useState<Kandidaat | null>(null);

  async function verwijderKandidaat(id: string) {
    try {
      // Delete related contracts (cascade deletes tokens + berichten automatically)
      const relatedContracts = contracten.filter(c => c.kandidaat_id === id);
      for (const c of relatedContracts) {
        const { error } = await supabase.from("contracten").delete().eq("id", c.id);
        if (error) throw error;
      }
      const { error } = await supabase.from("kandidaten").delete().eq("id", id);
      if (error) throw error;
      toast.success("Kandidaat verwijderd");
      setDeleteConfirm(null);
      fetchKandidaten();
    } catch (err: any) {
      toast.error(foutTekst(err, "De kandidaat is niet verwijderd. Probeer het opnieuw."));
    }
  }

  return (
    <>
    <PageShell>
      <h1 className="text-lg font-bold mobile-safe-header" style={{ color: "var(--text-primary)" }}>Kandidaten</h1>
      <p className="text-xs mb-4" style={{ color: "var(--text-muted)" }}>Werving en contractbeheer</p>
      {/* Filter chips */}
      <div className="flex gap-2 overflow-x-auto pb-2 mb-4 -mx-1 px-1" style={{ scrollbarWidth: "none" }}>
        {STATUSSEN.map(s => (
          <button key={s} onClick={() => setFilter(s)}
            className="shrink-0 px-3 py-1.5 rounded-full text-xs font-medium transition-colors"
            style={{
              background: filter === s ? "var(--accent-light)" : "var(--bg-surface-2)",
              color: filter === s ? "var(--accent)" : "var(--text-muted)",
              border: `1px solid ${filter === s ? "var(--accent-border)" : "var(--planning-border-soft)"}`,
            }}>
            {STATUS_LABELS[s]}
          </button>
        ))}
      </div>

      {loading ? <Spinner /> : gefilterd.length === 0 ? (
        <EmptyState icoon="👥" titel="Geen kandidaten" subtitel={filter === "alle" ? "Voeg een kandidaat toe om te beginnen." : `Geen kandidaten met status "${STATUS_LABELS[filter]}".`} />
      ) : (
        <div className="space-y-3">
          {gefilterd.map(k => {
            const sc = KANDIDAAT_STATUS_CONFIG[k.status] || KANDIDAAT_STATUS_CONFIG.gesprek;
            const contract = getContractForKandidaat(k.id);
            const wachtOpManager = contract?.status === "ondertekend_ot";
            const heeftCorrectie = contract?.status === "correctie_gevraagd";
            const contractBerichten = contract ? getBerichtenForContract(contract.id) : [];
            const ongelezen = contractBerichten.filter(b => !b.gelezen_op && b.richting === "kandidaat_naar_manager").length;

            return (
              <div key={k.id} className="rounded-2xl p-4" style={{ background: "var(--bg-surface)", border: `1px solid ${heeftCorrectie ? "var(--danger-border)" : "var(--planning-border-soft)"}` }}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold truncate" style={{ color: "var(--text-primary)" }}>
                      {k.voornaam} {k.achternaam}
                    </p>
                    <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>{k.email}</p>
                    {k.telefoon && <p className="text-xs" style={{ color: "var(--text-muted)" }}>{k.telefoon}</p>}
                    {k.notities && (
                      <p className="text-xs mt-1 line-clamp-2" style={{ color: "var(--text-muted)" }}>
                        {k.notities.length > 80 ? k.notities.slice(0, 80) + "..." : k.notities}
                      </p>
                    )}
                    {k.afgesproken_tarief && (
                      <p className="text-xs mt-1 font-mono" style={{ color: "var(--info)" }}>
                        {euro(k.afgesproken_tarief, 2)}/uur
                      </p>
                    )}
                    <p className="text-[10px] mt-1" style={{ color: "var(--text-muted)" }}>
                      {formatDatumKort(k.aangemaakt_op)}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold whitespace-nowrap"
                      style={{ background: sc.bg, color: sc.color, border: `1px solid ${sc.border}` }}>
                      {sc.label}
                    </span>

                    {/* Correctie gevraagd badge + button */}
                    {heeftCorrectie && (
                      <>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold whitespace-nowrap flex items-center gap-1"
                          style={{ background: "var(--danger-light)", color: "var(--danger)", border: "1px solid var(--danger-border)" }}>
                          <AlertTriangle className="w-3 h-3" />
                          Correctie gevraagd
                          {ongelezen > 0 && (
                            <span className="ml-1 w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-bold"
                              style={{ background: "var(--danger)", color: "#fff" }}>
                              {ongelezen}
                            </span>
                          )}
                        </span>
                        <button onClick={() => openCorrectieModal(k, contract)}
                          className="text-xs px-3 py-1.5 rounded-lg font-medium"
                          style={{ background: "var(--danger-light)", color: "var(--danger)", border: "1px solid var(--danger-border)" }}>
                          Bekijken en aanpassen
                        </button>
                      </>
                    )}

                    {wachtOpManager && (
                      <>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold whitespace-nowrap"
                          style={{ background: "var(--warn-light)", color: "var(--warn-text)", border: "1px solid var(--warn-border)" }}>
                          Wacht op jouw handtekening
                        </span>
                        <button onClick={() => openSignModal(k)}
                          className="text-xs px-3 py-1.5 rounded-lg font-medium"
                          style={{ background: "var(--accent)", color: "var(--on-accent)" }}>
                          Ondertekenen
                        </button>
                      </>
                    )}
                    {k.status === "gesprek" && (
                      <button onClick={() => { setShowTarief(k.id); setTariefForm({ tarief: "", notitie: "" }); }}
                        className="text-xs px-3 py-1.5 rounded-lg font-medium"
                        style={{ background: "rgba(110,155,255,0.1)", color: "var(--info)", border: `1px solid rgba(110,155,255,0.3)` }}>
                        Tarief instellen
                      </button>
                    )}
                    {k.status === "tarief_afgesproken" && (
                      <button onClick={() => navigate(`/kandidaten/${k.id}/contract`)}
                        className="text-xs px-3 py-1.5 rounded-lg font-medium flex items-center gap-1"
                        style={{ background: "var(--accent)", color: "var(--on-accent)" }}>
                        Contract <ChevronRight className="w-3 h-3" />
                      </button>
                    )}
                    {!wachtOpManager && !heeftCorrectie && k.status === "uitgenodigd" && contract && (
                      <div className="flex flex-col items-end gap-1">
                        <span className="text-[10px] font-medium" style={{ color: "var(--info)" }}>📧 Uitgenodigd</span>
                        <button
                          onClick={async () => {
                            const { data, error } = await supabase.functions.invoke("contract-token-create", {
                              body: { contract_id: contract.id },
                            });
                            if (error || !data?.token) {
                              toast.error("De link kon niet worden gemaakt. Probeer het opnieuw.");
                              return;
                            }
                            const link = `${window.location.origin}/contract/ondertekenen/${data.token}`;
                            if (await kopieerTekst(link)) toast.success("Nieuwe link gekopieerd");
                            else toast.error("De nieuwe link is gemaakt, maar kopiëren is niet gelukt. Kopieer hem hier zelf.", { description: link, duration: 30000 });
                          }}
                          className="flex items-center gap-1 text-[10px] px-2 py-1 rounded-lg font-medium"
                          style={{ background: "var(--bg-surface-2)", color: "var(--text-muted)", border: "1px solid var(--planning-border-soft)" }}>
                          <Copy className="w-3 h-3" /> Nieuwe link
                        </button>
                      </div>
                    )}
                    {!wachtOpManager && !heeftCorrectie && k.status === "gecontracteerd" && (
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-medium" style={{ color: "var(--accent)" }}>
                          ✓ Gecontracteerd
                        </span>
                      </div>
                    )}
                    {permissies.magContractenBeheren && kanKandidaatUitnodigen(k) && (
                      <Button variant="outline" size="sm" onClick={() => inviteAccount(k)} disabled={invitingId !== null} className="h-auto min-h-8 whitespace-normal text-xs">
                        <UserPlus className="w-3 h-3 shrink-0" />
                        {invitingId === k.id ? "Versturen…" : "Account uitnodigen"}
                      </Button>
                    )}
                    {permissies.magContractenBeheren && (kanKandidaatUitnodigen(k) || !!k.profiel_id) && (
                      <Button variant="outline" size="sm" onClick={() => { setNieuwWachtwoord(""); setWachtwoordKandidaat(k); }} disabled={invitingId !== null} className="h-auto min-h-8 whitespace-normal text-xs">
                        <UserPlus className="w-3 h-3 shrink-0" />
                        {k.profiel_id ? "Wachtwoord instellen" : "Account met wachtwoord"}
                      </Button>
                    )}
                    {k.profiel_id && (
                      <span className="text-[10px] text-muted-foreground">Account gekoppeld</span>
                    )}
                    {k.status !== "afgewezen" && k.status !== "gecontracteerd" && k.status !== "on_hold" && !wachtOpManager && !heeftCorrectie && (
                      <div className="flex items-center gap-2">
                        <button onClick={() => onHold(k.id)} className="flex items-center gap-1 text-[10px]" style={{ color: "var(--warn-text)" }}>
                          <Pause className="w-3 h-3" /> On hold
                        </button>
                        <button onClick={() => afwijzen(k.id)} className="text-[10px]" style={{ color: "var(--danger)" }}>
                          Afwijzen
                        </button>
                      </div>
                    )}
                    {k.status === "on_hold" && (
                      <div className="flex items-center gap-2">
                        <button onClick={() => reactiveer(k.id)} className="flex items-center gap-1 text-[10px]" style={{ color: "var(--accent)" }}>
                          <Play className="w-3 h-3" /> Heractiveren
                        </button>
                      </div>
                    )}
                    <div className="flex items-center gap-2">
                      <button onClick={() => openBewerk(k)} className="flex items-center gap-1 text-[10px]" style={{ color: "var(--info)" }}>
                        <Pencil className="w-3 h-3" /> Bewerken
                      </button>
                      <button onClick={() => setDeleteConfirm(k)} className="flex items-center gap-1 text-[10px]" style={{ color: "var(--danger)" }}>
                        <Trash2 className="w-3 h-3" /> Verwijderen
                      </button>
                    </div>
                  </div>
                </div>

                {/* Inline tarief modal */}
                {showTarief === k.id && (
                  <div className="mt-3 pt-3 space-y-2" style={{ borderTop: "1px solid var(--planning-border-soft)" }}>
                    <Input type="number" placeholder="Uurtarief (€/uur)" value={tariefForm.tarief}
                      onChange={e => setTariefForm(p => ({ ...p, tarief: e.target.value }))} />
                    <Input placeholder="Notitie (optioneel)" value={tariefForm.notitie}
                      onChange={e => setTariefForm(p => ({ ...p, notitie: e.target.value }))} />
                    <div className="flex gap-2">
                      <button onClick={() => setShowTarief(null)} className="flex-1 py-2 rounded-lg text-xs"
                        style={{ border: "1px solid var(--planning-border-soft)", color: "var(--text-muted)" }}>Annuleren</button>
                      <button onClick={() => tariefOpslaan(k.id)} disabled={saving}
                        className="flex-1 py-2 rounded-lg text-xs font-medium"
                        style={{ background: "var(--accent)", color: "var(--on-accent)" }}>
                        {saving ? "Opslaan…" : "Opslaan"}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Nieuw modal */}
      {showNieuw && (
        <div className="fixed inset-0 z-50 flex items-end justify-center" style={{ background: "rgba(0,0,0,0.5)" }}>
          <div className="w-full max-w-lg rounded-t-2xl p-5 space-y-3 animate-in slide-in-from-bottom" style={{ background: "var(--bg-surface)", maxHeight: "85vh", overflowY: "auto" }}>
            <div className="w-10 h-1 rounded-full mx-auto mb-2" style={{ background: "var(--planning-border-soft)" }} />
            <h3 className="text-base font-semibold" style={{ color: "var(--text-primary)" }}>Nieuwe kandidaat</h3>
            <div className="grid grid-cols-2 gap-2">
              <Input placeholder="Voornaam *" value={nieuwForm.voornaam} onChange={e => setNieuwForm(p => ({ ...p, voornaam: e.target.value }))} />
              <Input placeholder="Achternaam *" value={nieuwForm.achternaam} onChange={e => setNieuwForm(p => ({ ...p, achternaam: e.target.value }))} />
            </div>
            <Input placeholder="E-mailadres *" type="email" value={nieuwForm.email} onChange={e => setNieuwForm(p => ({ ...p, email: e.target.value }))} />
            <Input placeholder="Telefoonnummer" value={nieuwForm.telefoon} onChange={e => setNieuwForm(p => ({ ...p, telefoon: e.target.value }))} />
            <textarea placeholder="Aantekeningen van het gesprek…" value={nieuwForm.notities}
              onChange={e => setNieuwForm(p => ({ ...p, notities: e.target.value }))}
              className="w-full rounded-lg p-3 text-sm resize-none"
              style={{ background: "var(--app-navy)", border: "1px solid var(--planning-border-soft)", color: "var(--text-primary)", minHeight: 80 }} />
            <div className="flex gap-2 pt-2">
              <button onClick={() => setShowNieuw(false)} className="flex-1 py-2.5 rounded-xl text-sm"
                style={{ border: "1px solid var(--planning-border-soft)", color: "var(--text-muted)" }}>Annuleren</button>
              <button onClick={opslaan} disabled={saving}
                className="flex-1 py-2.5 rounded-xl text-sm font-semibold"
                style={{ background: "var(--accent)", color: "var(--on-accent)" }}>
                {saving ? "Opslaan…" : "Toevoegen"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bewerk kandidaat modal */}
      {bewerkKandidaat && (
        <div className="fixed inset-0 z-50 flex items-end justify-center" style={{ background: "rgba(0,0,0,0.5)" }} onClick={() => setBewerkKandidaat(null)}>
          <div className="w-full max-w-lg rounded-t-2xl p-5 space-y-3 animate-in slide-in-from-bottom" style={{ background: "var(--bg-surface)", maxHeight: "85vh", overflowY: "auto" }} onClick={e => e.stopPropagation()}>
            <div className="w-10 h-1 rounded-full mx-auto mb-2" style={{ background: "var(--planning-border-soft)" }} />
            <h3 className="text-base font-semibold" style={{ color: "var(--text-primary)" }}>Kandidaat bewerken</h3>
            <div className="grid grid-cols-2 gap-2">
              <Input placeholder="Voornaam *" value={bewerkForm.voornaam} onChange={e => setBewerkForm(p => ({ ...p, voornaam: e.target.value }))} />
              <Input placeholder="Achternaam *" value={bewerkForm.achternaam} onChange={e => setBewerkForm(p => ({ ...p, achternaam: e.target.value }))} />
            </div>
            <Input placeholder="E-mailadres *" type="email" value={bewerkForm.email} onChange={e => setBewerkForm(p => ({ ...p, email: e.target.value }))} />
            <Input placeholder="Telefoonnummer" value={bewerkForm.telefoon} onChange={e => setBewerkForm(p => ({ ...p, telefoon: e.target.value }))} />
            <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
              Let op: wijzigingen gelden alleen voor deze kandidaat. Contracten en uitnodigingen die al zijn klaargezet houden het oude e-mailadres totdat je een nieuwe link maakt.
            </p>
            <div className="flex gap-2 pt-2">
              <button onClick={() => setBewerkKandidaat(null)} className="flex-1 py-2.5 rounded-xl text-sm"
                style={{ border: "1px solid var(--planning-border-soft)", color: "var(--text-muted)" }}>Annuleren</button>
              <button onClick={bewerkOpslaan} disabled={saving}
                className="flex-1 py-2.5 rounded-xl text-sm font-semibold"
                style={{ background: "var(--accent)", color: "var(--on-accent)" }}>
                {saving ? "Opslaan…" : "Opslaan"}
              </button>
            </div>
          </div>
        </div>
      )}


      {/* Manager onderteken modal */}
      {signKandidaat && signContract && (
        <div className="fixed inset-0 z-[100] flex items-end justify-center" onClick={() => { setSignKandidaat(null); setSignContract(null); }}>
          <div className="absolute inset-0" style={{ background: "color-mix(in srgb, var(--text-primary) 35%, transparent)", backdropFilter: "blur(6px)" }} />
          <div className="relative w-full animate-in slide-in-from-bottom rounded-t-3xl p-5 space-y-4" style={{ maxWidth: 430, maxHeight: "85vh", overflowY: "auto", background: "var(--bg-surface)", border: "1px solid var(--planning-border-soft)", borderBottom: "none", paddingBottom: 40 }} onClick={e => e.stopPropagation()}>
            <div className="w-10 h-1 rounded-full mx-auto" style={{ background: "var(--planning-border-soft)" }} />
            <h3 className="text-base font-bold" style={{ color: "var(--text-primary)" }}>Contract ondertekenen</h3>
            <p className="text-xs" style={{ color: "var(--text-muted)" }}>
              {signKandidaat.voornaam} {signKandidaat.achternaam} · {signContract.contract_nummer}
            </p>

            <div className="space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>Jouw handtekening</p>

              {managerHt && !showCanvas ? (
                <>
                  <div className="rounded-xl p-2" style={{ background: "#fff", border: "1px solid var(--planning-border-soft)" }}>
                    <img src={managerHt} alt="Handtekening" style={{ width: "100%", height: 80, objectFit: "contain" }} />
                  </div>
                  <p className="text-[10px]" style={{ color: "var(--text-muted)" }}>Opgeslagen handtekening</p>
                  <label className="flex items-center gap-2 text-xs" style={{ color: "var(--text-muted)" }}>
                    <input type="checkbox" checked={useOpgeslagen} onChange={e => setUseOpgeslagen(e.target.checked)} />
                    Gebruik opgeslagen handtekening
                  </label>
                  <button onClick={() => setShowCanvas(true)} className="text-xs underline" style={{ color: "var(--accent)" }}>
                    Andere handtekening tekenen
                  </button>
                </>
              ) : (
                <>
                  {!managerHt && (
                    <div className="rounded-xl p-2.5" style={{ background: "var(--warn-light)", border: "1px solid var(--warn-border)" }}>
                      <p className="text-xs" style={{ color: "var(--warn-text)" }}>Je hebt nog geen handtekening opgeslagen. Teken hieronder.</p>
                    </div>
                  )}
                  <HandtekeningCanvas hoogte={150} onSave={(b64) => setNieuweHt(b64)} />
                  <label className="flex items-center gap-2 text-xs" style={{ color: "var(--text-muted)" }}>
                    <input type="checkbox" checked={saveHt} onChange={e => setSaveHt(e.target.checked)} />
                    Sla op voor toekomstige contracten
                  </label>
                </>
              )}
            </div>

            <Button onClick={voltooiContract} disabled={signing || (!(useOpgeslagen && managerHt && !showCanvas) && !nieuweHt)}
              className="w-full h-12 text-sm font-bold">
              {signing ? "Bezig…" : "Contract voltooien"}
            </Button>
          </div>
        </div>
      )}

      {/* Correctie modal */}
      {correctieKandidaat && correctieContract && (
        <div className="fixed inset-0 z-50 flex items-end justify-center" onClick={() => { setCorrectieContract(null); setCorrectieKandidaat(null); }}>
          <div className="absolute inset-0" style={{ background: "color-mix(in srgb, var(--text-primary) 35%, transparent)", backdropFilter: "blur(6px)" }} />
          <div className="relative w-full animate-in slide-in-from-bottom rounded-t-3xl p-5 space-y-4"
            style={{ maxWidth: 430, maxHeight: "85vh", overflowY: "auto", background: "var(--bg-surface)", border: "1px solid var(--planning-border-soft)", borderBottom: "none", paddingBottom: 40 }}
            onClick={e => e.stopPropagation()}>
            <div className="w-10 h-1 rounded-full mx-auto" style={{ background: "var(--planning-border-soft)" }} />
            <h3 className="text-base font-bold" style={{ color: "var(--text-primary)" }}>Correctie gevraagd</h3>
            <p className="text-xs" style={{ color: "var(--text-muted)" }}>
              {correctieKandidaat.voornaam} {correctieKandidaat.achternaam} · {correctieContract.contract_nummer}
            </p>

            {/* Berichten thread */}
            <div className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>Berichten</p>
              {correctieBerichten.length === 0 ? (
                <p className="text-xs" style={{ color: "var(--text-muted)" }}>Geen berichten</p>
              ) : (
                correctieBerichten.map(b => (
                  <div key={b.id} className="rounded-xl p-3 text-xs" style={{
                    background: b.richting === "kandidaat_naar_manager" ? "var(--danger-light)" : "rgba(110,155,255,0.1)",
                    border: `1px solid ${b.richting === "kandidaat_naar_manager" ? "var(--danger-border)" : "rgba(110,155,255,0.3)"}`,
                  }}>
                    <p className="font-semibold text-[10px] mb-1" style={{
                      color: b.richting === "kandidaat_naar_manager" ? "var(--danger)" : "var(--info)",
                    }}>
                      {b.richting === "kandidaat_naar_manager" ? "📨 Kandidaat" : "📤 Manager"}
                      {b.bericht_type === "correctie_verzoek" && " — Correctie verzoek"}
                      {b.bericht_type === "opnieuw_verstuurd" && " — Opnieuw verstuurd"}
                    </p>
                    {b.wat_klopt_niet?.length > 0 && (
                      <div className="flex flex-wrap gap-1 mb-1">
                        {b.wat_klopt_niet.map((item: string) => (
                          <span key={item} className="px-1.5 py-0.5 rounded text-[9px] font-medium"
                            style={{ background: "var(--bg-surface-2)", color: "var(--text-muted)" }}>
                            {CORRECTIE_LABELS[item] || item}
                          </span>
                        ))}
                      </div>
                    )}
                    {b.toelichting && (
                      <p style={{ color: "var(--text-muted)" }}>{b.toelichting}</p>
                    )}
                    <p className="text-[9px] mt-1" style={{ color: "var(--text-muted)" }}>
                      {new Date(b.aangemaakt_op).toLocaleDateString("nl-NL", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                    </p>
                  </div>
                ))
              )}
            </div>

            {/* Editable fields */}
            <div className="space-y-3">
              <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>Contract aanpassen</p>
              <Input placeholder="Naam" value={editFields.ot_naam} onChange={e => setEditFields(p => ({ ...p, ot_naam: e.target.value }))} />
              <Input placeholder="Handelsnaam" value={editFields.ot_handelsnaam} onChange={e => setEditFields(p => ({ ...p, ot_handelsnaam: e.target.value }))} />
              <Input placeholder="Adres" value={editFields.ot_adres} onChange={e => setEditFields(p => ({ ...p, ot_adres: e.target.value }))} />
              <div className="grid grid-cols-2 gap-2">
                <Input placeholder="Postcode" value={editFields.ot_postcode} onChange={e => setEditFields(p => ({ ...p, ot_postcode: e.target.value }))} />
                <Input placeholder="Stad" value={editFields.ot_stad} onChange={e => setEditFields(p => ({ ...p, ot_stad: e.target.value }))} />
              </div>
              <Input placeholder="KVK-nummer" value={editFields.ot_kvk} onChange={e => setEditFields(p => ({ ...p, ot_kvk: e.target.value }))} />
              <Input placeholder="BTW-nummer" value={editFields.ot_btw} onChange={e => setEditFields(p => ({ ...p, ot_btw: e.target.value }))} />
              <div>
                <label className="text-[11px] font-medium" style={{ color: "var(--text-muted)" }}>Uurtarief (€/uur)</label>
                <Input type="number" value={editFields.uurtarief} onChange={e => setEditFields(p => ({ ...p, uurtarief: e.target.value }))} className="mt-1" />
              </div>
            </div>

            <button onClick={opnieuwVersturen} disabled={resending}
              className="w-full py-3 rounded-2xl text-sm font-bold disabled:opacity-40"
              style={{ background: "linear-gradient(135deg, var(--accent), var(--accent-dark))", color: "#fff" }}>
              {resending ? "Versturen…" : "Aanpassen en nieuwe link maken"}
            </button>
          </div>
        </div>
      )}

      {/* FAB */}
      <button onClick={() => setShowNieuw(true)}
        className="fixed z-30 flex items-center justify-center rounded-full shadow-lg"
        style={{ bottom: 88, right: 20, width: 56, height: 56, background: "var(--accent)" }}>
        <UserPlus className="w-6 h-6 text-white" />
      </button>
    </PageShell>

    <AlertDialog open={!!wachtwoordKandidaat} onOpenChange={(o) => { if (!o && !invitingId) { setWachtwoordKandidaat(null); setNieuwWachtwoord(""); } }}>
      <AlertDialogContent style={{ background: "var(--bg-surface)", border: "1px solid var(--border)" }}>
        <AlertDialogHeader>
          <AlertDialogTitle>Account met wachtwoord aanmaken</AlertDialogTitle>
          <AlertDialogDescription>
            {wachtwoordKandidaat?.voornaam} {wachtwoordKandidaat?.achternaam} kan direct inloggen met <strong>{wachtwoordKandidaat?.email}</strong> en dit wachtwoord. Geef het wachtwoord zelf door.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <Input type="text" autoComplete="new-password" placeholder="Wachtwoord (minimaal 8 tekens)" value={nieuwWachtwoord} onChange={e => setNieuwWachtwoord(e.target.value)} />
        <AlertDialogFooter>
          <AlertDialogCancel disabled={!!invitingId}>Annuleren</AlertDialogCancel>
          <Button disabled={!!invitingId || nieuwWachtwoord.length < 8} onClick={async () => {
            if (wachtwoordKandidaat) { await inviteAccount(wachtwoordKandidaat, nieuwWachtwoord); }
          }}>
            {invitingId ? "Aanmaken…" : "Account aanmaken"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>


    <AlertDialog open={!!deleteConfirm} onOpenChange={(o) => !o && setDeleteConfirm(null)}>
      <AlertDialogContent style={{ background: "var(--bg-surface)", border: "1px solid var(--border)" }}>
        <AlertDialogHeader>
          <AlertDialogTitle style={{ color: "var(--danger)" }}>Kandidaat verwijderen</AlertDialogTitle>
          <AlertDialogDescription style={{ color: "var(--text-muted)" }}>
            Weet je zeker dat je <strong>{deleteConfirm?.voornaam} {deleteConfirm?.achternaam}</strong> wilt verwijderen? 
            Alle bijbehorende contracten en berichten worden ook verwijderd. Dit kan niet ongedaan worden gemaakt.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel style={{ background: "var(--bg-surface-2)", color: "var(--text-muted)", border: "1px solid var(--border)" }}>
            Annuleren
          </AlertDialogCancel>
          <AlertDialogAction onClick={() => deleteConfirm && verwijderKandidaat(deleteConfirm.id)} style={{ background: "var(--danger)", color: "#fff" }}>
            Ja, verwijderen
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    </>
  );
}
