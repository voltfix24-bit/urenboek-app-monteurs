import { foutTekst } from "@/lib/foutmelding";
import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { ArrowRight, ChevronLeft, Mail, ShieldCheck, User } from "lucide-react";
import { MonteurKaal } from "@/components/monteur/MonteurShell";
import { Groep, Invoer, Laden, Rij, Veld } from "@/components/monteur/MonteurUI";

export default function Setup() {
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [setupDone, setSetupDone] = useState(false);
  const [form, setForm] = useState({ firstName: "", lastName: "", email: "", password: "", passwordConfirm: "" });
  const [confirmed, setConfirmed] = useState(false);

  useEffect(() => {
    checkSetup();
  }, []);

  const checkSetup = async () => {
    // app_setup is readable by anon - check setup_done
    const { data: setup } = await supabase.from("app_setup" as any).select("setup_done").limit(1).maybeSingle() as any;
    if (setup?.setup_done) {
      setSetupDone(true);
    }
    // Also try to check user_roles (only works if authenticated)
    const { data: roles } = await supabase.from("user_roles").select("id").eq("role", "manager" as any).limit(1);
    if (roles && roles.length > 0) {
      setSetupDone(true);
    }
    setLoading(false);
  };

  useEffect(() => {
    if (!loading && setupDone) {
      toast.info("Er is al een manageraccount. Log in om door te gaan.");
      navigate("/login");
    }
  }, [loading, setupDone, navigate]);

  const fullName = `${form.firstName} ${form.lastName}`.trim();

  const passwordStrength = () => {
    const p = form.password;
    if (p.length < 8) return { label: "Te kort", color: "var(--danger)" };
    const hasNumbers = /\d/.test(p);
    const hasSpecial = /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(p);
    if (hasSpecial && hasNumbers) return { label: "Sterk", color: "var(--accent)" };
    if (hasNumbers) return { label: "Goed", color: "var(--accent)" };
    return { label: "Matig", color: "var(--warn-text)" };
  };

  const isStep1Valid = form.firstName && form.lastName && form.email && form.password.length >= 8 && form.password === form.passwordConfirm;

  const handleSubmit = async () => {
    setSubmitting(true);
    try {
      const res = await supabase.functions.invoke("setup-first-manager", {
        body: { email: form.email, password: form.password, fullName },
      });
      const data = res.data;
      const error = res.error;
      // When edge function returns non-2xx, data may contain the error message
      const errorMsg = foutTekst(data?.error || error, "Het account is niet aangemaakt. Probeer het opnieuw.");
      if (error || data?.error) {
        toast.error(errorMsg);
        setSubmitting(false);
        return;
      }

      // Auto-login
      const { error: loginError } = await supabase.auth.signInWithPassword({
        email: form.email, password: form.password,
      });
      if (loginError) {
        toast.error("Je account is aangemaakt, maar automatisch inloggen lukte niet. Log zelf in.");
        navigate("/login");
      } else {
        toast.success("Je account is aangemaakt.");
        navigate("/dashboard");
      }
    } catch {
      toast.error("Het account is niet aangemaakt. Controleer je verbinding en probeer het opnieuw.");
    }
    setSubmitting(false);
  };

  if (loading) return <MonteurKaal midden><Laden /></MonteurKaal>;

  const strength = passwordStrength();
  const sterkte = strength.label === "Te kort" ? 25 : strength.label === "Matig" ? 50 : strength.label === "Goed" ? 75 : 100;
  const ongelijk = !!form.passwordConfirm && form.password !== form.passwordConfirm;
  const zet = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  return (
    <MonteurKaal>
      <div className="flex flex-col gap-5 pt-4">
        <div>
          <h1 style={{ fontSize: 28, fontWeight: 500, lineHeight: 1.2 }}>Welkom bij TerreVolt Werkboek</h1>
          <p style={{ fontSize: 15, color: "#C9DDF2", marginTop: 8 }}>Maak het eerste manageraccount aan.</p>
        </div>
        <p className="md-num" style={{ fontSize: 13, color: "#9DB8D6" }}>Stap {step} van 2 · {step === 1 ? "Jouw gegevens" : "Bevestigen"}</p>

        {step === 1 && (
          <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); if (isStep1Valid) setStep(2); }}>
            <div className="grid grid-cols-2 gap-3">
              <Veld id="setup-voornaam" label="Voornaam"><Invoer id="setup-voornaam" autoComplete="given-name" value={form.firstName} onChange={zet("firstName")} placeholder="Jan" /></Veld>
              <Veld id="setup-achternaam" label="Achternaam"><Invoer id="setup-achternaam" autoComplete="family-name" value={form.lastName} onChange={zet("lastName")} placeholder="Jansen" /></Veld>
            </div>
            <Veld id="setup-email" label="E-mailadres"><Invoer id="setup-email" type="email" autoComplete="email" value={form.email} onChange={zet("email")} placeholder="jan@terrevolt.nl" /></Veld>
            <Veld id="setup-wachtwoord" label="Wachtwoord" hint="Minimaal 8 tekens">
              <Invoer id="setup-wachtwoord" type="password" autoComplete="new-password" value={form.password} onChange={zet("password")} />
            </Veld>
            {form.password && (
              <div className="flex items-center gap-2" aria-live="polite">
                <div className="flex-1 overflow-hidden" style={{ height: 6, borderRadius: 9999, background: "#1A4675" }}>
                  <div style={{ height: "100%", width: `${sterkte}%`, borderRadius: 9999, background: sterkte <= 25 ? "#FF9C9C" : sterkte === 50 ? "#F5B400" : "#7BD99A", transition: "width .3s" }} />
                </div>
                <span style={{ fontSize: 13, color: "#C9DDF2" }}>{strength.label}</span>
              </div>
            )}
            <Veld id="setup-herhaal" label="Wachtwoord herhalen" fout={ongelijk ? "Wachtwoorden komen niet overeen" : null}>
              <Invoer id="setup-herhaal" type="password" autoComplete="new-password" value={form.passwordConfirm} onChange={zet("passwordConfirm")} fout={ongelijk} />
            </Veld>
            <button type="submit" disabled={!isStep1Valid} className="md-btn-primair w-full">Volgende <ArrowRight size={20} strokeWidth={2} aria-hidden /></button>
          </form>
        )}

        {step === 2 && (
          <div className="flex flex-col gap-4">
            <Groep kop="Samenvatting">
              <Rij icon={User} titel={fullName} meta="Naam" />
              <Rij icon={Mail} titel={form.email} meta="E-mail" />
              <Rij icon={ShieldCheck} titel="Manager" meta="Rol" />
            </Groep>
            <label className="md-groep flex items-center gap-3 p-4" style={{ minHeight: 56, cursor: "pointer" }}>
              <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} style={{ width: 22, height: 22, accentColor: "#18A84A" }} />
              <span style={{ fontSize: 15, lineHeight: 1.4 }}>Ik ben de eerste beheerder van TerreVolt Werkboek</span>
            </label>
            <div className="flex gap-2">
              <button type="button" onClick={() => setStep(1)} className="md-btn-sec flex-1"><ChevronLeft size={18} strokeWidth={2} aria-hidden /> Terug</button>
              <button type="button" onClick={handleSubmit} disabled={!confirmed || submitting} className="md-btn-primair flex-1">{submitting ? "Bezig…" : "Account aanmaken"}</button>
            </div>
          </div>
        )}

        <button type="button" onClick={() => navigate("/login")} className="md-link self-center">Al een account? Inloggen</button>
      </div>
    </MonteurKaal>
  );
}
