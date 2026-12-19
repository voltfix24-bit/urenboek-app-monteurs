import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { addDays, format } from "date-fns";
import { nl } from "date-fns/locale";
import { Navigation, Phone, ShieldCheck, MessageCircle, Clock, CheckCircle2, XCircle, Send, PencilLine, Wrench, CalendarDays, AlertTriangle, Package } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/hooks/useProfile";
import { MonteurShell, OpdrachtgeverPunt } from "@/components/monteur/MonteurShell";
import { Groep, Rij, Pil, Initialen } from "@/components/monteur/MonteurUI";
import { UrenBoekenSheet, geplandeUren } from "@/components/monteur/UrenBoekenSheet";
import { useCollegaNamen, useMijnBoekingen, useMijnPlanning } from "@/hooks/useMonteurData";
import { isOngezien, ongezieneDagen, wijzigingLabel } from "@/lib/planningRevisies";
import { SyncBalk } from "@/components/monteur/SyncBalk";
import { useVerversen } from "@/hooks/useSync";
import { vandaagNL } from "@/lib/datumNL";
import { useMijnStukwerk } from "@/hooks/useStukwerk";
import { doorgeefPad } from "@/components/monteur/StukwerkKlusKaart";
import { blokStatus } from "@/lib/stukwerk/regels";
import { fmtDuur, groepeerPerLocatie, heeftNogTeBoekenKlussen, hhmm, kaartenUrl, locatieVan, opdrachtgeverKleur, urenVandaagStatus, type LocatieGroep } from "@/lib/monteurView";

const dagLabel = (d: string, patroon = "EEE d MMM") => format(new Date(d + "T12:00:00"), patroon, { locale: nl });

export function useVraagPlanner() {
  const { profileId } = useProfile();
  const navigate = useNavigate();
  return async (onderwerp: string) => {
    if (!profileId) return;
    const { data, error } = await supabase.from("gesprekken").insert({ medewerker_id: profileId, onderwerp }).select("id").single();
    if (error || !data) { toast.error("Het gesprek met je planner kon niet worden gestart. Probeer het opnieuw."); return; }
    navigate(`/mededelingen?focus=${data.id}`);
  };
}

function splitsAdres(loc: string): [string, string | null] {
  const i = loc.lastIndexOf(",");
  return i > 0 ? [loc.slice(0, i).trim(), loc.slice(i + 1).trim()] : [loc, null];
}

function GeenAdres({ groep }: { groep: LocatieGroep }) {
  const vraag = useVraagPlanner();
  const r = groep.regels[0];
  return (
    <div className="rounded-2xl p-4" style={{ background: "#0A2440" }}>
      <p style={{ fontSize: 15, color: "#C9DDF2", marginBottom: 10 }}>Er staat geen adres in de planning</p>
      <button type="button" className="md-btn-sec w-full" onClick={() => vraag(`Adres voor ${r.project_naam} op ${dagLabel(r.datum)}`)}><MessageCircle size={18} strokeWidth={2} /> Vraag planner</button>
    </div>
  );
}

