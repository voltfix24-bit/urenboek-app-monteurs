import { foutTekst } from "@/lib/foutmelding";
import { useNavigate } from "react-router-dom";
import { DEV_MODE, DEV_USERS, DevUser, setDevUser } from "@/hooks/useAuth";
import { useState, useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { usePasskeyStatus } from "@/hooks/usePasskeyStatus";
import { classifyPasskeyError, isEchteSessie, PASSKEY_FOUTTEKST, PASSKEY_ORIGIN } from "@/lib/passkeys";
import { toast } from "sonner";
import { ArrowRight, ChevronLeft, ChevronRight, Eye, EyeOff, KeyRound, Mail, MailCheck, ScanFace, User } from "lucide-react";
import { MonteurKaal, TerreVoltLogo } from "@/components/monteur/MonteurShell";
import { Invoer, Veld, Groep, Rij, LetOp } from "@/components/monteur/MonteurUI";

function DevLoginPicker() {
  const selectUser = (devUser: DevUser) => {
    setDevUser(devUser);
    window.location.href = "/";
  };
  return (
    <MonteurKaal kop={false} midden>
      <div className="flex flex-col gap-5">
        <div className="flex flex-col items-center gap-2"><TerreVoltLogo groot /><p style={{ fontSize: 15, color: "#C9DDF2" }}>Werkboek · ontwikkelmodus</p></div>
        <LetOp>Dev-modus: geen echte authenticatie</LetOp>
        <Groep kop="Kies een rol">
          {DEV_USERS.map((devUser) => <Rij key={devUser.id} icon={User} titel={devUser.label} meta={devUser.fullName} onClick={() => selectUser(devUser)} chevron />)}
        </Groep>
      </div>
    </MonteurKaal>
  );
}

export function RealLoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [toonWachtwoord, setToonWachtwoord] = useState(false);
  
  const [showForgot, setShowForgot] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotLoading, setForgotLoading] = useState(false);
  const [noManagers, setNoManagers] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const navigate = useNavigate();


  useEffect(() => {
    const checkManagers = async () => {
      const { data: setup } = await supabase.from("app_setup" as any).select("setup_done").limit(1).maybeSingle() as any;
      if (setup?.setup_done) return;
      const { data } = await supabase.from("user_roles").select("id").eq("role", "manager" as any).limit(1);
      if (!data || data.length === 0) setNoManagers(true);
    };
    checkManagers();
  }, []);

  // One sign-in action at a time (password or passkey), also on rapid clicks.
  const [inlog, setInlog] = useState<null | "wachtwoord" | "passkey">(null);
  const inlogRef = useRef(false);
  const loading = inlog === "wachtwoord";
  const passkeyBezig = inlog === "passkey";
  const claim = (soort: "wachtwoord" | "passkey") => {
    if (inlogRef.current) return false;
    inlogRef.current = true; setInlog(soort);
    return true;
  };
  const release = () => { inlogRef.current = false; setInlog(null); };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!claim("wachtwoord")) return;
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) toast.error(foutTekst(error, "Inloggen lukte niet. Controleer je e-mailadres en wachtwoord en probeer het opnieuw."));
      else navigate("/");
    } catch (err) {
      toast.error(foutTekst(err, "Inloggen lukte niet. Probeer het opnieuw."));
    } finally {
      release();
    }
  };

  const passkeyStatus = usePasskeyStatus();
  const handlePasskey = async () => {
    if (passkeyStatus !== "beschikbaar" || !claim("passkey")) return;
    try {
      const { data, error } = await supabase.auth.signInWithPasskey();
      if (error || !isEchteSessie(data)) {
        if (!error && data?.session) await supabase.auth.signOut({ scope: "local" });
        const soort = error ? classifyPasskeyError(error) : "server";
        if (soort === "geannuleerd") toast(PASSKEY_FOUTTEKST.geannuleerd);
        else toast.error(PASSKEY_FOUTTEKST[soort]);
        return;
      }
      navigate("/");
    } catch (err) {
      const soort = classifyPasskeyError(err);
      if (soort === "geannuleerd") toast(PASSKEY_FOUTTEKST.geannuleerd);
      else toast.error(PASSKEY_FOUTTEKST[soort]);
    } finally {
      release();
    }
  };


  const handleForgotPassword = async () => {
    if (!forgotEmail) return;
    setForgotLoading(true);
    const { error } = await supabase.auth.resetPasswordForEmail(forgotEmail, {
      redirectTo: window.location.origin + "/reset-password",
    });
    // Neutraal: we laten niet zien of er een account bij dit e-mailadres hoort.
    const tekst = error ? foutTekst(error, "") : "";
    if (/te vaak|Geen verbinding/.test(tekst)) toast.error(tekst);
    else setResetSent(true);
    setForgotLoading(false);
  };

  // ── E-mail verstuurd ──
  if (resetSent) {
    const terug = () => { setResetSent(false); setShowForgot(false); };
    return (
      <MonteurKaal midden>
        <div className="flex flex-col gap-5">
          <span className="md-tegel self-start" style={{ width: 56, height: 56, borderRadius: 18, background: "rgba(24,168,74,0.18)" }}><MailCheck size={28} strokeWidth={2} color="#7BD99A" aria-hidden /></span>
          <div>
            <h1 style={{ fontSize: 28, fontWeight: 500, lineHeight: 1.2 }}>Kijk in je e-mail</h1>
            <p style={{ fontSize: 15, color: "#C9DDF2", lineHeight: 1.5, marginTop: 8 }}>Als dit e-mailadres bij ons bekend is, krijg je een e-mail met een link om een nieuw wachtwoord te kiezen. Kijk ook in je spammap.</p>
          </div>
          <Groep><Rij icon={Mail} titel={forgotEmail} meta="Ingevuld e-mailadres" /></Groep>
          <button type="button" className="md-btn-primair w-full" onClick={terug}>Terug naar inloggen <ArrowRight size={20} strokeWidth={2} aria-hidden /></button>
          <button type="button" className="md-btn-sec w-full" onClick={handleForgotPassword} disabled={forgotLoading}>{forgotLoading ? "Bezig…" : "Opnieuw versturen"}</button>
        </div>
      </MonteurKaal>
    );
  }

  // ── Wachtwoord vergeten ──
  if (showForgot) {
    return (
      <MonteurKaal midden>
        <form className="flex flex-col gap-5" onSubmit={(e) => { e.preventDefault(); handleForgotPassword(); }}>
          <button type="button" className="md-link self-start gap-1" onClick={() => setShowForgot(false)}><ChevronLeft size={18} strokeWidth={2} aria-hidden />Terug naar inloggen</button>
          <div>
            <h1 style={{ fontSize: 28, fontWeight: 500, lineHeight: 1.2 }}>Wachtwoord vergeten?</h1>
            <p style={{ fontSize: 15, color: "#C9DDF2", lineHeight: 1.5, marginTop: 8 }}>Vul het e-mailadres in waarmee je inlogt. Je krijgt een e-mail met een link om een nieuw wachtwoord te kiezen.</p>
          </div>
          <Veld id="herstel-email" label="E-mailadres">
            <Invoer id="herstel-email" type="email" autoComplete="email" inputMode="email" value={forgotEmail} onChange={(e) => setForgotEmail(e.target.value)} placeholder="naam@terrevolt.nl" />
          </Veld>
          <button type="submit" className="md-btn-primair w-full" disabled={forgotLoading || !forgotEmail}>{forgotLoading ? "Bezig…" : "Link versturen"}</button>
        </form>
      </MonteurKaal>
    );
  }

  return (
    <MonteurKaal kop={false} watermerk={false} inhoudStijl={{ paddingTop: "max(112px, calc(env(safe-area-inset-top, 0px) + 56px))", paddingLeft: 24, paddingRight: 24, paddingBottom: "calc(16px + env(safe-area-inset-bottom, 0px))" }}>
      <div className="flex flex-col gap-4">
        <div className="flex flex-col items-center text-center" style={{ marginBottom: 24 }}>
          <img src="/app-icon-512.png?v=3" width={84} height={84} alt="" aria-hidden="true" style={{ width: 84, height: 84, borderRadius: 19, boxShadow: "0 10px 24px rgba(3,10,22,0.45)" }} />
          <h1 style={{ fontSize: 30, fontWeight: 600, lineHeight: 1.15, letterSpacing: "-0.01em", marginTop: 22 }}>Werkboek</h1>
          <p style={{ fontSize: 15, color: "#C9DDF2", lineHeight: 1.5, maxWidth: 290, textWrap: "balance", marginTop: 8 }}>Bekijk je planning en vul per klus je uren of aantallen in.</p>
        </div>

        {noManagers && (
          <Groep>
            <Rij icon={KeyRound} titel="Eerste keer hier?" meta="Maak het eerste manageraccount aan" onClick={() => navigate("/setup")} chevron />
          </Groep>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <Veld id="inlog-email" label="E-mailadres">
            <Invoer id="inlog-email" type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="naam@terrevolt.nl" required style={{ height: 54, borderColor: "#5A7FA8", fontSize: 17, padding: "0 16px" }} />
          </Veld>
          <Veld id="inlog-wachtwoord" label="Wachtwoord">
            <div className="relative">
              <Invoer id="inlog-wachtwoord" type={toonWachtwoord ? "text" : "password"} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Je wachtwoord" required minLength={6} style={{ height: 54, borderColor: "#5A7FA8", fontSize: 17, padding: "0 56px 0 16px" }} />
              <button type="button" aria-label={toonWachtwoord ? "Wachtwoord verbergen" : "Wachtwoord tonen"} onClick={() => setToonWachtwoord((toon) => !toon)} className="absolute inline-flex items-center justify-center" style={{ width: 44, height: 44, right: 5, top: 5, color: "#C9DDF2" }}>
                {toonWachtwoord ? <EyeOff size={22} aria-hidden /> : <Eye size={22} aria-hidden />}
              </button>
            </div>
            <button type="button" className="self-end inline-flex items-center justify-end" style={{ minHeight: 44, fontSize: 14, fontWeight: 500, color: "#7BD99A" }} onClick={() => setShowForgot(true)}>Wachtwoord vergeten?</button>
          </Veld>
          <button type="submit" className="md-btn-primair w-full" style={{ height: 54, minHeight: 54, borderRadius: 14, background: "#18A84A", color: "#081C33", fontSize: 17, fontWeight: 600 }} disabled={inlog !== null}>{loading ? "Bezig…" : "Inloggen"}</button>
        </form>

        {passkeyStatus === "verkeerde_omgeving" && (
          <p className="text-center" style={{ fontSize: 14, color: "#C9DDF2", lineHeight: 1.5 }}>
            Inloggen met een passkey kan alleen in <a href={PASSKEY_ORIGIN} target="_top" rel="noopener" style={{ color: "#7BD99A", fontWeight: 500, textDecoration: "underline" }}>TerreVolt Werkboek</a>.
          </p>
        )}
        {passkeyStatus === "beschikbaar" && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-3" aria-hidden>
              <span className="flex-1" style={{ height: 1, background: "#1C4570" }} />
              <span style={{ fontSize: 13, color: "#9DB8D6" }}>of</span>
              <span className="flex-1" style={{ height: 1, background: "#1C4570" }} />
            </div>
            <button type="button" onClick={handlePasskey} disabled={inlog !== null} aria-label="Inloggen met passkey" className="md-btn-sec w-full" style={{ minHeight: 64, justifyContent: "flex-start", textAlign: "left" }}>
              <span className="md-tegel" style={{ background: "#0C2A4A" }}><ScanFace size={20} strokeWidth={2} color="#7BD99A" aria-hidden /></span>
              <span className="flex-1 min-w-0">
                <span className="block" style={{ fontSize: 15, fontWeight: 500 }}>{passkeyBezig ? "Bezig…" : "Inloggen met passkey"}</span>
                <span className="block" style={{ fontSize: 13, color: "#C9DDF2", fontWeight: 400 }}>Met Face ID, vingerafdruk of toestelcode</span>
              </span>
              <ChevronRight size={18} strokeWidth={2} color="#9DB8D6" aria-hidden />
            </button>
          </div>
        )}

      </div>
      <p className="text-center mt-auto" style={{ paddingTop: 32, fontSize: 12, color: "#9DB8D6", fontVariantNumeric: "tabular-nums" }}>TerreVolt B.V. · v{__APP_VERSION__}</p>
    </MonteurKaal>
  );
}

export default function Auth() {
  if (DEV_MODE) return <DevLoginPicker />;
  return <RealLoginForm />;
}
