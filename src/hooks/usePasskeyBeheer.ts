import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import type { PasskeyListItem } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { usePasskeyStatus } from "@/hooks/usePasskeyStatus";
import { classifyPasskeyError, PASSKEY_FOUTTEKST } from "@/lib/passkeys";

/** Is `userId` still the signed-in account according to the provider? */
async function isActiefAccount(userId: string): Promise<boolean> {
  try {
    const { data } = await supabase.auth.getSession();
    return data.session?.user?.id === userId;
  } catch {
    return false;
  }
}

/**
 * Passkeys van het ingelogde account, alleen via de auth-provider.
 * Gedeeld door het bestaande beveiligingsblok en het donkere monteursblok; verouderde resultaten vallen weg bij accountwissel.
 */
export function usePasskeyBeheer(userId: string | null | undefined) {
  const status = usePasskeyStatus();
  const [lijst, setLijst] = useState<PasskeyListItem[] | null>(null);
  const [lijstFout, setLijstFout] = useState(false);
  const [bezig, setBezig] = useState(false);
  const [bewerkId, setBewerkId] = useState<string | null>(null);
  const [naam, setNaam] = useState("");
  // Generation: bumped on account change/unmount; stale async results are dropped.
  const generatie = useRef(0);
  const bezigRef = useRef(false);

  const geldig = useCallback(async (gen: number) => {
    return gen === generatie.current && !!userId && (await isActiefAccount(userId)) && gen === generatie.current;
  }, [userId]);

  const laad = useCallback(async (gen: number) => {
    setLijstFout(false);
    try {
      if (!(await geldig(gen))) return;
      const { data, error } = await supabase.auth.passkey.list();
      if (!(await geldig(gen))) return;
      if (error || !data) { setLijst(null); setLijstFout(true); return; }
      setLijst(data);
    } catch {
      if (gen === generatie.current) { setLijst(null); setLijstFout(true); }
    }
  }, [geldig]);

  useEffect(() => {
    const gen = ++generatie.current;
    setLijst(null); setLijstFout(false); setBewerkId(null);
    if (userId && status === "beschikbaar") laad(gen);
    return () => { generatie.current++; };
  }, [userId, status, laad]);

  const metSlot = async (fn: (gen: number) => Promise<void>) => {
    if (bezigRef.current || !userId) return;
    const gen = generatie.current;
    bezigRef.current = true; setBezig(true);
    try {
      if (!(await geldig(gen))) return;
      await fn(gen);
    } catch (err) {
      if (gen === generatie.current) toast.error(PASSKEY_FOUTTEKST[classifyPasskeyError(err) === "geannuleerd" ? "geannuleerd" : "server"]);
    } finally {
      bezigRef.current = false;
      if (gen === generatie.current) setBezig(false);
    }
  };

  const toevoegen = () => metSlot(async gen => {
    const { data, error } = await supabase.auth.registerPasskey();
    if (!(await geldig(gen))) return;
    if (error || !data) {
      const soort = classifyPasskeyError(error);
      if (soort === "geannuleerd") toast(PASSKEY_FOUTTEKST.geannuleerd); else toast.error(PASSKEY_FOUTTEKST[soort]);
      return;
    }
    toast.success("Passkey toegevoegd");
    await laad(gen);
  });

  const hernoem = (id: string) => metSlot(async gen => {
    const n = naam.trim().slice(0, 120);
    if (!n) return;
    const { error } = await supabase.auth.passkey.update({ passkeyId: id, friendlyName: n });
    if (!(await geldig(gen))) return;
    if (error) { toast.error("De naam is niet gewijzigd. De passkey zelf blijft werken."); return; }
    setBewerkId(null);
    await laad(gen);
  });

  /** `vraag` uit: de aanroeper heeft zelf al om bevestiging gevraagd (donker bevestigingsblad). */
  const verwijder = (id: string, vraag = true) => metSlot(async gen => {
    if (vraag && !window.confirm("Deze passkey verwijderen?")) return;
    const { error } = await supabase.auth.passkey.delete({ passkeyId: id });
    if (!(await geldig(gen))) return;
    if (error) { toast.error("De passkey is niet verwijderd. Probeer het opnieuw."); return; }
    toast.success("Passkey verwijderd");
    await laad(gen);
  });

  return { status, lijst, lijstFout, bezig, bewerkId, setBewerkId, naam, setNaam, laad, generatie, toevoegen, hernoem, verwijder };
}