/** Hoofdblok van een locatie: opdrachtgever, adres, tijden, Navigeer en snelknoppen. */
export function LocatieHoofdblok({ groep, label, stukwerkIds }: { groep: LocatieGroep; label?: string; stukwerkIds?: Set<string> }) {
  const vraag = useVraagPlanner();
  const r = groep.regels[0];
  const start = groep.start;
  const eind = groep.regels.map((x) => hhmm(x.eindtijd)).sort().at(-1) ?? "";
  // Stukwerkregels hebben geen uren: die tellen niet mee en tonen geen tijden.
  const urenRegels = groep.regels.filter((x) => !stukwerkIds?.has(x.id));
  const gepland = urenRegels.reduce((s, x) => s + geplandeUren(x), 0);
  const contact = groep.regels.find((x) => x.contact_telefoon);
  const [straat, plaats] = groep.locatie ? splitsAdres(groep.locatie) : [r.project_naam, null];
  return (
    <section aria-label={groep.locatie ?? r.project_naam} className="mb-2">
      {label && <p style={{ fontSize: 13, color: "#9DB8D6", marginBottom: 4 }}>{label}</p>}
      <p className="flex items-center gap-2" style={{ fontSize: 13, color: "#C9DDF2" }}>
        {r.opdrachtgever_naam && <><OpdrachtgeverPunt kleur={opdrachtgeverKleur(r.opdrachtgever_rang)} />{r.opdrachtgever_naam} · </>}
        <span className="md-num">#{r.project_nummer}</span>
      </p>
      <h2 style={{ fontSize: 28, fontWeight: 500, lineHeight: 1.15, marginTop: 6 }}>{straat}</h2>
      {plaats && <p style={{ fontSize: 17, color: "#C9DDF2" }}>{plaats}</p>}
      {urenRegels.length === 0 ? <p className="my-4" style={{ fontSize: 15, color: "#C9DDF2" }}>Stukwerk · je geeft aantallen door, geen uren</p> : <div className="md-groep grid grid-cols-3 my-4">
        {[["Start", start], ["Einde", eind], ["Gepland", fmtDuur(gepland * 60)]].map(([k, v], i) => (
          <div key={k} className="px-3 py-3" style={{ borderLeft: i ? "1px solid #1C4570" : undefined }}>
            <p style={{ fontSize: 13, color: "#9DB8D6" }}>{k}</p><p className="md-num" style={{ fontSize: 20, fontWeight: 500 }}>{v}</p>
          </div>
        ))}
      </div>}
      {groep.locatie
        ? <a className="md-btn-primair w-full" href={kaartenUrl(groep.locatie)} target="_blank" rel="noreferrer"><Navigation size={20} strokeWidth={2} /> Navigeer</a>
        : <GeenAdres groep={groep} />}
      <div className={`grid gap-3 mt-3 ${contact ? "grid-cols-2" : "grid-cols-1"}`}>
        {contact && (
          <a href={`tel:${contact.contact_telefoon}`} className="flex flex-col items-center justify-center gap-1 rounded-2xl" style={{ height: 68, background: "#1A4675" }}>
            <Phone size={20} strokeWidth={2} /><span style={{ fontSize: 13 }}>{contact.contactpersoon || "Uitvoerder"}</span>
          </a>
        )}
        <button type="button" onClick={() => vraag(`Vraag over ${r.project_naam} op ${dagLabel(r.datum)}`)} className="flex flex-col items-center justify-center gap-1 rounded-2xl" style={{ height: 68, background: "#1A4675" }}>
          <MessageCircle size={20} strokeWidth={2} /><span style={{ fontSize: 13 }}>Planner</span>
        </button>
      </div>
    </section>
  );
}

/** Rijen per activiteit met collega's. */
export function ActiviteitRijen({ groepen }: { groepen: LocatieGroep[] }) {
  const regels = groepen.flatMap((g) => g.regels);
  const { data: namen } = useCollegaNamen(regels.flatMap((r) => r.collega_ids ?? []));
  return (
    <>
      {regels.map((r) => {
        const col = (r.collega_ids ?? []).map((id) => namen?.get(id) ?? "Collega");
        return <Rij key={r.id} icon={Wrench} titel={r.activiteit || r.project_naam}
          meta={col.length ? `Met ${col.map((n) => n.split(" ")[0]).join(", ")}` : `${hhmm(r.starttijd)} – ${hhmm(r.eindtijd)}`}
          rechts={col.length ? <Initialen namen={col} /> : undefined} />;
      })}
    </>
  );
}

