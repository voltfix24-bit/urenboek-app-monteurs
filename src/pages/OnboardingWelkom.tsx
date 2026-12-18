import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/hooks/useProfile";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { mutate } from "@/lib/supabaseHelpers";
import { ArrowRight, Check, CheckCircle2, ChevronRight, Download, Hourglass } from "lucide-react";
import { MonteurKaal } from "@/components/monteur/MonteurShell";
import { FoutBlok, Laden, LetOp, Pil } from "@/components/monteur/MonteurUI";
import { CONTRACT_STATUS_CONFIG } from "@/lib/contractStatus";

interface OnboardingProfile {
  id: string;
  full_name: string;
  telefoon: string;
  adres: string;
  geboortedatum: string | null;
  rijbewijs: boolean;
  vaste_vrije_dagen: number[];
  onboarding_voltooid: boolean;
  onboarding_voltooid_op: string | null;
  account_status: string;
}

export default function OnboardingWelkom() {
  const { user } = useAuth();
  const { profileId, refetch: refetchProfileCtx } = useProfile();
  const navigate = useNavigate();
  const [profile, setProfile] = useState<OnboardingProfile | null>(null);
  const [certCount, setCertCount] = useState(0);
  const [contract, setContract] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [afronden, setAfronden] = useState(false);

  const fetchData = useCallback(async () => {
    if (!user || !profileId) return;
    const [{ data: p }, { count: cc }, { data: c }] = await Promise.all([
      supabase.from("profiles").select("id, full_name, telefoon, adres, geboortedatum, rijbewijs, vaste_vrije_dagen, onboarding_voltooid, onboarding_voltooid_op, account_status").eq("user_id", user.id).single(),
      supabase.from("certificaten").select("id", { count: "exact", head: true }).eq("medewerker_id", profileId),
      supabase.from("contracten").select("id, contract_nummer, status, pdf_path, startdatum, einddatum").eq("profiel_id", profileId).in("status", ["ondertekend_beiden", "ondertekend_ot"]).order("aangemaakt_op", { ascending: false }).limit(1).maybeSingle(),
    ]);
    if (p) setProfile(p as any);
    setCertCount(cc || 0);
    setContract(c);
    setLoading(false);
  }, [user, profileId]);

  useEffect(() => { fetchData(); }, [fetchData]);

  if (loading) return <MonteurKaal midden><Laden /></MonteurKaal>;
  if (!profile) return (
    <MonteurKaal midden>
      <FoutBlok tekst="Je gegevens konden niet worden geladen. Controleer je verbinding." onOpnieuw={() => { setLoading(true); fetchData(); }} />
    </MonteurKaal>
  );

  const voornaam = profile.full_name.split(" ")[0];

  // Step completion
  const stap1 = !!(profile.geboortedatum && profile.telefoon && profile.adres);
  const stap2 = certCount >= 1;
  const stap3 = true; // vaste_vrije_dagen always has a default
  const stap4 = profile.onboarding_voltooid;

  const stappen = [stap1, stap2, stap3, stap4];
  const voltooid = stappen.filter(Boolean).length;
  const percentage = Math.round((voltooid / 4) * 100);
  const allesKlaar = stap1 && stap2 && stap3;

  const handleAfronden = async () => {
    if (!profile) return;
    setAfronden(true);
    if (!await mutate(supabase.from("profiles").update({
      onboarding_voltooid: true,
      onboarding_voltooid_op: new Date().toISOString(),
    } as any).eq("id", profile.id))) { setAfronden(false); return; }

    // Notify managers
    const { data: managers } = await supabase.from("user_roles").select("user_id").eq("role", "manager");
    if (managers) {
      for (const m of managers) {
        const { data: mp } = await supabase.from("profiles").select("id").eq("user_id", m.user_id).single();
        if (mp) {
          await supabase.from("mededelingen").insert({
            titel: `${profile.full_name} heeft profiel afgerond`,
            inhoud: `${profile.full_name} heeft het profiel afgerond. Controleer de gegevens en certificaten en activeer daarna het account.`,
            verzonden_door: profile.id,
            ontvanger_type: "persoon",
            ontvanger_id: mp.id,
            urgentie: "urgent",
          });
        }
      }
    }
    toast.success("Profiel afgerond. Je manager heeft een bericht gekregen.");
    setAfronden(false);
    fetchData();
    refetchProfileCtx();
  };

  async function downloadPdf() {
    if (!contract?.pdf_path) return;
    const newWin = window.open("", "_blank");
    const { data, error } = await supabase.storage.from("contracten").createSignedUrl(contract.pdf_path, 3600);
    if (error || !data?.signedUrl) {
      if (newWin) newWin.close();
      return;
    }
    if (newWin) newWin.location.href = data.signedUrl;
    else window.location.href = data.signedUrl;
  }

  const stappenData = [
    { label: "Persoonlijke gegevens", sub: "Naam, adres, geboortedatum", compleet: stap1, link: "/profiel" },
    { label: "Certificaten", sub: "Bijvoorbeeld VCA of BEI", compleet: stap2, link: "/profiel?deel=certificaten" },
    { label: "Beschikbaarheid", sub: "Vaste vrije dagen, rijbewijs", compleet: stap3, link: "/profiel" },
  ];

  const Nummer = ({ klaar, n }: { klaar: boolean; n: number }) => (
    <span aria-hidden className="md-num inline-flex items-center justify-center shrink-0" style={{ width: 36, height: 36, borderRadius: 11, background: klaar ? "#18A84A" : "#1A4675", color: klaar ? "#081C33" : "#C9DDF2", fontSize: 15, fontWeight: 500 }}>
      {klaar ? <Check size={18} strokeWidth={2.5} /> : n}
    </span>
  );
  const contractCfg = contract ? CONTRACT_STATUS_CONFIG[contract.status] : null;

  return (
    <MonteurKaal>
      <div className="flex flex-col gap-5 pt-2">
        <div>
          <h1 style={{ fontSize: 28, fontWeight: 500, lineHeight: 1.2 }}>Welkom, {voornaam}!</h1>
          <p style={{ fontSize: 15, color: "#C9DDF2", marginTop: 6 }}>Rond je profiel af. Daarna keurt een manager je account goed.</p>
        </div>

        <div className="md-groep p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between md-num">
            <span style={{ fontSize: 15, color: "#C9DDF2" }}>{voltooid} van 4 stappen klaar</span>
            <span style={{ fontSize: 17, fontWeight: 500 }}>{percentage}%</span>
          </div>
          <div role="progressbar" aria-label="Voortgang" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percentage} style={{ height: 8, borderRadius: 9999, background: "#1A4675" }}>
            <div style={{ height: "100%", width: `${percentage}%`, borderRadius: 9999, background: "#18A84A", transition: "width .5s" }} />
          </div>
        </div>

        <div className="md-groep">
          {stappenData.map((st, i) => (
            <button key={i} type="button" className="md-rij" onClick={() => navigate(st.link)} aria-label={`${st.label}${st.compleet ? ", compleet" : ", nog invullen"}`}>
              <Nummer klaar={st.compleet} n={i + 1} />
              <span className="flex-1 min-w-0">
                <span className="block" style={{ fontSize: 15, fontWeight: 500 }}>{st.label}</span>
                <span className="block" style={{ fontSize: 13, color: "#9DB8D6" }}>{st.sub}</span>
              </span>
              <ChevronRight size={18} strokeWidth={2} color="#9DB8D6" aria-hidden />
            </button>
          ))}
          <div className="md-rij" style={{ flexDirection: "column", alignItems: "stretch", gap: 12 }}>
            <div className="flex items-center gap-3">
              <Nummer klaar={stap4} n={4} />
              <span className="flex-1 min-w-0">
                <span className="block" style={{ fontSize: 15, fontWeight: 500 }}>Profiel afronden</span>
                <span className="block" style={{ fontSize: 13, color: "#9DB8D6" }}>{stap4 ? "Afgerond, wacht op goedkeuring" : allesKlaar ? "Klaar om in te dienen" : "Rond eerst stap 1 tot en met 3 af"}</span>
              </span>
            </div>
            {!stap4 && allesKlaar && <button type="button" onClick={handleAfronden} disabled={afronden} className="md-btn-primair w-full">{afronden ? "Bezig…" : "Afronden"}</button>}
          </div>
        </div>

        {!profile.onboarding_voltooid ? (
          <LetOp icon={Hourglass}>
            <p style={{ fontWeight: 500 }}>Je account is nog niet actief</p>
            <p style={{ color: "#C9DDF2" }}>Vul alle stappen in. Daarna kan je manager je account goedkeuren.</p>
          </LetOp>
        ) : profile.account_status === "onboarding" ? (
          <div className="md-groep p-4 flex items-start gap-3">
            <CheckCircle2 size={20} strokeWidth={2} color="#85B7EB" className="shrink-0 mt-0.5" aria-hidden />
            <div>
              <p style={{ fontSize: 15, fontWeight: 500 }}>Profiel afgerond</p>
              <p style={{ fontSize: 15, color: "#C9DDF2", lineHeight: 1.45 }}>Je manager controleert je gegevens. Je krijgt een bericht zodra je account actief is.</p>
            </div>
          </div>
        ) : null}

        {contract && (
          <section>
            <h2 className="md-kop" style={{ marginTop: 0 }}>Contract</h2>
            <div className="md-groep p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="md-num" style={{ fontSize: 15 }}>{contract.contract_nummer}</span>
                {contractCfg && <Pil soort={contract.status === "ondertekend_beiden" ? "goedgekeurd" : "neutraal"}>{contractCfg.label}</Pil>}
              </div>
              {contract.pdf_path && <button type="button" onClick={downloadPdf} className="md-btn-sec w-full"><Download size={18} strokeWidth={2} aria-hidden /> Contract downloaden (pdf)</button>}
            </div>
          </section>
        )}

        <button type="button" className="md-btn-sec w-full" onClick={() => {
          if (!profile.onboarding_voltooid && profile.account_status === "onboarding") {
            toast("Je account is nog niet actief. Je kunt nog niet worden ingepland en nog geen uren boeken.");
          }
          navigate("/");
        }}>Naar Werkboek <ArrowRight size={18} strokeWidth={2} aria-hidden /></button>
      </div>
    </MonteurKaal>
  );
}
