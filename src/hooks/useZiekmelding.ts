import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useProfile } from "@/hooks/useProfile";
import { toast } from "sonner";
import { mutate } from "@/lib/supabaseHelpers";
import { plusDagen, vandaagNL } from "@/lib/datumNL";
import { ziekPeriode, ziekUitleg } from "@/lib/ziekmelding";

const NL = "Europe/Amsterdam";

export const TERREVOLT_TEL = "0624469136";

/** Ziekmelding versturen; gedeeld door het kantoorscherm en het donkere monteurscherm. */
export function useZiekmelding() {
  const { profile, profileId } = useProfile();
  const [success, setSuccess] = useState(false);
  const [datumTerug, setDatumTerug] = useState("");
  const [opmerking, setOpmerking] = useState("");
  const [sending, setSending] = useState(false);

  // "Vandaag" is de Nederlandse kalenderdag, ook vlak na middernacht en in de zomertijd.
  const now = new Date();
  const vandaag = vandaagNL(now);
  const morgen = plusDagen(vandaag, 1);
  const tijdstip = now.toLocaleTimeString("nl-NL", { hour: "2-digit", minute: "2-digit", timeZone: NL });
  const vandaagLabel = now.toLocaleDateString("nl-NL", { day: "numeric", month: "long", year: "numeric", timeZone: NL });
  // De gevraagde datum is de eerste werkdag: de ziekmelding loopt tot en met de dag ervoor.
  const periode = ziekPeriode(vandaag, datumTerug);
  const uitleg = ziekUitleg(periode);
  const fout = periode.fout;

  const handleVerstuur = async () => {
    if (!profileId) return;
    // Opnieuw bepalen op het moment van versturen, voor het geval het scherm over middernacht open stond.
    const nu = ziekPeriode(vandaagNL(), datumTerug);
    if (!nu.ok) { toast.error(nu.fout ?? "Deze datum klopt niet."); return; }
    setSending(true);
    const ok = await mutate(
      supabase.from("beschikbaarheid").insert({
        medewerker_id: profileId,
        type: "ziek",
        datum_van: nu.van,
        datum_tot: nu.tot,
        reden: opmerking || null,
        status: "goedgekeurd",
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } as any)
    );
    setSending(false);
    if (ok) setSuccess(true);
    else toast.error("Je ziekmelding is niet verstuurd. Bel in elk geval en probeer het daarna opnieuw.");
  };

  return { profile, profileId, success, datumTerug, setDatumTerug, opmerking, setOpmerking, sending, vandaag, morgen, tijdstip, vandaagLabel, periode, uitleg, fout, handleVerstuur };
}