export default function Vandaag() {
  const navigate = useNavigate();
  const { profile } = useAuth();
  const nu = new Date();
  const vandaag = format(nu, "yyyy-MM-dd");
  const morgen = format(addDays(nu, 1), "yyyy-MM-dd");
  const { data, isLoading, isError, isFetching, refetch } = useMijnPlanning(vandaag, morgen);
  const ververs = useVerversen();
  const { data: boekingen = [] } = useMijnBoekingen(vandaag, vandaag);
  // Ruimer dan vandaag en morgen, zodat een blok compleet is en naar de juiste laatste dag wijst.
  const { data: stukwerk = [], isError: stukFout } = useMijnStukwerk(format(addDays(nu, -31), "yyyy-MM-dd"), format(addDays(nu, 31), "yyyy-MM-dd"));
  const stukIds = useMemo(() => new Set(stukwerk.map((s) => s.planning_id)), [stukwerk]);
  const [sheet, setSheet] = useState(false);
  const [lmra, setLmra] = useState(false);
  const { data: vooruit } = useMijnPlanning(vandaag, format(addDays(nu, 31), "yyyy-MM-dd"));
  // Wijzigingen in de gepubliceerde planning die je nog niet hebt geopend; hier wordt niets als bekeken gemeld.
  const ongezien = useMemo(() => ongezieneDagen(vooruit?.revisies ?? {}, vooruit?.gezien ?? {}, vandaagNL()), [vooruit]);
  const gewijzigd = ongezien[0] ?? null;
  const vandaagVervallen = data?.revisies?.[vandaag]?.soort === "vervallen" && isOngezien(vandaag, data.revisies, data.gezien ?? {});

  const regels = data?.regels ?? [];
  const vandaagGroepen = groepeerPerLocatie(regels.filter((r) => r.datum === vandaag));
  const morgenGroepen = groepeerPerLocatie(regels.filter((r) => r.datum === morgen));
  const naDrie = nu.getHours() >= 15;
  const klussenVandaag = regels.filter((r) => r.datum === vandaag && stukIds.has(r.id));
  const urenRegels = regels.filter((r) => r.datum === vandaag && !stukIds.has(r.id));
  const urenGroepen = groepeerPerLocatie(urenRegels);
  const voornaam = profile?.full_name?.split(" ")[0] ?? "";

  const titel = (
    <div>
      <p className="capitalize" style={{ fontSize: 13, color: "#9DB8D6" }}>{dagLabel(vandaag, "EEEE d MMMM")}</p>
      <h1 style={{ fontSize: 22, fontWeight: 500 }}>Salaam alaikoum, {voornaam}</h1>
    </div>
  );

  const urenStatus = urenVandaagStatus(boekingen);
  const nogTeBoeken = heeftNogTeBoekenKlussen(urenRegels, boekingen);
  const urenRechts = !urenGroepen.length || nogTeBoeken ? null
    : urenStatus === "afgekeurd" ? <Pil soort="afgekeurd" icon={XCircle}>Afgekeurd</Pil>
    : urenStatus === "goedgekeurd" ? <Pil soort="goedgekeurd" icon={CheckCircle2}>Goedgekeurd</Pil>
    : urenStatus === "concept" ? <Pil soort="neutraal" icon={PencilLine}>Concept</Pil>
    : urenStatus === "ingediend" ? <Pil soort="ingediend" icon={Send}>Ingediend</Pil> : null;

  const morgenMeta = morgenGroepen.length ? morgenGroepen.map((g) => g.locatie ?? g.regels[0].project_naam).join(" · ") : "Nog niets gepland";
  const toonMorgenBoven = naDrie && morgenGroepen.length > 0;

  return (
    <MonteurShell titel={titel} opVerversen={ververs}>
      {gewijzigd && (
        <button type="button" onClick={() => navigate(`/planning?dag=${gewijzigd}`)} className="w-full flex items-center gap-3 rounded-2xl px-4 mb-4"
          style={{ minHeight: 58, background: "rgba(245,180,0,0.12)", border: "1px solid rgba(245,180,0,0.45)" }}>
          <AlertTriangle size={20} strokeWidth={2} color="#F5B400" />
          <span className="flex-1 text-left" style={{ fontSize: 15 }}><span className="capitalize">{dagLabel(gewijzigd)}</span>: {wijzigingLabel(vooruit?.revisies[gewijzigd])}{ongezien.length > 1 ? ` · en nog ${ongezien.length - 1} ${ongezien.length === 2 ? "dag" : "dagen"}` : ""}</span>
          <span style={{ fontSize: 15, color: "#F5B400", fontWeight: 500 }}>Bekijk</span>
        </button>
      )}
      <SyncBalk bijgewerktOp={data?.bijgewerktOp ?? null} offline={!!data?.offline} fout={!!data?.fout || isError} bezig={isFetching} />

      {isLoading ? <div className="md-groep mb-3" style={{ minHeight: 260 }} aria-busy="true" /> : isError ? (
        <div className="md-groep p-4 mb-3"><p style={{ fontSize: 15 }}>Je planning kon niet worden geladen. Controleer je verbinding.</p><button className="md-btn-sec mt-3" onClick={() => refetch()}>Opnieuw proberen</button></div>
      ) : toonMorgenBoven ? (
        morgenGroepen.map((g, i) => <LocatieHoofdblok key={g.sleutel} groep={g} stukwerkIds={stukIds} label={i === 0 ? `Morgen · ${dagLabel(morgen)}` : undefined} />)
      ) : vandaagGroepen.length === 0 ? (
        <div className="md-groep p-4 mb-3"><p style={{ fontSize: 13, color: "#9DB8D6" }}>Vandaag</p><p style={{ fontSize: 20, fontWeight: 500 }}>{vandaagVervallen ? "Vervallen: je staat vandaag niet meer ingepland" : "Niets gepland"}</p></div>
      ) : vandaagGroepen.map((g) => <LocatieHoofdblok key={g.sleutel} groep={g} stukwerkIds={stukIds} />)}

      {vandaagGroepen.length > 0 && (
        <Groep kop="Werk vandaag">
          {toonMorgenBoven && vandaagGroepen.map((g) => <Rij key={g.sleutel} icon={CalendarDays} titel={g.locatie ?? g.regels[0].project_naam} meta={`Vandaag · ${g.start}`} />)}
          <ActiviteitRijen groepen={vandaagGroepen} />
          <Rij icon={ShieldCheck} titel="Doe je LMRA voordat je begint" meta={lmra ? "Taak, gevaren, maatregelen, veilig? Twijfel = stop." : "Laatste-minuut-risicoanalyse"} chevron onClick={() => setLmra(!lmra)} />
        </Groep>
      )}

      <Groep kop="Straks">
        {stukFout && <Rij icon={AlertTriangle} titel="Stukwerk kon niet worden geladen" meta="Probeer het later opnieuw" />}
        {klussenVandaag.map((k) => {
          // Een blok geef je één keer door, op de laatste dag: de rij wijst dan naar precies die klus.
          const eigen = stukwerk.find((s) => s.planning_id === k.id);
          const blok = eigen ? blokStatus(eigen, stukwerk) : null;
          const later = blok && !blok.isLaatsteDag ? blok : null;
          const waar = locatieVan(k) ?? k.project_naam;
          return <Rij key={k.id} icon={Package} titel="Aantallen doorgeven"
            meta={data?.offline ? "Geen verbinding, geef ze later door" : later ? `${waar} · blok, doorgeven op ${dagLabel(later.laatsteDag)}` : `${waar} · na deze klus`}
            chevron onClick={data?.offline ? undefined : () => navigate(later ? doorgeefPad(later.laatsteId, later.laatsteDag) : doorgeefPad(k.id, k.datum))} />;
        })}
        {urenGroepen.length > 0 && !stukFout && (
          urenRechts ? <Rij icon={Clock} titel="Uren vandaag" meta={urenStatus === "concept" ? "Nog niet ingediend · bekijk in Uren" : klussenVandaag.length > 0 ? "Voor je werk op uurbasis · bekijk in Uren" : "Bekijk in Uren"} rechts={urenRechts} onClick={() => navigate("/uren")} />
            : <Rij icon={Clock} titel="Uren boeken" meta={data?.offline ? "Geen verbinding, boek ze later" : klussenVandaag.length > 0 ? "Voor je werk op uurbasis" : "Na je werkdag"} chevron onClick={data?.offline ? undefined : () => setSheet(true)} />
        )}
        {!toonMorgenBoven && <Rij icon={CalendarDays} titel={<span className="capitalize">Morgen · {dagLabel(morgen)}</span>} meta={morgenMeta} chevron onClick={() => navigate(`/planning?dag=${morgen}`)} />}
      </Groep>

      <UrenBoekenSheet open={sheet} onClose={() => setSheet(false)} regels={urenRegels}
        dagRegels={urenRegels} dagBoekingen={boekingen} />
    </MonteurShell>
  );
}
