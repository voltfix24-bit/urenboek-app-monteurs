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
