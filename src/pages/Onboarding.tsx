import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/hooks/useProfile";
import { toast } from "sonner";
import { ArrowRight, BadgeCheck, Car, ChevronLeft, Check, Mail, Phone, User } from "lucide-react";
import { MonteurKaal } from "@/components/monteur/MonteurShell";
import { Groep, Invoer, Laden, Rij, Veld } from "@/components/monteur/MonteurUI";
import { CertificatenFormDonker } from "@/components/monteur/profiel/CertificatenFormDonker";

const DAGEN = [
  { key: 1, label: "Ma" }, { key: 2, label: "Di" }, { key: 3, label: "Wo" },
  { key: 4, label: "Do" }, { key: 5, label: "Vr" }, { key: 6, label: "Za" }, { key: 0, label: "Zo" },
];

const STAPPEN = ["Welkom", "Jouw gegevens", "Factuurgegevens", "Certificaten", "Vrije dagen"];
const TOTAL_STEPS = STAPPEN.length;

export default function Onboarding() {
  const navigate = useNavigate();
  const { session, user, roles } = useAuth();
  const { refetch: refetchProfile } = useProfile();
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(true);
  const [profileData, setProfileData] = useState<any>(null);
  
  const [form, setForm] = useState({ telefoon: "", adres: "", rijbewijs: false, noodcontact_naam: "", noodcontact_tel: "" });
  const [zzpForm, setZzpForm] = useState({ bedrijfsnaam: "", kvk_nummer: "", btw_nummer: "", iban: "", factuuradres: "", betalingstermijn: 30 });
  const [zzpErrors, setZzpErrors] = useState<Record<string, string>>({});
  const [vrijeDagen, setVrijeDagen] = useState<number[]>([]);

  const conceptKey = user ? `onboarding_concept_${user.id}` : null;
  const [conceptGeladen, setConceptGeladen] = useState(false);

  useEffect(() => {
    if (!user) return;
    loadProfile();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  // Save unsaved input so switching apps (or the phone reloading the page) doesn't lose it.
  useEffect(() => {
    if (!conceptKey || !conceptGeladen) return;
    try {
      sessionStorage.setItem(conceptKey, JSON.stringify({ step, form, zzpForm, vrijeDagen }));
    } catch { /* storage unavailable */ }
  }, [conceptKey, conceptGeladen, step, form, zzpForm, vrijeDagen]);

  const loadProfile = async () => {
    if (!user) return;
    const { data: profile } = await supabase.from("profiles").select("*").eq("user_id", user.id).single();
    let concept: any = null;
    try { concept = JSON.parse(sessionStorage.getItem(`onboarding_concept_${user.id}`) || "null"); } catch { concept = null; }
    if (profile) {
      setProfileData(profile);
      setForm({
        telefoon: (profile as any).telefoon || "",
        adres: (profile as any).adres || "",
        rijbewijs: (profile as any).rijbewijs || false,
        noodcontact_naam: (profile as any).noodcontact_naam || "",
        noodcontact_tel: (profile as any).noodcontact_tel || "",
        ...(concept?.form ?? {}),
      });
      setZzpForm({
        bedrijfsnaam: (profile as any).bedrijfsnaam || "",
        kvk_nummer: (profile as any).kvk_nummer || "",
        btw_nummer: (profile as any).btw_nummer || "",
        iban: (profile as any).iban || "",
        factuuradres: (profile as any).factuuradres || "",
        betalingstermijn: (profile as any).betalingstermijn || 30,
        ...(concept?.zzpForm ?? {}),
      });
      setVrijeDagen(Array.isArray(concept?.vrijeDagen) ? concept.vrijeDagen : (profile as any).vaste_vrije_dagen || []);
      if (typeof concept?.step === "number") setStep(concept.step);
    }
    setConceptGeladen(true);
    setLoading(false);
  };

  const saveStep2 = async () => {
    if (!profileData) return;
    await supabase.from("profiles").update({
      telefoon: form.telefoon,
      adres: form.adres,
      rijbewijs: form.rijbewijs,
      noodcontact_naam: form.noodcontact_naam || null,
      noodcontact_tel: form.noodcontact_tel || null,
    } as any).eq("id", profileData.id);
    setStep(3);
  };

  const validateZzp = (): boolean => {
    const e: Record<string, string> = {};
    if (zzpForm.kvk_nummer && !/^\d{8}$/.test(zzpForm.kvk_nummer.trim())) e.kvk_nummer = "8 cijfers vereist";
    if (zzpForm.btw_nummer && !/^NL\d{9}B\d{2}$/.test(zzpForm.btw_nummer.trim())) e.btw_nummer = "Format: NL123456789B01";
    if (zzpForm.iban) {
      const clean = zzpForm.iban.replace(/\s/g, "");
      if (!/^NL[A-Z0-9]+$/.test(clean)) e.iban = "Moet beginnen met NL";
    }
    // Required: kvk + iban
    if (!zzpForm.kvk_nummer.trim()) e.kvk_nummer = "KVK-nummer is verplicht";
    if (!zzpForm.iban.trim()) e.iban = "IBAN is verplicht";
    setZzpErrors(e);
    return Object.keys(e).length === 0;
  };

  const saveZzp = async () => {
    if (!profileData || !validateZzp()) return;
    await supabase.from("profiles").update({
      bedrijfsnaam: zzpForm.bedrijfsnaam.trim() || null,
      kvk_nummer: zzpForm.kvk_nummer.trim() || null,
      btw_nummer: zzpForm.btw_nummer.trim() || null,
      iban: zzpForm.iban.replace(/\s/g, "").trim() || null,
      factuuradres: zzpForm.factuuradres.trim() || null,
      betalingstermijn: zzpForm.betalingstermijn,
    } as any).eq("id", profileData.id);
    toast.success("Factuurgegevens opgeslagen ✓");
    setStep(4);
  };

  const skipZzp = () => {
    toast.info("Je kunt dit later invullen via je Profiel → ZZP gegevens");
    setStep(4);
  };

  const finish = async () => {
    if (!profileData) return;
    await supabase.from("profiles").update({
      vaste_vrije_dagen: vrijeDagen,
    } as any).eq("id", profileData.id);
    await supabase.functions.invoke("activate-account");
    localStorage.setItem("onboarding_done", "true");
    if (conceptKey) { try { sessionStorage.removeItem(conceptKey); } catch { /* ignore */ } }
    refetchProfile();
    toast.success("Je profiel is compleet! Welkom bij TerreVolt 🎉");
    navigate("/");
  };

  if (loading) return <MonteurKaal midden><Laden /></MonteurKaal>;

  const progress = (step / TOTAL_STEPS) * 100;
  const wisFout = (k: string) => { if (zzpErrors[k]) setZzpErrors((prev) => { const n = { ...prev }; delete n[k]; return n; }); };
  const kop = { fontSize: 20, fontWeight: 500 } as const;
  const uitleg = { fontSize: 15, color: "#C9DDF2", lineHeight: 1.5 } as const;

  return (
    <MonteurKaal>
      <div className="flex flex-col gap-5 pt-2">
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-3" style={{ minHeight: 44 }}>
            {step > 1
              ? <button type="button" onClick={() => setStep(step - 1)} className="md-link gap-1"><ChevronLeft size={18} strokeWidth={2} aria-hidden />Terug</button>
              : <span />}
            <span className="md-num" style={{ fontSize: 13, color: "#C9DDF2" }}>Stap {step} van {TOTAL_STEPS} · {STAPPEN[step - 1]}</span>
          </div>
          <div role="progressbar" aria-label="Voortgang onboarding" aria-valuemin={0} aria-valuemax={TOTAL_STEPS} aria-valuenow={step} style={{ height: 6, borderRadius: 9999, background: "#1A4675" }}>
            <div style={{ height: "100%", width: `${progress}%`, borderRadius: 9999, background: "#18A84A", transition: "width .3s ease-out" }} />
          </div>
        </div>

        <h1 style={{ fontSize: 28, fontWeight: 500, lineHeight: 1.2 }}>Welkom, {profileData?.full_name?.split(" ")[0]}!</h1>

        {step === 1 && (
          <div className="flex flex-col gap-4">
            <p style={uitleg}>Je account is aangemaakt door je manager. Laten we je profiel even completeren. Dit duurt minder dan 2 minuten.</p>
            <Groep>
              <Rij icon={User} titel={profileData?.full_name} meta="Naam" />
              <Rij icon={Mail} titel={user?.email} meta="E-mail" />
              <Rij icon={BadgeCheck} titel={<span className="capitalize">{roles[0] || "medewerker"}</span>} meta="Rol" />
              {profileData?.telefoon && <Rij icon={Phone} titel={profileData.telefoon} meta="Telefoon" />}
            </Groep>
            <button type="button" onClick={() => setStep(2)} className="md-btn-primair w-full">Starten <ArrowRight size={20} strokeWidth={2} aria-hidden /></button>
          </div>
        )}

        {step === 2 && (
          <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); saveStep2(); }}>
            <h2 style={kop}>Jouw gegevens controleren</h2>
            <Veld id="ob-telefoon" label="Telefoonnummer"><Invoer id="ob-telefoon" type="tel" autoComplete="tel" value={form.telefoon} onChange={(e) => setForm({ ...form, telefoon: e.target.value })} placeholder="06-12345678" /></Veld>
            <Veld id="ob-adres" label="Adres"><Invoer id="ob-adres" autoComplete="street-address" value={form.adres} onChange={(e) => setForm({ ...form, adres: e.target.value })} placeholder="Straat 1, Stad" /></Veld>
            <div className="md-groep">
              <button type="button" role="switch" aria-checked={form.rijbewijs} className="md-rij" onClick={() => setForm({ ...form, rijbewijs: !form.rijbewijs })}>
                <span className="md-tegel"><Car size={18} strokeWidth={2} color="#C9DDF2" aria-hidden /></span>
                <span className="flex-1" style={{ fontSize: 15, fontWeight: 500 }}>Rijbewijs</span>
                <span aria-hidden style={{ width: 52, height: 32, borderRadius: 9999, background: form.rijbewijs ? "#18A84A" : "#1A4675", padding: 4, transition: "background .15s" }}>
                  <span style={{ display: "block", width: 24, height: 24, borderRadius: 9999, background: "#fff", transform: form.rijbewijs ? "translateX(20px)" : "none", transition: "transform .15s" }} />
                </span>
              </button>
            </div>
            <Veld id="ob-nood-naam" label="Noodcontact naam"><Invoer id="ob-nood-naam" value={form.noodcontact_naam} onChange={(e) => setForm({ ...form, noodcontact_naam: e.target.value })} placeholder="Naam" /></Veld>
            <Veld id="ob-nood-tel" label="Noodcontact telefoon"><Invoer id="ob-nood-tel" type="tel" value={form.noodcontact_tel} onChange={(e) => setForm({ ...form, noodcontact_tel: e.target.value })} placeholder="06-12345678" /></Veld>
            <button type="submit" className="md-btn-primair w-full">Opslaan en volgende <ArrowRight size={20} strokeWidth={2} aria-hidden /></button>
          </form>
        )}

        {step === 3 && (
          <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); saveZzp(); }}>
            <h2 style={kop}>Jouw ZZP gegevens</h2>
            <p style={uitleg}>TerreVolt heeft deze gegevens nodig om een inkooporder op jouw naam te kunnen opstellen. Je ontvangt dit document als basis voor je factuur.</p>
            <div className="md-groep p-4">
              <p style={{ fontSize: 15, fontWeight: 500 }}>Wat is een inkooporder?</p>
              <p style={{ ...uitleg, marginTop: 4 }}>Als jouw uren zijn goedgekeurd, maakt TerreVolt een inkooporder voor je aan. Jij stuurt daarna een factuur naar TerreVolt op basis van dat document.</p>
            </div>
            <Veld id="ob-bedrijf" label="Bedrijfsnaam" hint="Of je volledige naam als je geen apart bedrijf hebt">
              <Invoer id="ob-bedrijf" autoComplete="organization" value={zzpForm.bedrijfsnaam} onChange={(e) => setZzpForm({ ...zzpForm, bedrijfsnaam: e.target.value })} placeholder="Hassan el Garrat Elektrotechniek" />
            </Veld>
            <Veld id="ob-kvk" label="KVK-nummer *" hint="8 cijfers, te vinden op kvk.nl" fout={zzpErrors.kvk_nummer}>
              <Invoer id="ob-kvk" className="md-num" inputMode="numeric" value={zzpForm.kvk_nummer} fout={!!zzpErrors.kvk_nummer} onChange={(e) => { setZzpForm({ ...zzpForm, kvk_nummer: e.target.value }); wisFout("kvk_nummer"); }} placeholder="12345678" />
            </Veld>
            <Veld id="ob-btw" label="BTW-nummer" hint="Te vinden op kvk.nl of belastingdienst.nl (optioneel)" fout={zzpErrors.btw_nummer}>
              <Invoer id="ob-btw" className="md-num" value={zzpForm.btw_nummer} fout={!!zzpErrors.btw_nummer} onChange={(e) => { setZzpForm({ ...zzpForm, btw_nummer: e.target.value }); wisFout("btw_nummer"); }} placeholder="NL123456789B01" />
            </Veld>
            <Veld id="ob-iban" label="IBAN *" hint="Bankrekening waarop je betaald wilt worden" fout={zzpErrors.iban}>
              <Invoer id="ob-iban" className="md-num" value={zzpForm.iban} fout={!!zzpErrors.iban} onChange={(e) => { setZzpForm({ ...zzpForm, iban: e.target.value }); wisFout("iban"); }} placeholder="NL49INGB0113028776" />
            </Veld>
            <Veld id="ob-factuuradres" label="Factuuradres" hint="Laat leeg als hetzelfde als je woonadres">
              <Invoer id="ob-factuuradres" value={zzpForm.factuuradres} onChange={(e) => setZzpForm({ ...zzpForm, factuuradres: e.target.value })} placeholder="Zelfde als woonadres" />
            </Veld>
            <div className="flex flex-col gap-1.5">
              <span id="ob-termijn" style={{ fontSize: 13, color: "#C9DDF2" }}>Betalingstermijn</span>
              <div role="radiogroup" aria-labelledby="ob-termijn" className="grid grid-cols-3 gap-1 p-1" style={{ background: "#123459", borderRadius: 16 }}>
                {[14, 21, 30].map((d) => {
                  const aan = zzpForm.betalingstermijn === d;
                  return <button key={d} type="button" role="radio" aria-checked={aan} onClick={() => setZzpForm({ ...zzpForm, betalingstermijn: d })} className="md-num" style={{ minHeight: 48, borderRadius: 12, fontSize: 15, fontWeight: 500, background: aan ? "#18A84A" : "transparent", color: aan ? "#081C33" : "#fff" }}>{d} dagen</button>;
                })}
              </div>
            </div>
            <button type="submit" className="md-btn-primair w-full">Opslaan en doorgaan <ArrowRight size={20} strokeWidth={2} aria-hidden /></button>
            <button type="button" onClick={skipZzp} className="md-btn-sec w-full">Overslaan</button>
          </form>
        )}

        {step === 4 && profileData && (
          <div className="flex flex-col gap-4">
            <h2 style={kop}>Jouw certificaten</h2>
            <p style={uitleg}>Vink aan welke certificaten je hebt en voeg de geldigheidsdata toe.</p>
            <CertificatenFormDonker medewerkerId={profileData.id} onSaved={() => setStep(5)} onCancel={() => setStep(5)} />
          </div>
        )}

        {step === 5 && (
          <div className="flex flex-col gap-4">
            <h2 style={kop}>Vaste vrije dagen</h2>
            <p style={uitleg}>Welke dagen ben je standaard niet beschikbaar?</p>
            <div role="group" aria-label="Vaste vrije dagen" className="grid grid-cols-7 gap-1.5">
              {DAGEN.map((d) => {
                const active = vrijeDagen.includes(d.key);
                return (
                  <button key={d.key} type="button" aria-pressed={active} onClick={() => setVrijeDagen(active ? vrijeDagen.filter((v) => v !== d.key) : [...vrijeDagen, d.key])}
                    style={{ minHeight: 52, borderRadius: 12, fontSize: 15, fontWeight: 500, background: active ? "#18A84A" : "#123459", color: active ? "#081C33" : "#fff" }}>{d.label}</button>
                );
              })}
            </div>
            <button type="button" onClick={finish} className="md-btn-primair w-full"><Check size={20} strokeWidth={2} aria-hidden /> Voltooien</button>
          </div>
        )}
      </div>
    </MonteurKaal>
  );
}
