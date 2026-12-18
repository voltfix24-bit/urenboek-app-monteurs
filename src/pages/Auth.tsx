import { useNavigate } from "react-router-dom";
import { DEV_MODE, DEV_USERS, DevUser, setDevUser } from "@/hooks/useAuth";
import { useState, useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { usePasskeyStatus } from "@/hooks/usePasskeyStatus";
import { classifyPasskeyError, isEchteSessie, PASSKEY_FOUTTEKST, PASSKEY_ORIGIN } from "@/lib/passkeys";
import { toast } from "sonner";
import { ArrowRight, ChevronLeft, ChevronRight, KeyRound, Mail, MailCheck, ScanFace, User } from "lucide-react";
import { MonteurKaal, TerreVoltLogo } from "@/components/monteur/MonteurShell";
import { Invoer, Veld, Groep, Rij, LetOp } from "@/components/monteur/MonteurUI";

/** Echte versie en bouwdatum van deze app (uit de build); geen verzonnen regels. */
export function VersieRegel() {
  return <p className="md-num text-center" style={{ fontSize: 12, color: "#9DB8D6" }}>v{__APP_VERSION__} · {__BUILD_DATE__}</p>;
}

function DevLoginPicker() {
  const selectUser = (devUser: DevUser) => {
    setDevUser(devUser);
    window.location.href = "/";
  };
  return (
    <MonteurKaal kop={false} midden>
      <div className="flex flex-col gap-5">
        <div className="flex flex-col items-center gap-2"><TerreVoltLogo groot /><p style={{ fontSize: 15, color: "#C9DDF2" }}>Ontwikkelmodus</p></div>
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
      if (error) toast.error(error.message);
      else navigate("/");
    } catch {
      toast.error("Inloggen mislukt. Probeer het opnieuw.");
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
    if (!error) {
      toast.success("Reset link verstuurd! Check je e-mail.");
      setResetSent(true);
    } else {
      toast.error("E-mailadres niet gevonden.");
    }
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
            <h1 style={{ fontSize: 28, fontWeight: 500, lineHeight: 1.2 }}>E-mail verstuurd</h1>
            <p style={{ fontSize: 15, color: "#C9DDF2", lineHeight: 1.5, marginTop: 8 }}>We hebben een link naar je e-mailadres gestuurd om je wachtwoord te herstellen. Kijk ook in je spam als je niets ziet.</p>
          </div>
          <Groep><Rij icon={Mail} titel={forgotEmail} meta="Verstuurd naar" /></Groep>
          <button type="button" className="md-btn-primair w-full" onClick={terug}>Terug naar inloggen <ArrowRight size={20} strokeWidth={2} aria-hidden /></button>
          <button type="button" className="md-btn-sec w-full" onClick={handleForgotPassword} disabled={forgotLoading}>{forgotLoading ? "Verzenden..." : "Geen mail ontvangen? Stuur opnieuw"}</button>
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
            <p style={{ fontSize: 15, color: "#C9DDF2", lineHeight: 1.5, marginTop: 8 }}>Vul je e-mailadres in. Je krijgt een link om een nieuw wachtwoord te kiezen.</p>
          </div>
          <Veld id="herstel-email" label="E-mailadres">
            <Invoer id="herstel-email" type="email" autoComplete="email" inputMode="email" value={forgotEmail} onChange={(e) => setForgotEmail(e.target.value)} placeholder="naam@terrevolt.nl" />
          </Veld>
          <button type="submit" className="md-btn-primair w-full" disabled={forgotLoading || !forgotEmail}>{forgotLoading ? "Verzenden..." : "Stuur herstellink"}</button>
        </form>
      </MonteurKaal>
    );
  }

  return (
    <MonteurKaal kop={false} midden>
      <div className="flex flex-col gap-6 py-8">
        <div className="flex flex-col gap-2">
          <TerreVoltLogo groot />
          <p style={{ fontSize: 15, color: "#C9DDF2" }}>Urenregistratie</p>
        </div>

        {noManagers && (
          <Groep>
            <Rij icon={KeyRound} titel="Eerste keer?" meta="Maak je manageraccount aan" onClick={() => navigate("/setup")} chevron />
          </Groep>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <Veld id="inlog-email" label="E-mailadres">
            <Invoer id="inlog-email" type="email" autoComplete="username" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="naam@terrevolt.nl" required />
          </Veld>
          <Veld id="inlog-wachtwoord" label="Wachtwoord">
            <Invoer id="inlog-wachtwoord" type={password ? "password" : "text"} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••••••" required minLength={6} />
          </Veld>
          <button type="submit" className="md-btn-primair w-full" disabled={inlog !== null}>{loading ? "Bezig..." : "Inloggen"}</button>
          <button type="button" className="md-link self-center" onClick={() => setShowForgot(true)}>Wachtwoord vergeten?</button>
        </form>

        {passkeyStatus === "verkeerde_omgeving" && (
          <p className="text-center" style={{ fontSize: 14, color: "#C9DDF2", lineHeight: 1.5 }}>
            Inloggen met passkey kan in de <a href={PASSKEY_ORIGIN} target="_top" rel="noopener" style={{ color: "#7BD99A", fontWeight: 500, textDecoration: "underline" }}>officiële app</a>.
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
                <span className="block" style={{ fontSize: 15, fontWeight: 500 }}>{passkeyBezig ? "Bezig..." : "Inloggen met passkey"}</span>
                <span className="block" style={{ fontSize: 13, color: "#C9DDF2", fontWeight: 400 }}>Met Face ID, vingerafdruk of toestelcode</span>
              </span>
              <ChevronRight size={18} strokeWidth={2} color="#9DB8D6" aria-hidden />
            </button>
          </div>
        )}

        <VersieRegel />
      </div>
    </MonteurKaal>
  );
}

export default function Auth() {
  if (DEV_MODE) return <DevLoginPicker />;
  return <RealLoginForm />;
}
