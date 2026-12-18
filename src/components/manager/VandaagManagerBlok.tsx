import { format } from "date-fns";
import { nl } from "date-fns/locale";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import { Phone, Navigation, EyeOff, Clock, MessageCircle, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { kaartenUrl, opdrachtgeverKleur } from "@/lib/monteurView";
import { useStukwerkSleutels } from "@/hooks/useStukwerk";
import { zonderStukwerk } from "@/lib/stukwerk/sleutels";
import { groepeerManagerPerLocatie, useGelezenOverzicht, useManagerPlanning, vorigeWerkdag } from "@/hooks/useManagerOverzicht";

/** Mobiel startblok voor managers: wie staat waar, wie moet nog boeken, wie zag een wijziging niet. */
export function VandaagManagerBlok() {
  const navigate = useNavigate();
  const vandaag = format(new Date(), "yyyy-MM-dd");
  const vorige = format(vorigeWerkdag(new Date()), "yyyy-MM-dd");
  const { data: regels = [], isLoading, isError } = useManagerPlanning(vorige, vandaag);
  const { data: gezien } = useGelezenOverzicht();
  const vandaagGroepen = groepeerManagerPerLocatie(regels.filter((r) => r.datum === vandaag));
  // Stukwerkdagen worden in stuks doorgegeven en tellen dus niet als "nog niet geboekt".
  const { data: stukwerkSleutels } = useStukwerkSleutels();
  const vorigeIds = stukwerkSleutels ? [...new Set(zonderStukwerk(regels.filter((r) => r.datum === vorige), stukwerkSleutels).map((r) => r.medewerker_id))] : [];
  const { data: geboekt } = useQuery({
    queryKey: ["geboekt-op", vorige, vorigeIds.join(",")],
    enabled: vorigeIds.length > 0,
    queryFn: async () => {
      const { data } = await supabase.from("uren_boekingen").select("medewerker_id").eq("datum", vorige).neq("status", "afgekeurd").in("medewerker_id", vorigeIds);
      return new Set((data ?? []).map((b) => b.medewerker_id));
    },
  });
  const naam = new Map(regels.map((r) => [r.medewerker_id, r.medewerker_naam]));
  const nietGeboekt = geboekt ? vorigeIds.filter((id) => !geboekt.has(id)) : [];
  const nietGezien = gezien ? [...gezien.entries()].filter(([, ok]) => !ok).map(([id]) => id) : [];
  const { data: namenNietGezien } = useQuery({
    queryKey: ["namen", nietGezien.join(",")],
    enabled: nietGezien.length > 0,
    queryFn: async () => {
      const { data } = await supabase.from("profiles").select("id, full_name").in("id", nietGezien);
      return new Map((data ?? []).map((p) => [p.id, p.full_name]));
    },
  });

  async function stuurBericht(medewerkerId: string) {
    const { data, error } = await supabase.from("gesprekken").insert({ medewerker_id: medewerkerId, onderwerp: "Je planning is gewijzigd" }).select("id").single();
    if (error || !data) { toast.error("Het gesprek kon niet worden gestart. Probeer het opnieuw."); return; }
    navigate(`/mededelingen?focus=${data.id}`);
  }

  const kaart = { background: "var(--bg-surface)", border: "1px solid var(--planning-border-soft)", borderRadius: 16 } as const;
  return (
    <section className="lg:hidden space-y-3" style={{ marginBottom: 24 }} aria-label="Vandaag">
      <h2 style={{ fontSize: 13, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--text-muted)" }}>Vandaag</h2>
      {isLoading ? <div style={{ ...kaart, minHeight: 120 }} aria-busy="true" /> : isError ? (
        <div style={kaart} className="p-4 text-sm" >De planning van vandaag kon niet worden geladen.</div>
      ) : vandaagGroepen.length === 0 ? (
        <div style={kaart} className="p-4 text-sm" >Niemand ingepland vandaag.</div>
      ) : vandaagGroepen.map((g) => {
        const r = g.regels[0];
        const mensen = [...new Map(g.regels.map((x) => [x.medewerker_id, x])).values()];
        return (
          <div key={g.sleutel} style={kaart} className="p-3">
            {g.locatie ? (
              <a href={kaartenUrl(g.locatie)} target="_blank" rel="noreferrer" className="flex items-center gap-2" style={{ minHeight: 48 }}>
                <span aria-hidden style={{ width: 10, height: 10, borderRadius: 9999, background: opdrachtgeverKleur(r.opdrachtgever_rang) }} />
                <span className="flex-1 min-w-0">
                  <span className="block font-semibold truncate" style={{ color: "var(--text-primary)" }}>{g.locatie}</span>
                  <span className="block text-xs truncate" style={{ color: "var(--text-muted)" }}>{r.opdrachtgever_naam ?? r.project_naam} · {r.starttijd}</span>
                </span>
                <Navigation size={18} style={{ color: "var(--accent)" }} />
              </a>
            ) : (
              <div className="flex items-center gap-2" style={{ minHeight: 48 }}>
                <span aria-hidden style={{ width: 10, height: 10, borderRadius: 9999, background: opdrachtgeverKleur(r.opdrachtgever_rang) }} />
                <span className="flex-1"><span className="block font-semibold" style={{ color: "var(--text-primary)" }}>{r.project_naam}</span><span className="block text-xs" style={{ color: "var(--warn-text)" }}>Geen adres · {r.starttijd}</span></span>
              </div>
            )}
            <div className="flex flex-wrap gap-2 mt-1">
              {mensen.map((m) => m.medewerker_tel ? (
                <a key={m.medewerker_id} href={`tel:${m.medewerker_tel}`} className="inline-flex items-center gap-1.5 rounded-full px-3 text-sm" style={{ minHeight: 40, background: "var(--accent-light)", color: "var(--accent)" }}><Phone size={14} />{m.medewerker_naam.split(" ")[0]}</a>
              ) : <span key={m.medewerker_id} className="inline-flex items-center rounded-full px-3 text-sm" style={{ minHeight: 40, background: "var(--bg-surface-2)", color: "var(--text-primary)" }}>{m.medewerker_naam.split(" ")[0]}</span>)}
            </div>
          </div>
        );
      })}
      {nietGeboekt.length > 0 && (
        <div style={kaart} className="p-3">
          <p className="flex items-center gap-2 text-sm font-semibold" style={{ color: "var(--warn-text)" }}><Clock size={16} /> Nog niet geboekt · {nietGeboekt.length}</p>
          <p className="text-xs mt-1" style={{ color: "var(--text-muted)" }}>{format(new Date(vorige + "T12:00:00"), "EEEE d MMM", { locale: nl })}: {nietGeboekt.map((id) => naam.get(id)).join(", ")}</p>
        </div>
      )}
      {nietGezien.length > 0 && (
        <div style={kaart} className="p-3">
          <p className="flex items-center gap-2 text-sm font-semibold" style={{ color: "var(--text-primary)" }}><EyeOff size={16} /> Wijziging niet gezien · {nietGezien.length}</p>
          {nietGezien.map((id) => (
            <div key={id} className="flex items-center justify-between gap-2" style={{ minHeight: 48 }}>
              <span className="text-sm" style={{ color: "var(--text-primary)" }}>{namenNietGezien?.get(id) ?? "…"}</span>
              <button type="button" onClick={() => stuurBericht(id)} className="inline-flex items-center gap-1.5 rounded-xl px-3 text-sm font-semibold" style={{ minHeight: 44, border: "1px solid var(--accent-border)", color: "var(--accent)" }}><MessageCircle size={14} /> Bericht</button>
            </div>
          ))}
        </div>
      )}
      {stukwerkSleutels && stukwerkSleutels.size > 0 && (
        <Link to="/stukwerk" style={kaart} className="p-3 flex items-center justify-between text-sm font-semibold">
          <span style={{ color: "var(--text-primary)" }}>Stukwerk Circet controleren</span><ChevronRight size={18} style={{ color: "var(--accent)" }} aria-hidden />
        </Link>
      )}
    </section>
  );
}
