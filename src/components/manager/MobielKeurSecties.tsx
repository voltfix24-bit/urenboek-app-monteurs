import type { TablesUpdate } from "@/integrations/supabase/types";
import { useState } from "react";
import { format } from "date-fns";
import { nl } from "date-fns/locale";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useProfile } from "@/hooks/useProfile";

const d = (x: string) => format(new Date(x + "T12:00:00"), "EEE d MMM", { locale: nl });

/** Mobiele secties Overuren en Verlof op de keurpagina, met grote knoppen. */
export function MobielKeurSecties() {
  const { profileId } = useProfile();
  const qc = useQueryClient();
  const [afkeur, setAfkeur] = useState<{ soort: "ou" | "verlof"; id: string } | null>(null);
  const [reden, setReden] = useState("");
  const { data } = useQuery({
    queryKey: ["mobiel-keuren"],
    queryFn: async () => {
      const [ou, vl, pf] = await Promise.all([
        supabase.from("overuren_meldingen").select("id, medewerker_id, datum, type, geboekte_uren, limiet_uren, toelichting").eq("status", "open").order("datum"),
        supabase.from("beschikbaarheid").select("id, medewerker_id, type, datum_van, datum_tot, reden").eq("status", "aangevraagd").order("datum_van"),
        supabase.from("profiles").select("id, full_name"),
      ]);
      const naam = new Map((pf.data ?? []).map((p) => [p.id, p.full_name]));
      return { ou: ou.data ?? [], vl: vl.data ?? [], naam };
    },
  });
  const ververs = () => { qc.invalidateQueries({ queryKey: ["mobiel-keuren"] }); };

  async function overuren(id: string, status: string, toel?: string) {
    const upd: TablesUpdate<"overuren_meldingen"> = { status, behandeld_door: profileId, behandeld_op: new Date().toISOString() };
    if (toel) { const m = data?.ou.find((x) => x.id === id); upd.toelichting = [m?.toelichting, `Afgekeurd: ${toel}`].filter(Boolean).join(" | "); }
    const { error } = await supabase.from("overuren_meldingen").update(upd).eq("id", id);
    if (error) { toast.error("Opslaan lukte niet. Probeer het opnieuw."); return; }
    toast.success(status === "goedgekeurd" ? "Overuren goedgekeurd" : "Overuren afgekeurd"); setAfkeur(null); setReden(""); ververs();
  }
  async function verlof(id: string, status: string) {
    const { error } = await supabase.from("beschikbaarheid").update({ status, behandeld_door: profileId }).eq("id", id);
    if (error) { toast.error("Opslaan lukte niet. Probeer het opnieuw."); return; }
    toast.success(status === "goedgekeurd" ? "Verlof goedgekeurd" : "Verlof afgekeurd"); setAfkeur(null); setReden(""); ververs();
  }

  const kaart = { background: "var(--bg-surface)", border: "1px solid var(--planning-border-soft)", borderRadius: 16 } as const;
  const Knoppen = ({ soort, id, ok }: { soort: "ou" | "verlof"; id: string; ok: () => void }) => afkeur?.id === id ? (
    <div className="mt-2 space-y-2">
      <textarea value={reden} onChange={(e) => setReden(e.target.value)} rows={2} placeholder="Reden voor afkeuren (verplicht)" className="w-full rounded-xl px-3 py-2 text-sm" style={{ border: "1px solid var(--border)", background: "var(--bg-surface)", color: "var(--text-primary)" }} />
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className="rounded-xl text-sm font-semibold" style={{ minHeight: 48, border: "1px solid var(--border)" }} onClick={() => setAfkeur(null)}>Annuleren</button>
        <button type="button" className="rounded-xl text-sm font-bold" style={{ minHeight: 48, background: "var(--danger)", color: "#fff" }}
          onClick={() => { if (!reden.trim()) { toast.error("Vul een reden in voor het afkeuren."); return; } soort === "ou" ? overuren(id, "afgekeurd", reden.trim()) : verlof(id, "afgekeurd"); }}>Afkeuren</button>
      </div>
    </div>
  ) : (
    <div className="grid grid-cols-2 gap-2 mt-2">
      <button type="button" onClick={ok} className="rounded-xl text-sm font-bold" style={{ minHeight: 48, background: "var(--accent)", color: "#fff" }}>Goedkeuren</button>
      <button type="button" onClick={() => { setAfkeur({ soort, id }); setReden(""); }} className="rounded-xl text-sm font-semibold" style={{ minHeight: 48, border: "1px solid var(--border)", background: "var(--bg-surface)", color: "var(--text-primary)" }}>Afkeuren</button>
    </div>
  );

  if (!data) return null;
  return (
    <div className="lg:hidden space-y-3">
      <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>Overuren · {data.ou.length}</h2>
      {data.ou.length === 0 ? <p className="text-sm" style={{ color: "var(--text-muted)" }}>Geen open overuren.</p> : data.ou.map((m) => (
        <div key={m.id} style={kaart} className="p-3">
          <p className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>{data.naam.get(m.medewerker_id) ?? "Onbekend"} · <span className="capitalize">{d(m.datum)}</span></p>
          <p className="text-xs" style={{ color: "var(--text-muted)" }}>{Number(m.geboekte_uren)}u (limiet {Number(m.limiet_uren)}u){m.toelichting ? ` · ${m.toelichting}` : ""}</p>
          <Knoppen soort="ou" id={m.id} ok={() => overuren(m.id, "goedgekeurd")} />
        </div>
      ))}
      <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>Verlof · {data.vl.length}</h2>
      {data.vl.length === 0 ? <p className="text-sm" style={{ color: "var(--text-muted)" }}>Geen open aanvragen.</p> : data.vl.map((v) => (
        <div key={v.id} style={kaart} className="p-3">
          <p className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>{data.naam.get(v.medewerker_id) ?? "Onbekend"} · {v.type}</p>
          <p className="text-xs capitalize" style={{ color: "var(--text-muted)" }}>{d(v.datum_van)}{v.datum_tot !== v.datum_van ? ` – ${d(v.datum_tot)}` : ""}{v.reden ? ` · ${v.reden}` : ""}</p>
          <Knoppen soort="verlof" id={v.id} ok={() => verlof(v.id, "goedgekeurd")} />
        </div>
      ))}
    </div>
  );
}
