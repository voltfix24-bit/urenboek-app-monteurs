import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useProfile } from "@/hooks/useProfile";
import { toast } from "sonner";
import { mutate } from "@/lib/supabaseHelpers";

export const TERREVOLT_TEL = "0624469136";

/** Ziekmelding versturen; gedeeld door het kantoorscherm en het donkere monteurscherm. */
export function useZiekmelding() {
  const { profile, profileId } = useProfile();
  const [success, setSuccess] = useState(false);
  const [datumTerug, setDatumTerug] = useState("");
  const [opmerking, setOpmerking] = useState("");
  const [sending, setSending] = useState(false);

  const now = new Date();
  const vandaag = now.toISOString().split("T")[0];
  const tijdstip = now.toLocaleTimeString("nl-NL", { hour: "2-digit", minute: "2-digit" });
  const vandaagLabel = now.toLocaleDateString("nl-NL", { day: "numeric", month: "long", year: "numeric" });

  const handleVerstuur = async () => {
    if (!profileId) return;
    setSending(true);
    const ok = await mutate(
      supabase.from("beschikbaarheid").insert({
        medewerker_id: profileId,
        type: "ziek",
        datum_van: vandaag,
        datum_tot: datumTerug || vandaag,
        reden: opmerking || null,
        status: "goedgekeurd",
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } as any)
    );
    setSending(false);
    if (ok) setSuccess(true);
    else toast.error("Je ziekmelding is niet verstuurd. Bel in elk geval en probeer het daarna opnieuw.");
  };

  return { profile, profileId, success, datumTerug, setDatumTerug, opmerking, setOpmerking, sending, vandaag, tijdstip, vandaagLabel, handleVerstuur };
}
