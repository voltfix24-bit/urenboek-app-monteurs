import { useEffect } from "react";
import { meldBezig } from "@/lib/veiligMoment";

/** Zolang `actief` waar is herlaadt de app niet vanzelf en worden gegevens onder dit scherm niet ververst. */
export function useNietHerladen(actief: boolean, reden: string) {
  useEffect(() => (actief ? meldBezig(reden) : undefined), [actief, reden]);
}
