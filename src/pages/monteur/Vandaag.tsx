import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { addDays, format } from "date-fns";
import { nl } from "date-fns/locale";
import { Navigation, Phone, ShieldCheck, MessageCircle, Clock, CheckCircle2, XCircle, Hourglass, WifiOff } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/hooks/useProfile";
import { MonteurShell, OpdrachtgeverPunt } from "@/components/monteur/MonteurShell";
import { UrenBoekenSheet } from "@/components/monteur/UrenBoekenSheet";
import { useCollegaNamen, useGelezenStatus, useMijnBoekingen, useMijnPlanning } from "@/hooks/useMonteurData";
import { gewijzigdeDagen, groepeerPerLocatie, hhmm, kaartenUrl, opdrachtgeverKleur, type LocatieGroep } from "@/lib/monteurView";

const dagLabel = (d: string, patroon = "EEE d MMM") => format(new Date(d + "T12:00:00"), patroon, { locale: nl });

export function useVraagPlanner() {
  const { profileId } = useProfile();
  const navigate = useNavigate();
  return async (onderwerp: string) => {
    if (!profileId) return;
    const { data, error } = await supabase.from("gesprekken").insert({ medewerker_id: profileId, onderwerp }).select("id").single();
    if (error || !data) { toast.error("Gesprek starten mislukt"); return; }
    navigate(`/mededelingen?focus=${data.id}`);
  };
}

export function LocatieKaart({ groep, compact = false, groot = false }: { groep: LocatieGroep; compact?: boolean; groot?: boolean }) {
  const vraag = useVraagPlanner();
  const r = groep.regels[0];
  const eind = groep.regels.map((x) => hhmm(x.eindtijd)).sort().at(-1);
  const collegaIds = [...new Set(groep.regels.flatMap((x) => x.collega_ids ?? []))];
  const { data: namen } = useCollegaNamen(collegaIds);
  const activiteiten = [...new Set(groep.regels.map((x) => x.activiteit).filter(Boolean))];
  const contact = groep.regels.find((x) => x.contact_telefoon);
  return (
    <section className="md-card p-4 mb-3" aria-label={groep.locatie ?? r.project_naam}>
      <p className="md-num" style={{ fontSize: 14, color: "#C9DDF2" }}>{groot ? "Vandaag · " : ""}{groep.start} – {eind}</p>
      <h2 style={{ fontSize: compact ? 18 : 26, fontWeight: 500, lineHeight: 1.2, margin: "4px 0 10px" }}>{groep.locatie ?? r.project_naam}</h2>
      <div className="flex flex-wrap gap-2 mb-3">
        {r.opdrachtgever_naam && (
          <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1" style={{ border: "1px solid #1F4A75", fontSize: 13, color: "#C9DDF2" }}>
            <OpdrachtgeverPunt kleur={opdrachtgeverKleur(r.opdrachtgever_rang)} />{r.opdrachtgever_naam}
          </span>
        )}
        <span className="md-num inline-flex items-center rounded-full px-3 py-1" style={{ border: "1px solid #1F4A75", fontSize: 13, color: "#C9DDF2" }}>#{r.project_nummer}</span>
      </div>
      {!compact && (
        groep.locatie ? (
          <a className="md-btn-primair w-full" href={kaartenUrl(groep.locatie)} target="_blank" rel="noreferrer"><Navigation size={20} /> Navigeer</a>
        ) : (
          <div>
            <p style={{ fontSize: 14, color: "#C9DDF2", marginBottom: 8 }}>Geen adres in de planning</p>
            <button type="button" className="md-btn-sec w-full" onClick={() => vraag(`Adres voor ${r.project_naam} op ${dagLabel(r.datum)}`)}><MessageCircle size={18} /> Vraag planner</button>
          </div>
        )
      )}
      {!compact && (activiteiten.length > 0 || collegaIds.length > 0 || contact) && (
        <div className="mt-3 pt-3" style={{ borderTop: "1px solid #1F4A75" }}>
          {activiteiten.length > 0 && <p style={{ fontSize: 15 }}>{activiteiten.join(" · ")}</p>}
          {collegaIds.length > 0 && <p style={{ fontSize: 14, color: "#9DB8D6" }}>Met {collegaIds.map((id) => namen?.get(id)?.split(" ")[0] ?? "collega").join(", ")}</p>}
          {contact && (
            <a className="md-btn-sec mt-3 w-full" href={`tel:${contact.contact_telefoon}`}><Phone size={18} /> {contact.contactpersoon || "Uitvoerder"}</a>
          )}
        </div>
      )}
    </section>
  );
}

