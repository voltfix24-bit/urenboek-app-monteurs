import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

/** Wachtwoord wijzigen met dezelfde regels (minimaal 8 tekens, twee keer gelijk) voor het bestaande en het donkere formulier. */
export function useWachtwoordWijzigen(onKlaar?: () => void) {
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [saving, setSaving] = useState(false);

  const handleChange = async () => {
    if (newPw.length < 8) { toast.error("Min. 8 tekens"); return; }
    if (newPw !== confirmPw) { toast.error("Wachtwoorden komen niet overeen"); return; }
    setSaving(true);
    const { error } = await supabase.auth.updateUser({ password: newPw });
    if (error) toast.error(error.message);
    else { toast.success("Wachtwoord gewijzigd ✓"); setNewPw(""); setConfirmPw(""); onKlaar?.(); }
    setSaving(false);
  };

  return { newPw, setNewPw, confirmPw, setConfirmPw, saving, handleChange };
}

export function WachtwoordWijzigen({ onKlaar }: { onKlaar?: () => void } = {}) {
  const { newPw, setNewPw, confirmPw, setConfirmPw, saving, handleChange } = useWachtwoordWijzigen(onKlaar);

  return (
    <div className="pt-2 space-y-2">
      <p className="text-sm font-medium" style={{ color: "var(--text-primary)" }}>Wachtwoord wijzigen</p>
      <p className="text-xs" style={{ color: "var(--text-muted)" }}>Minimaal 8 tekens.</p>
      <input type="password" value={newPw} onChange={e => setNewPw(e.target.value)} placeholder="Nieuw wachtwoord" autoComplete="new-password" aria-label="Nieuw wachtwoord" className="w-full px-3 py-3 rounded-xl text-base" style={{ background: "var(--bg-surface)", border: "1px solid var(--border-strong)", color: "var(--text-primary)" }} />
      <input type="password" value={confirmPw} onChange={e => setConfirmPw(e.target.value)} placeholder="Herhaal nieuw wachtwoord" autoComplete="new-password" aria-label="Herhaal nieuw wachtwoord" className="w-full px-3 py-3 rounded-xl text-base" style={{ background: "var(--bg-surface)", border: "1px solid var(--border-strong)", color: "var(--text-primary)" }} />
      <button onClick={handleChange} disabled={saving || !newPw || !confirmPw} className="w-full py-3 rounded-xl text-sm font-semibold disabled:opacity-40" style={{ background: "var(--accent-light)", border: "1px solid var(--accent-border)", color: "var(--accent)" }}>
        {saving ? "Bezig..." : "Wachtwoord wijzigen"}
      </button>
    </div>
  );
}
