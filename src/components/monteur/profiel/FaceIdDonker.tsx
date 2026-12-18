import { useState } from "react";
import { KeyRound, Pencil, Plus, Trash2 } from "lucide-react";
import { usePasskeyBeheer } from "@/hooks/usePasskeyBeheer";
import { PASSKEY_ORIGIN } from "@/lib/passkeys";
import { formatDatum } from "@/lib/formatting";
import { BevestigBlad, FoutBlok, Invoer, Laden, LegeToestand } from "@/components/monteur/MonteurUI";

/**
 * Inloggen met Face ID (passkeys) in de monteursstijl.
 * Render met `key={userId}`, zodat een accountwissel met lege toestand begint.
 */
export function FaceIdDonker({ userId }: { userId: string | null | undefined }) {
  const p = usePasskeyBeheer(userId);
  const [weg, setWeg] = useState<string | null>(null);
  const uitleg = { fontSize: 15, color: "#C9DDF2", lineHeight: 1.45 } as const;

  return (
    <section aria-label="Beveiliging" className="pt-2 flex flex-col gap-3">
      <p style={uitleg}>Log in met Face ID, vingerafdruk of toestelcode in plaats van je wachtwoord.</p>
      {p.status === "laden" && <Laden />}
      {(p.status === "backend_uit" || p.status === "fout") && <div className="md-groep p-4" style={uitleg}>Inloggen met een passkey staat nog niet aan voor Werkboek.</div>}
      {p.status === "browser_niet" && <div className="md-groep p-4" style={uitleg}>Deze browser kan niet met passkeys werken. Gebruik een recente versie van Safari of Chrome.</div>}
      {p.status === "verkeerde_omgeving" && (
        <div className="md-groep p-4" style={uitleg}>Passkeys beheer je in <a href={PASSKEY_ORIGIN} target="_top" rel="noopener" style={{ color: "#7BD99A", fontWeight: 500, textDecoration: "underline" }}>TerreVolt Werkboek</a>.</div>
      )}
      {p.status === "beschikbaar" && (
        <>
          {p.lijstFout && <FoutBlok tekst="Je passkeys konden niet worden geladen. Probeer het opnieuw." onOpnieuw={p.bezig ? undefined : () => p.laad(p.generatie.current)} />}
          {p.lijst === null && !p.lijstFout && <Laden />}
          {p.lijst?.length === 0 && <LegeToestand icon={KeyRound} titel="Nog geen passkeys" tekst="Voeg er een toe om sneller in te loggen." />}
          {!!p.lijst?.length && (
            <div className="md-groep">
              {p.lijst.map((k) => (
                <div key={k.id} className="md-rij" style={{ flexDirection: "column", alignItems: "stretch", gap: 10 }}>
                  {p.bewerkId === k.id ? (
                    <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); p.hernoem(k.id); }}>
                      <label htmlFor={`passkey-${k.id}`} style={{ fontSize: 13, color: "#C9DDF2" }}>Naam passkey</label>
                      <Invoer id={`passkey-${k.id}`} value={p.naam} maxLength={120} onChange={(e) => p.setNaam(e.target.value)} aria-label="Naam passkey" />
                      <div className="flex gap-2">
                        <button type="button" disabled={p.bezig} className="md-btn-sec flex-1" onClick={() => p.setBewerkId(null)}>Annuleren</button>
                        <button type="submit" disabled={p.bezig || !p.naam.trim()} className="md-btn-primair flex-1" style={{ minHeight: 48 }}>Opslaan</button>
                      </div>
                    </form>
                  ) : (
                    <>
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="md-tegel"><KeyRound size={18} strokeWidth={2} color="#C9DDF2" aria-hidden /></span>
                        <div className="min-w-0">
                          <p className="truncate" style={{ fontSize: 15, fontWeight: 500 }}>{k.friendly_name || "Passkey"}</p>
                          <p className="md-num" style={{ fontSize: 13, color: "#9DB8D6" }}>Toegevoegd {formatDatum(k.created_at)}{k.last_used_at ? ` · laatst gebruikt ${formatDatum(k.last_used_at)}` : ""}</p>
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <button type="button" disabled={p.bezig} className="md-btn-sec flex-1" style={{ fontSize: 14 }} onClick={() => { p.setBewerkId(k.id); p.setNaam(k.friendly_name ?? ""); }}><Pencil size={16} strokeWidth={2} aria-hidden /> Hernoemen</button>
                        <button type="button" disabled={p.bezig} className="md-btn-sec flex-1" style={{ fontSize: 14, color: "#FF9C9C" }} onClick={() => setWeg(k.id)}><Trash2 size={16} strokeWidth={2} aria-hidden /> Verwijderen</button>
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>
          )}
          <button type="button" onClick={p.toevoegen} disabled={p.bezig || !userId} className="md-btn-primair w-full"><Plus size={20} strokeWidth={2} aria-hidden /> {p.bezig ? "Bezig…" : "Passkey toevoegen"}</button>
        </>
      )}
      <BevestigBlad open={!!weg} titel="Deze passkey verwijderen?" tekst="Je kunt daarna op dit toestel niet meer met deze passkey inloggen." bevestig="Verwijderen" gevaar
        onClose={() => setWeg(null)} onBevestig={() => { const id = weg; setWeg(null); if (id) p.verwijder(id, false); }} />
    </section>
  );
}