export default function Vandaag() {
  const navigate = useNavigate();
  const { profile } = useAuth();
  const nu = new Date();
  const vandaag = format(nu, "yyyy-MM-dd");
  const morgen = format(addDays(nu, 1), "yyyy-MM-dd");
  const { data, isLoading, isError, refetch } = useMijnPlanning(vandaag, morgen);
  const { data: boekingen = [] } = useMijnBoekingen(vandaag, vandaag);
  const gelezen = useGelezenStatus();
  const [sheet, setSheet] = useState<LocatieGroep | null>(null);

  // Gewijzigde dag: kijk een maand vooruit in de gepubliceerde planning.
  const { data: vooruit } = useMijnPlanning(vandaag, format(addDays(nu, 31), "yyyy-MM-dd"));
  const gewijzigd = useMemo(() => [...gewijzigdeDagen(vooruit?.regels ?? [], gelezen.data?.gelezen_op ?? null, gelezen.data?.laatst_gepubliceerd_op ?? null)].sort()[0] ?? null,
    [vooruit, gelezen.data]);

  const regels = data?.regels ?? [];
  const vandaagGroepen = groepeerPerLocatie(regels.filter((r) => r.datum === vandaag));
  const morgenGroepen = groepeerPerLocatie(regels.filter((r) => r.datum === morgen));
  const naDrie = nu.getHours() >= 15;
  const voornaam = profile?.full_name?.split(" ")[0] ?? "";
  const titel = <span className="capitalize">{dagLabel(vandaag, "EEE d MMM")} · {voornaam}</span>;

  const urenStatus = (() => {
    if (!vandaagGroepen.length) return null;
    const geldig = boekingen.filter((b) => b.status !== "afgekeurd");
    if (boekingen.some((b) => b.status === "afgekeurd") && !geldig.length) return { icon: XCircle, kleur: "#F07070", tekst: "Afgekeurd · tik om te corrigeren" };
    if (geldig.length && geldig.every((b) => b.status === "goedgekeurd")) return { icon: CheckCircle2, kleur: "#18A84A", tekst: "Goedgekeurd" };
    if (geldig.length) return { icon: Hourglass, kleur: "#C9DDF2", tekst: "Ingediend · wacht op akkoord" };
    return null;
  })();

  const vandaagBlok = (
    <>
      {vandaagGroepen.length === 0 ? (
        <section className="md-card p-4 mb-3"><p style={{ fontSize: 13, color: "#9DB8D6" }}>Vandaag</p><p style={{ fontSize: 20, fontWeight: 500 }}>Niets gepland</p></section>
      ) : vandaagGroepen.map((g, i) => <LocatieKaart key={g.sleutel} groep={g} groot={i === 0} compact={naDrie} />)}
    </>
  );
  const morgenBlok = naDrie && morgenGroepen.length ? (
    <>{morgenGroepen.map((g) => <LocatieKaart key={g.sleutel} groep={{ ...g }} />)}</>
  ) : (
    <button type="button" className="md-card w-full text-left p-4 mb-3" style={{ minHeight: 56 }} onClick={() => navigate(`/planning?dag=${morgen}`)}>
      <p className="capitalize" style={{ fontSize: 13, color: "#9DB8D6" }}>Morgen · {dagLabel(morgen, "EEE d MMM")}</p>
      <p style={{ fontSize: 16, fontWeight: 500, color: morgenGroepen.length ? "#fff" : "#6F8DB0" }}>{morgenGroepen.length ? morgenGroepen.map((g) => g.locatie ?? g.regels[0].project_naam).join(" · ") : "Nog niets gepland"}</p>
    </button>
  );

  return (
    <MonteurShell titel={titel}>
      {gewijzigd && (
        <button type="button" className="md-geel w-full rounded-2xl px-4 mb-3 flex items-center justify-between" style={{ minHeight: 52, fontSize: 15, fontWeight: 500 }}
          onClick={() => navigate(`/planning?dag=${gewijzigd}`)}>
          <span className="capitalize">{dagLabel(gewijzigd)} is gewijzigd</span><span>Bekijk</span>
        </button>
      )}
      {data?.offline && (
        <p className="flex items-center gap-1.5 mb-2 md-num" style={{ fontSize: 12, color: "#9DB8D6" }}>
          <WifiOff size={14} /> Offline · bijgewerkt {data.bijgewerktOp ? format(data.bijgewerktOp, "HH:mm") : "–"}
        </p>
      )}
      {isLoading ? <div className="md-card p-4 mb-3" style={{ minHeight: 200 }} aria-busy="true" /> :
        isError ? (
          <section className="md-card p-4 mb-3"><p style={{ fontSize: 15 }}>Planning laden mislukt.</p><button className="md-btn-sec mt-3" onClick={() => refetch()}>Opnieuw</button></section>
        ) : naDrie ? <>{morgenBlok}{vandaagBlok}</> : <>{vandaagBlok}</>}

      <div className="md-card p-4 mb-3 flex items-center gap-3" style={{ minHeight: 56 }}>
        <ShieldCheck size={22} color="#C9DDF2" aria-hidden /><span style={{ fontSize: 15, color: "#C9DDF2" }}>Doe je LMRA voordat je begint</span>
      </div>

      {vandaagGroepen.length > 0 && (
        <div className="md-card p-4 mb-3">
          <p style={{ fontSize: 13, color: "#9DB8D6" }}>Uren vandaag</p>
          {urenStatus && urenStatus.tekst !== "Afgekeurd · tik om te corrigeren" ? (
            <p className="flex items-center gap-2 mt-1" style={{ fontSize: 16, fontWeight: 500 }}><urenStatus.icon size={20} color={urenStatus.kleur} />{urenStatus.tekst}</p>
          ) : (
            <div className="flex items-center justify-between gap-3 mt-1">
              <span className="flex items-center gap-2" style={{ fontSize: 15, color: urenStatus ? "#F07070" : "#fff" }}>
                {urenStatus ? <XCircle size={18} /> : <Clock size={18} />}{urenStatus ? "Afgekeurd" : "Boek na je dienst"}
              </span>
              <button type="button" className="md-btn-primair" disabled={!!data?.offline} onClick={() => setSheet(vandaagGroepen[0])}>Uren boeken</button>
            </div>
          )}
          {data?.offline && <p style={{ fontSize: 13, color: "#9DB8D6", marginTop: 6 }}>Geen verbinding, boek later</p>}
        </div>
      )}

      {!naDrie && morgenBlok}

      <UrenBoekenSheet open={!!sheet} onClose={() => setSheet(null)} regels={sheet?.regels ?? []}
        dagRegels={regels.filter((r) => r.datum === vandaag)} dagBoekingen={boekingen} />
    </MonteurShell>
  );
}
