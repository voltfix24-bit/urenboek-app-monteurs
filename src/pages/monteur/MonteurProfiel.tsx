import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { addDays, differenceInDays, format, parseISO } from "date-fns";
import { nl } from "date-fns/locale";
import {
  Mail, Phone, MapPin, CalendarDays, HeartPulse, Car, Award, FileText, CalendarOff, ListChecks, Building2, Receipt,
  Thermometer, CalendarPlus, Palmtree, ScanFace, KeyRound, Smartphone, ChevronRight, ChevronLeft, AlertTriangle, LogOut, type LucideIcon,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/hooks/useProfile";
import { useNavBadges } from "@/hooks/useNavBadges";
import { useMijnPlanning } from "@/hooks/useMonteurData";
import { usePasskeyStatus } from "@/hooks/usePasskeyStatus";
import { mutate } from "@/lib/supabaseHelpers";
import { formatDatum } from "@/lib/formatting";
import {
  aandachtTitel, certificatenSamenvatting, initialenVan, ontbrekendeNamen, ontbrekendeVelden, type GegevenVeld,
} from "@/lib/profielGegevens";
import { MonteurShell } from "@/components/monteur/MonteurShell";
import { Groep, Rij, Pil } from "@/components/monteur/MonteurUI";
import { GegevenSheet } from "@/components/monteur/profiel/GegevenSheet";
import { ZzpSheet } from "@/components/monteur/profiel/ZzpSheet";
import { BottomNav } from "@/components/BottomNav";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { Spinner } from "@/components/ui/Spinner";
import CertificatenOverzicht from "@/components/CertificatenOverzicht";
import { MonteurContractSection, laadMijnContract } from "@/components/profiel/ContractSectie";
import { WachtwoordWijzigen } from "@/components/profiel/WachtwoordWijzigen";
import { PasskeyBeveiliging } from "@/components/PasskeyBeveiliging";
import { triggerInstallPrompt, canShowInstallPrompt } from "@/components/InstallPrompt";

const PROFIEL_KOLOMMEN = "id, full_name, telefoon, adres, rijbewijs, vaste_vrije_dagen, kvk_nummer, btw_nummer, iban, bedrijfsnaam, contactpersoon, betalingstermijn, factuuradres, geboortedatum, account_status, is_onderaannemer, noodcontact_naam, noodcontact_tel";
const DAGEN_LABEL = ["Zo", "Ma", "Di", "Wo", "Do", "Vr", "Za"];
const DAG_VOLGORDE = [1, 2, 3, 4, 5, 6, 0];
const DELEN = { certificaten: "Certificaten en aanwijzingen", contract: "Contract", beveiliging: "Inloggen met Face ID" } as const;
type Deel = keyof typeof DELEN;
type Blad = { soort: "gegeven"; velden: GegevenVeld[]; stappen: boolean; nr: number } | { soort: "vrijedagen" | "wachtwoord" | "zzp" | "uitloggen" } | null;

const GROEN = "#7BD99A";
const GEEL = "#F5C84C";
const AFWEZIG: Record<string, { label: string; icon: LucideIcon }> = {
  ziek: { label: "Ziek", icon: Thermometer }, vakantie: { label: "Vakantie", icon: Palmtree }, verlof: { label: "Verlof", icon: Palmtree },
};

/** Rij in "Mijn gegevens": klein label boven, waarde eronder; leeg toont "Toevoegen". */
function GegevenRij({ icon: Icon, label, waarde, onClick }: { icon: LucideIcon; label: string; waarde: string | null; onClick?: () => void }) {
  const inhoud = (
    <>
      <span className="md-tegel"><Icon size={18} strokeWidth={2} color="#C9DDF2" aria-hidden /></span>
      <span className="flex-1 min-w-0">
        <span className="block" style={{ fontSize: 13, color: "#9DB8D6" }}>{label}</span>
        <span className="block truncate" style={{ fontSize: 15, fontWeight: 500, color: waarde ? "#fff" : GROEN }}>{waarde || "Toevoegen"}</span>
      </span>
      {onClick && <ChevronRight size={18} strokeWidth={2} color="#9DB8D6" aria-hidden />}
    </>
  );
  return onClick ? <button type="button" className="md-rij" onClick={onClick}>{inhoud}</button> : <div className="md-rij">{inhoud}</div>;
}

function periode(van: string, tot: string) {
  const a = format(parseISO(van), "EEE d MMM", { locale: nl });
  return van === tot ? a : `${a} t/m ${format(parseISO(tot), "EEE d MMM", { locale: nl })}`;
}

export default function MonteurProfiel() {
  const { user, rolLabel, signOut } = useAuth();
  const { refetch: ververContext } = useProfile();
  const { badges } = useNavBadges();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const deel = (params.get("deel") && params.get("deel")! in DELEN ? params.get("deel") : null) as Deel | null;
  const openDeel = (d: Deel) => setParams((p) => { const n = new URLSearchParams(p); n.set("deel", d); return n; });
  const sluitDeel = () => setParams((p) => { const n = new URLSearchParams(p); n.delete("deel"); return n; }, { replace: true });
  const [blad, setBlad] = useState<Blad>(null);
  const [bezig, setBezig] = useState(false);
  const vandaag = format(new Date(), "yyyy-MM-dd");

  const profielQ = useQuery({
    queryKey: ["mijn-profiel", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select(PROFIEL_KOLOMMEN).eq("user_id", user!.id).single();
      if (error) throw error;
      return data;
    },
  });
  const profiel = profielQ.data;
  const pid = profiel?.id;

  const certsQ = useQuery({
    queryKey: ["mijn-certificaten", pid],
    enabled: !!pid,
    queryFn: async () => {
      const { data, error } = await supabase.from("certificaten").select("id, type, naam, vervaldatum, subtype, ggi_gebieden, bestand_url").eq("medewerker_id", pid!).order("type");
      if (error) throw error;
      return data ?? [];
    },
  });
  const afwezigQ = useQuery({
    queryKey: ["mijn-afwezigheid", pid, vandaag],
    enabled: !!pid,
    queryFn: async () => {
      const { data, error } = await supabase.from("beschikbaarheid").select("id, type, datum_van, datum_tot, status")
        .eq("medewerker_id", pid!).gte("datum_tot", vandaag).neq("status", "afgekeurd").order("datum_van").limit(20);
      if (error) throw error;
      return data ?? [];
    },
  });
  const contractQ = useQuery({ queryKey: ["mijn-contract", pid], enabled: !!pid, queryFn: () => laadMijnContract(pid!) });
  const stukwerkQ = useQuery({
    queryKey: ["mijn-stukwerk-instelling", pid],
    enabled: !!pid,
    queryFn: async () => {
      const { data, error } = await supabase.from("stukwerk_medewerkers").select("opdrachtgever_id").eq("medewerker_id", pid!).eq("actief", true);
      if (error) throw error;
      return (data ?? []).map((r) => r.opdrachtgever_id);
    },
  });
  // De naam van de opdrachtgever komt uit de eigen planning; de opdrachtgeverlijst zelf is niet voor monteurs.
  const stukwerkIds = stukwerkQ.data ?? [];
  const { data: plan } = useMijnPlanning(format(addDays(new Date(), -45), "yyyy-MM-dd"), format(addDays(new Date(), 60), "yyyy-MM-dd"));
  const stukwerkNamen = stukwerkIds.map((id) => plan?.regels.find((r) => r.opdrachtgever_id === id)?.opdrachtgever_naam).filter(Boolean) as string[];
  const heeftStukwerk = stukwerkIds.length > 0;
  const stukwerkNaam = stukwerkNamen.length ? [...new Set(stukwerkNamen)].join(", ") : null;

  // Staat inloggen met Face ID aan? Alleen tellen; beheren gebeurt in het bestaande onderdeel.
  const passkeyStatus = usePasskeyStatus();
  const [passkeys, setPasskeys] = useState<number | null>(null);
  useEffect(() => {
    let actueel = true;
    setPasskeys(null);
    if (!user?.id || passkeyStatus !== "beschikbaar") return;
    supabase.auth.passkey.list().then(({ data, error }) => { if (actueel && !error && data) setPasskeys(data.length); }).catch(() => undefined);
    return () => { actueel = false; };
  }, [user?.id, passkeyStatus, deel]);

  const bewaar = async (patch: Record<string, unknown>) => {
    if (!pid) return { ok: false, compleet: false };
    const ok = await mutate(supabase.from("profiles").update(patch as never).eq("id", pid));
    if (!ok) return { ok, compleet: false };
    const nieuw = await profielQ.refetch();
    ververContext();
    return { ok, compleet: ontbrekendeVelden(nieuw.data).length === 0 };
  };

  if (profielQ.isLoading) return <MonteurShell titel="Profiel" nav={<BottomNav badges={badges} />}><div className="flex justify-center py-16"><Spinner center={false} /></div></MonteurShell>;
  if (!profiel) {
    return (
      <MonteurShell titel="Profiel" nav={<BottomNav badges={badges} />}>
        <div className="md-groep p-4 mt-4 flex flex-col gap-3">
          <p style={{ fontSize: 15 }}>Je profiel kon niet worden geladen.</p>
          <button type="button" className="md-btn-sec" onClick={() => profielQ.refetch()}>Opnieuw proberen</button>
          <button type="button" className="md-btn-sec" style={{ color: "#FF9A9D" }} onClick={signOut}>Uitloggen</button>
        </div>
      </MonteurShell>
    );
  }

  if (deel) {
    return (
      <MonteurShell nav={<BottomNav badges={badges} />} titel={
        <div className="flex items-center gap-2">
          <button type="button" aria-label="Terug naar profiel" onClick={sluitDeel} className="inline-flex items-center justify-center rounded-xl" style={{ width: 44, height: 44, background: "#1A4675" }}><ChevronLeft size={20} strokeWidth={2} /></button>
          <h1 style={{ fontSize: 20, fontWeight: 500 }}>{DELEN[deel]}</h1>
        </div>
      }>
        <div className="pt-2">
          {deel === "certificaten" && <CertificatenOverzicht certificaten={certsQ.data ?? []} toonToevoegen medewerker_id={pid} onRefresh={() => certsQ.refetch()} />}
          {deel === "contract" && <MonteurContractSection profileId={pid ?? null} />}
          {deel === "beveiliging" && <PasskeyBeveiliging key={user?.id ?? "geen"} userId={user?.id} />}
        </div>
      </MonteurShell>
    );
  }

  const mist = ontbrekendeVelden(profiel);
  const onboarding = profiel.account_status === "onboarding";
  const vrijeDagen = (profiel.vaste_vrije_dagen ?? []) as number[];
  const certs = certsQ.data ?? [];
  const certInfo = certificatenSamenvatting(certs, new Date());
  const contract = contractQ.data as { status: string; einddatum: string | null } | null | undefined;
  const contractDagen = contract?.einddatum ? differenceInDays(parseISO(contract.einddatum), new Date()) : null;
  const contractTekst = !contract ? "Geen actief contract"
    : contract.status === "ondertekend_beiden" ? (contractDagen !== null && contractDagen >= 0 && contractDagen <= 30 ? "Actief · verloopt binnenkort" : "Actief")
    : contract.status === "ondertekend_ot" ? "Wacht op TerreVolt" : "Wacht op jouw handtekening";
  const contractLetOp = contract?.status === "verstuurd" || contractTekst.includes("binnenkort");
  const zzpTitel = profiel.is_onderaannemer ? "Bedrijfsgegevens" : "ZZP-gegevens";
  const zzpCompleet = !!profiel.kvk_nummer && !!profiel.iban;
  const openVeld = (veld: GegevenVeld) => setBlad({ soort: "gegeven", velden: [veld], stappen: false, nr: Date.now() });
  const noodcontact = [profiel.noodcontact_naam, profiel.noodcontact_tel].filter(Boolean).join(" · ") || null;

  const wisselRijbewijs = async () => {
    if (bezig) return;
    setBezig(true);
    await bewaar({ rijbewijs: !profiel.rijbewijs });
    setBezig(false);
  };
  const wisselVrijeDag = async (dag: number) => {
    if (bezig) return;
    setBezig(true);
    await bewaar({ vaste_vrije_dagen: vrijeDagen.includes(dag) ? vrijeDagen.filter((d) => d !== dag) : [...vrijeDagen, dag] });
    setBezig(false);
  };

  return (
    <MonteurShell titel="Profiel" nav={<BottomNav badges={badges} />}>
      {/* Wie ben ik */}
      <section className="md-groep flex items-center gap-3.5 p-4 mt-1" aria-label="Mijn account">
        <span aria-hidden className="inline-flex items-center justify-center rounded-full flex-shrink-0" style={{ width: 56, height: 56, background: "#2A5482", fontSize: 20, fontWeight: 500 }}>{initialenVan(profiel.full_name)}</span>
        <div className="min-w-0">
          <p className="truncate" style={{ fontSize: 20, fontWeight: 500 }}>{profiel.full_name}</p>
          <p style={{ fontSize: 13, color: "#C9DDF2", marginTop: 2 }}>{rolLabel} · TerreVolt</p>
          <div className="flex flex-wrap gap-1.5 mt-2">
            {heeftStukwerk && <span className="md-label" style={{ background: "#2E2A6B", color: "#C9C4FF" }}>{stukwerkNaam ? `Stukwerk ${stukwerkNaam}` : "Stukwerk"}</span>}
            {profiel.account_status === "active" && <span className="md-label" style={{ background: "#1E5B3A", color: GROEN }}>Account actief</span>}
            {onboarding && <span className="md-label" style={{ background: "rgba(245,180,0,0.16)", color: GEEL }}>Account nog niet actief</span>}
          </div>
        </div>
      </section>

      {onboarding && (
        <section className="mt-3 flex flex-col gap-2.5" style={{ background: "rgba(245,180,0,0.12)", border: "1px solid rgba(245,180,0,0.45)", borderRadius: 18, padding: "14px 16px" }}>
          <div>
            <p style={{ fontSize: 15, fontWeight: 500, color: GEEL }}>Account nog niet actief</p>
            <p style={{ fontSize: 13, color: "#C9DDF2", marginTop: 2 }}>Vul je gegevens aan en rond je onboarding af.</p>
          </div>
          <button type="button" className="md-geel w-full" style={{ height: 48, borderRadius: 12, fontSize: 15, fontWeight: 500 }} onClick={() => navigate("/onboarding-welkom")}>Naar onboarding</button>
        </section>
      )}

      {mist.length > 0 && (
        <section className="mt-3 flex flex-col gap-2.5" style={{ background: "rgba(245,180,0,0.12)", border: "1px solid rgba(245,180,0,0.45)", borderRadius: 18, padding: "14px 16px" }}>
          <div>
            <p style={{ fontSize: 15, fontWeight: 500, color: GEEL }}>{aandachtTitel(mist.length)}</p>
            <p style={{ fontSize: 13, color: "#C9DDF2", marginTop: 2 }}>{ontbrekendeNamen(mist)}</p>
          </div>
          <button type="button" className="md-geel w-full" style={{ height: 48, borderRadius: 12, fontSize: 15, fontWeight: 500 }} onClick={() => setBlad({ soort: "gegeven", velden: mist, stappen: true, nr: Date.now() })}>Nu invullen</button>
        </section>
      )}

      <Groep kop="Mijn gegevens">
        <GegevenRij icon={Mail} label="E-mail" waarde={user?.email ?? "Onbekend"} />
        <GegevenRij icon={Phone} label="Telefoonnummer" waarde={profiel.telefoon || null} onClick={() => openVeld("telefoon")} />
        <GegevenRij icon={MapPin} label="Adres" waarde={profiel.adres || null} onClick={() => openVeld("adres")} />
        <GegevenRij icon={CalendarDays} label="Geboortedatum" waarde={profiel.geboortedatum ? formatDatum(profiel.geboortedatum) : null} onClick={() => openVeld("geboortedatum")} />
        <GegevenRij icon={HeartPulse} label="Noodcontact" waarde={noodcontact} onClick={() => openVeld("noodcontact")} />
        <button type="button" role="switch" aria-checked={!!profiel.rijbewijs} disabled={bezig} className="md-rij" onClick={wisselRijbewijs}>
          <span className="md-tegel"><Car size={18} strokeWidth={2} color="#C9DDF2" aria-hidden /></span>
          <span className="flex-1 min-w-0">
            <span className="block" style={{ fontSize: 13, color: "#9DB8D6" }}>Rijbewijs B</span>
            <span className="block" style={{ fontSize: 15, fontWeight: 500 }}>{profiel.rijbewijs ? "Ja" : "Nee"}</span>
          </span>
          <span aria-hidden className="flex items-center" style={{ width: 48, height: 28, borderRadius: 14, padding: 3, background: profiel.rijbewijs ? "#18A84A" : "#4A6F96", justifyContent: profiel.rijbewijs ? "flex-end" : "flex-start" }}>
            <span style={{ width: 22, height: 22, borderRadius: 9999, background: "#fff" }} />
          </span>
        </button>
      </Groep>

      <Groep kop="Werk">
        <Rij icon={Award} titel="Certificaten en aanwijzingen" onClick={() => openDeel("certificaten")}
          meta={<span style={{ color: certInfo.toon === "ok" ? "#9DB8D6" : certInfo.toon === "verlopen" ? "#FF9A9D" : GEEL }}>{certInfo.toon === "leeg" ? "Nog niets toegevoegd · VCA, aanwijzing LS/MS" : certInfo.tekst}</span>}
          rechts={certInfo.toon === "leeg" ? <span style={{ fontSize: 13, fontWeight: 500, color: GROEN }}>Toevoegen</span> : certInfo.toon !== "ok" ? <AlertTriangle size={18} strokeWidth={2} color={certInfo.toon === "verlopen" ? "#FF9A9D" : GEEL} aria-hidden /> : undefined}
          chevron={certInfo.toon !== "leeg"} />
        <Rij icon={FileText} titel="Contract" meta={<span style={{ color: contractLetOp ? GEEL : "#9DB8D6" }}>{contractQ.isLoading ? "Laden…" : contractTekst}</span>} onClick={() => openDeel("contract")} chevron />
        <Rij icon={CalendarOff} titel="Vaste vrije dagen" meta={vrijeDagen.length ? DAG_VOLGORDE.filter((d) => vrijeDagen.includes(d)).map((d) => DAGEN_LABEL[d]).join(", ") : "Geen"} onClick={() => setBlad({ soort: "vrijedagen" })} chevron />
        {heeftStukwerk && <Rij icon={ListChecks} iconKleur="#C9C4FF" titel={stukwerkNaam ? `Stukwerk voor ${stukwerkNaam}` : "Stukwerk"} meta="Stuks doorgeven doe je bij Planning" />}
      </Groep>

      <Groep kop={zzpTitel}>
        <Rij icon={Building2} titel={profiel.bedrijfsnaam || zzpTitel} onClick={() => setBlad({ soort: "zzp" })} chevron
          meta={zzpCompleet ? "KvK en IBAN ingevuld" : <span style={{ color: GEEL }}>Vul aan om inkooporders te kunnen ontvangen</span>}
          rechts={<Pil soort={zzpCompleet ? "goedgekeurd" : "niet_geboekt"}>{zzpCompleet ? "Compleet" : "Incompleet"}</Pil>} />
        <Rij icon={Receipt} titel="Mijn inkooporders" meta="Bekijk je orders en PDF's" onClick={() => navigate("/mijn-orders")} chevron />
      </Groep>

      <h2 className="md-kop">Afwezig</h2>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => navigate("/ziek-melden")} className="flex flex-col gap-1.5 text-left" style={{ minHeight: 76, borderRadius: 16, background: "#123459", padding: "12px 14px" }}>
          <Thermometer size={20} strokeWidth={2} color="#FF9A9D" aria-hidden /><span style={{ fontSize: 15, fontWeight: 500 }}>Ziek melden</span>
        </button>
        <button type="button" onClick={() => navigate("/verlof-aanvragen")} className="flex flex-col gap-1.5 text-left" style={{ minHeight: 76, borderRadius: 16, background: "#123459", padding: "12px 14px" }}>
          <CalendarPlus size={20} strokeWidth={2} color={GROEN} aria-hidden /><span style={{ fontSize: 15, fontWeight: 500 }}>Vrij aanvragen</span>
        </button>
      </div>
      <div className="md-groep mt-2">
        {afwezigQ.isError ? <p style={{ padding: "12px 14px", fontSize: 13, color: GEEL }}>Afwezigheid kon niet worden geladen.</p>
          : !(afwezigQ.data ?? []).length ? <p style={{ padding: "12px 14px", fontSize: 13, color: "#9DB8D6" }}>{afwezigQ.isLoading ? "Laden…" : "Geen afwezigheid gepland"}</p>
          : afwezigQ.data!.map((a) => {
            const soort = AFWEZIG[a.type] ?? { label: "Afwezig", icon: CalendarOff };
            return <Rij key={a.id} icon={soort.icon} titel={soort.label} meta={periode(a.datum_van, a.datum_tot)}
              rechts={<Pil soort={a.status === "goedgekeurd" ? "goedgekeurd" : "niet_geboekt"}>{a.status === "goedgekeurd" ? "Goedgekeurd" : "Aangevraagd"}</Pil>} />;
          })}
      </div>

      <Groep kop="App">
        <Rij icon={ScanFace} titel="Inloggen met Face ID" onClick={() => openDeel("beveiliging")}
          meta={passkeyStatus !== "beschikbaar" ? (passkeyStatus === "laden" ? "Laden…" : "Nog niet beschikbaar") : passkeys === null ? "Laden…" : passkeys > 0 ? "Staat aan" : "Staat uit"}
          rechts={passkeyStatus === "beschikbaar" && passkeys === 0 ? <span style={{ fontSize: 13, fontWeight: 500, color: GROEN }}>Aanzetten</span> : undefined}
          chevron={!(passkeyStatus === "beschikbaar" && passkeys === 0)} />
        <Rij icon={KeyRound} titel="Wachtwoord wijzigen" onClick={() => setBlad({ soort: "wachtwoord" })} chevron />
        {canShowInstallPrompt() && <Rij icon={Smartphone} titel="Zet Urenboek op je beginscherm" onClick={triggerInstallPrompt} chevron />}
      </Groep>

      <button type="button" onClick={() => setBlad({ soort: "uitloggen" })} className="w-full flex items-center justify-center gap-2 mt-6" style={{ height: 52, borderRadius: 14, border: "1px solid #4A6F96", fontSize: 15, fontWeight: 500, color: "#FF9A9D" }}>
        <LogOut size={18} strokeWidth={2} aria-hidden />Uitloggen
      </button>
      <p className="text-center" style={{ fontSize: 13, color: "#9DB8D6", padding: "12px 0 8px" }}>Urenboek · TerreVolt</p>

      {blad?.soort === "gegeven" && (
        <GegevenSheet key={blad.nr} velden={blad.velden} stappen={blad.stappen} waarden={profiel} onOpslaan={bewaar} onClose={() => setBlad(null)} />
      )}
      {blad?.soort === "zzp" && (
        <ZzpSheet titel={zzpTitel} waarden={profiel} onOpslaan={async (patch) => (await bewaar(patch)).ok} onClose={() => setBlad(null)} />
      )}
      <BottomSheet open={blad?.soort === "vrijedagen"} onClose={() => setBlad(null)} className="monteur-dark" ariaLabel="Vaste vrije dagen" topRadius={24}>
        <div className="flex flex-col gap-3 pb-2">
          <h2 style={{ fontSize: 20, fontWeight: 500 }}>Vaste vrije dagen</h2>
          <p style={{ fontSize: 15, color: "#C9DDF2", lineHeight: 1.45 }}>Tik de dagen aan waarop je elke week vrij bent. Je planner ziet dit bij het inplannen.</p>
          <div className="grid grid-cols-7 gap-1.5">
            {DAG_VOLGORDE.map((dag) => {
              const aan = vrijeDagen.includes(dag);
              return <button key={dag} type="button" aria-pressed={aan} disabled={bezig} onClick={() => wisselVrijeDag(dag)}
                style={{ height: 52, borderRadius: 12, fontSize: 15, fontWeight: 500, background: aan ? "#18A84A" : "#1A4675", color: aan ? "#081C33" : "#C9DDF2", textAlign: "center" }}>{DAGEN_LABEL[dag]}</button>;
            })}
          </div>
          <button type="button" className="md-btn-primair w-full" onClick={() => setBlad(null)}>Klaar</button>
        </div>
      </BottomSheet>
      <BottomSheet open={blad?.soort === "wachtwoord"} onClose={() => setBlad(null)} className="monteur-dark" ariaLabel="Wachtwoord wijzigen" topRadius={24}>
        <div className="pb-2"><WachtwoordWijzigen onKlaar={() => setBlad(null)} /></div>
      </BottomSheet>
      <BottomSheet open={blad?.soort === "uitloggen"} onClose={() => setBlad(null)} className="monteur-dark" ariaLabel="Uitloggen" topRadius={24}>
        <div className="flex flex-col gap-3 pb-2">
          <h2 style={{ fontSize: 20, fontWeight: 500 }}>Weet je zeker dat je wilt uitloggen?</h2>
          <div className="flex gap-2">
            <button type="button" className="md-btn-sec flex-1" onClick={() => setBlad(null)}>Annuleren</button>
            <button type="button" className="flex-1" onClick={signOut} style={{ minHeight: 48, borderRadius: 14, background: "#E5484D", color: "#fff", fontSize: 15, fontWeight: 500, textAlign: "center" }}>Uitloggen</button>
          </div>
        </div>
      </BottomSheet>
    </MonteurShell>
  );
}
