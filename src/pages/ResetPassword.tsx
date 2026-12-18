import { foutTekst } from "@/lib/foutmelding";
import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { CheckCircle2 } from "lucide-react";
import { MonteurKaal } from "@/components/monteur/MonteurShell";
import { Invoer, Veld } from "@/components/monteur/MonteurUI";

export default function ResetPassword() {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    // Supabase handles the token from URL hash via onAuthStateChange
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") {
        // User arrived via reset link - show form
      }
    });
    return () => subscription.unsubscribe();
  }, []);

  const handleReset = async () => {
    if (password.length < 8) { setError("Kies een wachtwoord van minimaal 8 tekens."); return; }
    if (password !== passwordConfirm) { setError("De twee wachtwoorden zijn niet gelijk."); return; }

    setLoading(true);
    setError("");
    const { error: updateError } = await supabase.auth.updateUser({ password });
    if (updateError) {
      setError(foutTekst(updateError, "Het wachtwoord is niet opgeslagen. Vraag een nieuwe link aan via Wachtwoord vergeten en probeer het opnieuw."));
    } else {
      setSuccess(true);
      setTimeout(() => navigate("/login"), 2000);
    }
    setLoading(false);
  };

  return (
    <MonteurKaal midden>
      <div className="flex flex-col gap-5">
        <div>
          <h1 style={{ fontSize: 28, fontWeight: 500, lineHeight: 1.2 }}>Wachtwoord instellen</h1>
          <p style={{ fontSize: 15, color: "#C9DDF2", marginTop: 8 }}>Kies een nieuw wachtwoord</p>
        </div>
        {success ? (
          <div role="status" className="md-groep p-4 flex items-start gap-3">
            <CheckCircle2 size={22} strokeWidth={2} color="#7BD99A" className="shrink-0" aria-hidden />
            <div>
              <p style={{ fontSize: 17, fontWeight: 500 }}>Wachtwoord gewijzigd</p>
              <p style={{ fontSize: 15, color: "#C9DDF2", marginTop: 2 }}>Je wordt doorgestuurd naar inloggen…</p>
            </div>
          </div>
        ) : (
          <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); handleReset(); }}>
            <Veld id="nieuw-wachtwoord" label="Nieuw wachtwoord" hint="Minimaal 8 tekens">
              <Invoer id="nieuw-wachtwoord" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} fout={!!error} />
            </Veld>
            <Veld id="herhaal-wachtwoord" label="Wachtwoord herhalen" fout={error || null}>
              <Invoer id="herhaal-wachtwoord" type="password" autoComplete="new-password" value={passwordConfirm} onChange={(e) => setPasswordConfirm(e.target.value)} fout={!!error} />
            </Veld>
            <button type="submit" disabled={loading || !password || !passwordConfirm} className="md-btn-primair w-full">{loading ? "Bezig…" : "Wachtwoord instellen"}</button>
          </form>
        )}
      </div>
    </MonteurKaal>
  );
}
