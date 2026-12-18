import { useState } from "react";
import { ChevronDown, Users } from "lucide-react";
import { useActiveMedewerker } from "@/hooks/useActiveMedewerker";
import { Blad, KeuzeLijst } from "@/components/monteur/MonteurUI";

/** Monteurwisselaar voor onderaannemers: kies van wie je de planning ziet en voor wie je uren boekt. */
export function PloegKiezer() {
  const { isOnderaannemer, team, activeLid, setActiveProfileId } = useActiveMedewerker();
  const [open, setOpen] = useState(false);
  if (!isOnderaannemer || team.length <= 1 || !activeLid) return null;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label={`Werk je namens ${activeLid.full_name}, wijzigen`}
        className="inline-flex items-center gap-2 rounded-xl px-3 min-w-0" style={{ minHeight: 44, background: "#1A4675", maxWidth: 220 }}>
        <Users size={18} strokeWidth={2} color="#C9DDF2" className="shrink-0" aria-hidden />
        <span className="truncate" style={{ fontSize: 15, fontWeight: 500 }}>{activeLid.full_name}</span>
        <ChevronDown size={18} strokeWidth={2} color="#9DB8D6" className="shrink-0" aria-hidden />
      </button>
      <Blad open={open} titel="Werk je namens" onClose={() => setOpen(false)}>
        <KeuzeLijst label="Werk je namens" waarde={activeLid.id} opties={team.map((t) => ({ waarde: t.id, titel: t.full_name }))}
          onKies={(id) => { setActiveProfileId(id); setOpen(false); }} />
      </Blad>
    </>
  );
}
