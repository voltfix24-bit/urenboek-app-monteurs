import { useState, useMemo } from "react";
import type { DateRange } from "react-day-picker";
import { format, differenceInCalendarDays, addDays, isWeekend } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { useProfile } from "@/hooks/useProfile";
import { toast } from "sonner";
import { mutate } from "@/lib/supabaseHelpers";

export type VerlofType = "vakantie" | "verlof" | "anders";

export const MAX_DAGEN = 90;            // Max aantal dagen per aanvraag
export const MAX_MAANDEN_VOORUIT = 12;  // Max ver in de toekomst

/** Verlof aanvragen: periode kiezen, valideren en versturen. Gedeeld door het kantoorscherm en het donkere monteurscherm. */
export function useVerlofAanvraag() {
  const { profileId } = useProfile();
  const [success, setSuccess] = useState(false);
  const [type, setType] = useState<VerlofType>("vakantie");
  const [range, setRange] = useState<DateRange | undefined>(undefined);
  const [reden, setReden] = useState("");
  const [sending, setSending] = useState(false);

  const today = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }, []);

  const maxDate = useMemo(() => {
    const d = new Date(today);
    d.setMonth(d.getMonth() + MAX_MAANDEN_VOORUIT);
    return d;
  }, [today]);

  const aantalDagen = useMemo(() => {
    if (!range?.from || !range?.to) return 0;
    return differenceInCalendarDays(range.to, range.from) + 1;
  }, [range]);

  const aantalWerkdagen = useMemo(() => {
    if (!range?.from || !range?.to) return 0;
    let count = 0;
    let d = range.from;
    while (d <= range.to) {
      if (!isWeekend(d)) count++;
      d = addDays(d, 1);
    }
    return count;
  }, [range]);

  // ── HARDE VALIDATIE ──
  const validatieFout = useMemo<string | null>(() => {
    if (!range?.from) return null;
    if (range.from < today) return "Startdatum mag niet in het verleden liggen.";
    if (range.from > maxDate) return `Startdatum mag niet meer dan ${MAX_MAANDEN_VOORUIT} maanden in de toekomst liggen.`;
    if (range.to) {
      if (range.to < range.from) return "Einddatum kan niet vóór de startdatum liggen.";
      if (range.to > maxDate) return `Einddatum mag niet meer dan ${MAX_MAANDEN_VOORUIT} maanden in de toekomst liggen.`;
      if (aantalDagen > MAX_DAGEN) return `Maximaal ${MAX_DAGEN} dagen per aanvraag (nu ${aantalDagen}).`;
    }
    return null;
  }, [range, today, maxDate, aantalDagen]);

  const isValid = !!(range?.from && range?.to) && !validatieFout;

  // Pre-flight validatie: zelfde regels als de live-validatie, vlak vóór het request.
  // Geeft een specifieke foutmelding terug, of null als alles klopt.
  const valideerVoorVersturen = (): string | null => {
    if (!profileId) return "Je profiel is nog niet geladen. Ververs de pagina en probeer het opnieuw.";
    if (!range?.from || !range?.to) return "Kies een start- en einddatum.";
    if (range.from < today) return "Startdatum mag niet in het verleden liggen.";
    if (range.to < range.from) return "Einddatum kan niet vóór de startdatum liggen.";
    if (range.from > maxDate || range.to > maxDate) {
      return `Datums mogen niet meer dan ${MAX_MAANDEN_VOORUIT} maanden in de toekomst liggen.`;
    }
    const dagen = differenceInCalendarDays(range.to, range.from) + 1;
    if (dagen < 1) return "Periode moet minimaal 1 dag zijn.";
    if (dagen > MAX_DAGEN) return `Maximaal ${MAX_DAGEN} dagen per aanvraag (nu ${dagen}).`;
    if (!["vakantie", "verlof", "anders"].includes(type)) return "Kies een soort verlof.";
    return null;
  };

  const handleVerstuur = async () => {
    // Server-side-achtige guard vóór het request — blokkeert en toont toast bij elke fout.
    const fout = valideerVoorVersturen();
    if (fout) {
      toast.error(fout);
      return;
    }
    setSending(true);
    const ok = await mutate(
      supabase.from("beschikbaarheid").insert({
        medewerker_id: profileId!,
        type,
        datum_van: format(range!.from!, "yyyy-MM-dd"),
        datum_tot: format(range!.to!, "yyyy-MM-dd"),
        reden: reden || null,
        status: "aangevraagd",
      } as any)
    );
    setSending(false);
    if (ok) setSuccess(true);
    else toast.error("Je aanvraag is niet verstuurd. Controleer je verbinding en probeer het opnieuw.");
  };

  /** Keuze in de kalender, met dezelfde harde grenzen als bij versturen. */
  const kiesPeriode = (r: DateRange | undefined) => {
    if (!r?.from || !r?.to) { setRange(r); return; }
    if (r.to < r.from) {
      toast.error("Einddatum kan niet vóór de startdatum liggen.");
      setRange({ from: r.from, to: undefined });
      return;
    }
    const dagen = differenceInCalendarDays(r.to, r.from) + 1;
    if (dagen > MAX_DAGEN) {
      toast.error(`Maximaal ${MAX_DAGEN} dagen per aanvraag.`);
      return;
    }
    setRange(r);
  };

  return { success, type, setType, range, setRange, reden, setReden, sending, today, maxDate, aantalDagen, aantalWerkdagen, validatieFout, isValid, handleVerstuur, kiesPeriode };
}
