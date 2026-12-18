import { useState } from "react";
import { format, parseISO } from "date-fns";
import { nl } from "date-fns/locale";
import { AlertTriangle, Award, CircleDashed, ExternalLink, Paperclip, Pencil, Plus } from "lucide-react";
import { CERT_CONFIG, certWaarschuwingen, groepeerCertificaten, openCertificaatBestand, sorteerOpVervaldatum, vervalSoort, type CertificaatRij, type VervalSoort } from "@/lib/certificaten";
import { Blad, Pil, type PilSoort } from "@/components/monteur/MonteurUI";
import { CertificatenFormDonker } from "./CertificatenFormDonker";

const STATUS: Record<VervalSoort, { label: string; pil: PilSoort }> = {
  geen: { label: "Geen vervaldatum", pil: "neutraal" },
  verlopen: { label: "Verlopen", pil: "afgekeurd" },
  binnenkort: { label: "Verloopt binnenkort", pil: "niet_geboekt" },
  geldig: { label: "Geldig", pil: "goedgekeurd" },
};
const datum = (d: string, patroon = "d MMM yyyy") => format(parseISO(d), patroon, { locale: nl });

/** Certificaten en aanwijzingen in de monteursstijl: overzicht, details per type en toevoegen of vervangen. */
export function CertificatenDonker({ certificaten, medewerkerId, onRefresh }: { certificaten: CertificaatRij[]; medewerkerId?: string; onRefresh: () => void }) {
  const [form, setForm] = useState<{ type?: string } | null>(null);
  const [detailType, setDetailType] = useState<string | null>(null);
  const [sorteer, setSorteer] = useState<"datum" | "status">("datum");

  if (form && medewerkerId) {
    return (
      <div className="pt-2">
        <h2 className="md-kop" style={{ marginTop: 4 }}>Certificaten beheren</h2>
        <CertificatenFormDonker medewerkerId={medewerkerId} initialType={form.type} annuleerLabel="Annuleren"
          onSaved={() => { setForm(null); onRefresh(); }} onCancel={() => setForm(null)} />
      </div>
    );
  }

  const groepen = groepeerCertificaten(certificaten);
  const aanwezig = CERT_CONFIG.filter((c) => (groepen[c.type]?.length ?? 0) > 0).length;
  const waarschuwingen = certWaarschuwingen(certificaten);
  const verlopen = waarschuwingen.filter((w) => w.dagen < 0).length;
  const binnenkort = waarschuwingen.length - verlopen;
  const kanBewerken = !!medewerkerId;

  const detailCfg = detailType ? CERT_CONFIG.find((c) => c.type === detailType) ?? null : null;
  const detailItems = detailCfg ? groepen[detailCfg.type] ?? [] : [];
  const opDatum = sorteerOpVervaldatum(detailItems);
  const rang = (c: CertificaatRij) => { const s = vervalSoort(c.vervaldatum); return s === "verlopen" && c.bestand_url ? 0 : s !== "geen" && s !== "verlopen" && c.bestand_url ? 1 : 2; };
  const getoond = sorteer === "status" ? [...opDatum].sort((a, b) => rang(a) - rang(b)) : opDatum;

  return (
    <div className="pt-2 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <p className="md-num" style={{ fontSize: 15, color: "#C9DDF2" }}>{aanwezig} van {CERT_CONFIG.length} toegevoegd</p>
        {kanBewerken && <button type="button" className="md-btn-sec" style={{ minHeight: 44, fontSize: 14 }} onClick={() => setForm({})}><Pencil size={16} strokeWidth={2} aria-hidden /> Bewerken</button>}
      </div>

      {waarschuwingen.length > 0 && (
        <div role="alert" className="p-3.5 flex flex-col gap-2" style={{ borderRadius: 16, background: verlopen ? "rgba(240,112,112,0.14)" : "rgba(245,180,0,0.14)", border: `1px solid ${verlopen ? "rgba(240,112,112,0.5)" : "rgba(245,180,0,0.45)"}` }}>
          <p className="flex items-center gap-2" style={{ fontSize: 15, fontWeight: 500 }}>
            <AlertTriangle size={18} strokeWidth={2} color={verlopen ? "#FF9C9C" : "#F5B400"} aria-hidden />
            {verlopen ? `${verlopen} verlopen${binnenkort ? ` · ${binnenkort} binnenkort` : ""}` : `${waarschuwingen.length} ${waarschuwingen.length === 1 ? "certificaat verloopt" : "certificaten verlopen"} binnen 60 dagen`}
          </p>
          <ul className="flex flex-col">
            {waarschuwingen.map((w) => {
              const rechts = <span className="md-num shrink-0" style={{ fontSize: 13, color: w.dagen < 0 ? "#FF9C9C" : "#F5C84C" }}>{w.dagen < 0 ? `${Math.abs(w.dagen)} ${Math.abs(w.dagen) === 1 ? "dag" : "dagen"} verlopen` : w.dagen === 0 ? "vandaag" : `nog ${w.dagen} ${w.dagen === 1 ? "dag" : "dagen"}`}</span>;
              return (
                <li key={w.type}>
                  {kanBewerken
                    ? <button type="button" aria-label={`${w.label} verlengen`} onClick={() => setForm({ type: w.type })} className="w-full flex items-center justify-between gap-2 text-left" style={{ minHeight: 44, fontSize: 15 }}><span className="truncate">{w.label}</span>{rechts}</button>
                    : <div className="flex items-center justify-between gap-2" style={{ minHeight: 32, fontSize: 15 }}><span className="truncate">{w.label}</span>{rechts}</div>}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className="md-groep">
        {CERT_CONFIG.map((cfg) => {
          const items = groepen[cfg.type] ?? [];
          const naam = cfg.kortLabel || cfg.label;
          if (items.length === 0) {
            const inhoud = (
              <>
                <span className="md-tegel"><CircleDashed size={18} strokeWidth={2} color="#F5B400" aria-hidden /></span>
                <span className="flex-1 min-w-0">
                  <span className="block truncate" style={{ fontSize: 15, fontWeight: 500 }}>{naam}</span>
                  <span className="block" style={{ fontSize: 13, color: "#F5C84C" }}>Ontbreekt</span>
                </span>
                {kanBewerken && <span className="inline-flex items-center gap-1 shrink-0" style={{ fontSize: 14, fontWeight: 500, color: "#7BD99A" }}><Plus size={16} strokeWidth={2} aria-hidden />Toevoegen</span>}
              </>
            );
            return kanBewerken
              ? <button key={cfg.type} type="button" className="md-rij" aria-label={`${naam} toevoegen`} onClick={() => setForm({ type: cfg.type })}>{inhoud}</button>
              : <div key={cfg.type} className="md-rij">{inhoud}</div>;
          }
          const eerste = sorteerOpVervaldatum(items)[0];
          const status = STATUS[vervalSoort(eerste.vervaldatum)];
          const bewijzen = items.filter((c) => c.bestand_url).length;
          const meerdereData = items.filter((c) => c.vervaldatum).length > 1;
          const details = [
            ...(cfg.heeftNiveau ? items.map((c) => c.subtype).filter(Boolean) as string[] : []),
            ...(cfg.heeftGebieden && eerste.ggi_gebieden ? eerste.ggi_gebieden.map((g) => cfg.gebieden?.find((x) => x.code === g)?.label || g) : []),
            ...(cfg.type === "POORT" ? ["Behaald"] : []),
          ];
          return (
            <button key={cfg.type} type="button" className="md-rij" style={{ alignItems: "flex-start" }} aria-label={`${naam}, details bekijken`} onClick={() => setDetailType(cfg.type)}>
              <span className="md-tegel"><Award size={18} strokeWidth={2} color="#7BD99A" aria-hidden /></span>
              <span className="flex-1 min-w-0 flex flex-col gap-1">
                <span className="flex items-center justify-between gap-2">
                  <span className="truncate" style={{ fontSize: 15, fontWeight: 500 }}>{naam}{items.length > 1 && <span className="md-num" style={{ color: "#9DB8D6", fontWeight: 400 }}> · {items.length}×</span>}</span>
                  {cfg.heeftVervaldatum && eerste.vervaldatum && <Pil soort={status.pil}>{status.label}</Pil>}
                </span>
                {details.length > 0 && <span style={{ fontSize: 13, color: "#C9DDF2" }}>{details.join(" · ")}</span>}
                {cfg.heeftVervaldatum && eerste.vervaldatum && <span className="md-num" style={{ fontSize: 13, color: "#9DB8D6" }}>{meerdereData ? "Eerst verlopen: " : "Geldig tot: "}{datum(eerste.vervaldatum)}</span>}
                <span className="inline-flex items-center gap-1.5" style={{ fontSize: 13, color: bewijzen ? "#7BD99A" : "#F5C84C" }}>
                  <Paperclip size={14} strokeWidth={2} aria-hidden />{bewijzen > 1 ? `${bewijzen} bewijzen` : bewijzen === 1 ? "Bewijs aanwezig" : "Geen bewijs geüpload"}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      <Blad open={!!detailCfg} titel={detailCfg ? detailCfg.kortLabel || detailCfg.label : ""} onClose={() => setDetailType(null)}>
        {detailCfg && (
          <>
            <div className="flex items-center justify-between gap-2">
              <p className="md-num" style={{ fontSize: 13, color: "#C9DDF2" }}>{detailItems.length} {detailItems.length === 1 ? "registratie" : "registraties"} · {detailItems.filter((i) => i.bestand_url).length} met bewijs</p>
              {detailItems.length > 1 && (
                <div role="radiogroup" aria-label="Sorteren" className="flex p-1 gap-1" style={{ background: "#123459", borderRadius: 12 }}>
                  {(["datum", "status"] as const).map((k) => (
                    <button key={k} type="button" role="radio" aria-checked={sorteer === k} onClick={() => setSorteer(k)} className="capitalize"
                      style={{ minHeight: 44, padding: "0 12px", borderRadius: 9, fontSize: 13, fontWeight: 500, background: sorteer === k ? "#18A84A" : "transparent", color: sorteer === k ? "#081C33" : "#fff" }}>{k}</button>
                  ))}
                </div>
              )}
            </div>
            <div className="md-groep">
              {getoond.map((item) => {
                const soort = vervalSoort(item.vervaldatum);
                const gebieden = item.ggi_gebieden?.map((g) => detailCfg.gebieden?.find((x) => x.code === g)?.label || g) ?? [];
                return (
                  <div key={item.id} className="md-rij" style={{ flexDirection: "column", alignItems: "stretch", gap: 8 }}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p style={{ fontSize: 15, fontWeight: 500 }}>{item.subtype || item.naam || detailCfg.kortLabel || detailCfg.label}</p>
                        {gebieden.length > 0 && <p style={{ fontSize: 13, color: "#C9DDF2" }}>{gebieden.join(" · ")}</p>}
                        {item.vervaldatum && <p className="md-num" style={{ fontSize: 13, color: "#9DB8D6" }}>Geldig tot: <span style={{ color: "#fff" }}>{datum(item.vervaldatum, "d MMMM yyyy")}</span></p>}
                      </div>
                      <Pil soort={STATUS[soort].pil}>{STATUS[soort].label}</Pil>
                    </div>
                    {item.bestand_url
                      ? <button type="button" className="md-btn-sec self-start" style={{ minHeight: 44, fontSize: 14 }} onClick={() => openCertificaatBestand(item.bestand_url!)}><ExternalLink size={16} strokeWidth={2} aria-hidden /> {soort === "verlopen" ? "Verlopen bewijs openen" : "Bewijs openen"}</button>
                      : <p className="inline-flex items-center gap-1.5" style={{ fontSize: 13, color: "#F5C84C" }}><Paperclip size={14} strokeWidth={2} aria-hidden />Geen bewijs geüpload</p>}
                  </div>
                );
              })}
            </div>
            {kanBewerken && <button type="button" className="md-btn-primair w-full" onClick={() => { const t = detailCfg.type; setDetailType(null); setForm({ type: t }); }}>Bewerken of nieuw bewijs toevoegen</button>}
          </>
        )}
      </Blad>
    </div>
  );
}
