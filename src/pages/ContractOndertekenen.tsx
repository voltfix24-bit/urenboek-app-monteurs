import { foutTekst } from "@/lib/foutmelding";
import { useState, useEffect, useRef, useCallback } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowRight, Check, CheckCircle2, ChevronLeft, PencilLine, Send, type LucideIcon } from "lucide-react";
import { MonteurKaal } from "@/components/monteur/MonteurShell";
import { FoutBlok, Invoer, Laden, Tekstvak, Veld } from "@/components/monteur/MonteurUI";
import { HandtekeningCanvas } from "@/components/HandtekeningCanvas";
import { ALLE_ARTIKELEN, vulArtikelen, OVERWEGINGEN } from "@/lib/contractTemplate";
import type { ContractData } from "@/types/app";
import { toast } from "sonner";

const CORRECTIE_OPTIES = [
  { key: "naam_handelsnaam", label: "Mijn naam / handelsnaam" },
  { key: "adres", label: "Mijn adres" },
  { key: "kvk_nummer", label: "KVK-nummer" },
  { key: "btw_nummer", label: "BTW-nummer" },
  { key: "uurtarief", label: "Uurtarief" },
  { key: "looptijd", label: "Ingangsdatum / einddatum" },
  { key: "anders", label: "Anders" },
] as const;

export default function ContractOndertekenen() {
  const { token } = useParams<{ token: string }>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [contractData, setContractData] = useState<ContractData | null>(null);
  const [berichten, setBerichten] = useState<any[]>([]);
  const [stap, setStap] = useState(1);
  const [scrollPercent, setScrollPercent] = useState(0);
  const [gelezen, setGelezen] = useState(false);
  const [naam, setNaam] = useState("");
  const [handtekening, setHandtekening] = useState<string | null>(null);
  const [akkoord, setAkkoord] = useState(false);
  const [saving, setSaving] = useState(false);
  const [klaar, setKlaar] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Account creation state
  const [kandidaatEmail, setKandidaatEmail] = useState("");
  const [kandidaatId, setKandidaatId] = useState("");
  const [wachtwoord, setWachtwoord] = useState("");
  const [wachtwoord2, setWachtwoord2] = useState("");
  const [registreren, setRegistreren] = useState(false);
  const [accountAangemaakt, setAccountAangemaakt] = useState(false);

  // Correctie state
  const [showCorrectie, setShowCorrectie] = useState(false);
  const [correctieItems, setCorrectieItems] = useState<string[]>([]);
  const [correctieToelichting, setCorrectieToelichting] = useState("");
  const [correctieVerstuurd, setCorrectieVerstuurd] = useState(false);
  const [correctieSaving, setCorrectieSaving] = useState(false);

  useEffect(() => {
    async function load() {
      if (!token) { setError("Geen token"); setLoading(false); return; }

      // Use edge function to lookup contract (bypasses RLS for unauthenticated users)
      const lookupUrl = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/contract-lookup`;
      let res: Response;
      try {
        res = await fetch(lookupUrl, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "apikey": import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
          },
          body: JSON.stringify({ token }),
        });
      } catch {
        setError("Het contract kon niet worden geladen. Controleer je internetverbinding en probeer het opnieuw.");
        setLoading(false);
        return;
      }

      const data = await res.json();

      if (!res.ok) {
        if (data.error === "expired") {
          setError("Deze link is verlopen");
        } else if (data.error === "not_found") {
          // Check sessionStorage for recently signed contract
          const storedContractId = sessionStorage.getItem(`contract_signed_${token}`);
          if (storedContractId) {
            // Try loading signed contract data from sessionStorage
            const storedData = sessionStorage.getItem(`contract_data_${token}`);
            if (storedData) {
              try {
                const parsed = JSON.parse(storedData);
                setContractData(parsed.contract_data as ContractData);
                setAccountAangemaakt(parsed.has_account || false);
                if (!parsed.has_account && parsed.kandidaat_email) {
                  setKandidaatEmail(parsed.kandidaat_email);
                  setKandidaatId(parsed.kandidaat_id || "");
                }
                setKlaar(true);
                setLoading(false);
                return;
              } catch { /* fall through */ }
            }
          }
          setError("Deze link is verlopen of ongeldig. Vraag TerreVolt om een nieuwe link.");
        } else {
          setError(data.error || "Het contract kon niet worden geopend. Probeer het later opnieuw of vraag TerreVolt om een nieuwe link.");
        }
        setLoading(false);
        return;
      }

      // Handle signed contracts
      if (data.status === "signed") {
        if (data.has_account) {
          setAccountAangemaakt(true);
        } else if (data.kandidaat_email) {
          setKandidaatEmail(data.kandidaat_email);
          setKandidaatId(data.kandidaat_id || "");
        }
        setKlaar(true);
        setContractData(data.contract_data as ContractData);
        setLoading(false);
        return;
      }

      // Pending contract
      if (data.status === "pending") {
        if (data.berichten?.length > 0) {
          setBerichten(data.berichten);
        }
        // Check if correctie was requested
        const lastBericht = data.berichten?.[data.berichten.length - 1];
        if (lastBericht?.bericht_type === "correctie" && lastBericht?.richting === "ot_naar_og") {
          setCorrectieVerstuurd(true);
        }
        setContractData(data.contract_data as ContractData);
        setNaam(data.contract_data?.ot_naam || "");
        setLoading(false);
      }
    }
    load();
  }, [token]);

  const handleScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const pct = Math.round((el.scrollTop / (el.scrollHeight - el.clientHeight)) * 100);
    setScrollPercent(Math.min(pct, 100));
  }, []);

  async function verstuurCorrectie() {
    if (correctieItems.length === 0) { toast.error("Kies eerst wat er niet klopt."); return; }
    setCorrectieSaving(true);

    try {
      const url = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/contract-correctie`;
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "apikey": import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY },
        body: JSON.stringify({ token, wat_klopt_niet: correctieItems, toelichting: correctieToelichting.trim() }),
      });

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || "De correctie is niet verstuurd. Probeer het opnieuw.");
      }

      setCorrectieVerstuurd(true);
      setShowCorrectie(false);
    } catch (err: any) {
      toast.error(foutTekst(err, "Dit lukte niet. Controleer je verbinding en probeer het opnieuw."));
    }
    setCorrectieSaving(false);
  }

  function toggleCorrectieItem(key: string) {
    setCorrectieItems(prev => prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]);
  }

  async function ondertekenen() {
    if (!naam.trim() || !handtekening || !akkoord) return;
    setSaving(true);

    try {
      const url = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/contract-ondertekenen`;
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "apikey": import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY },
        body: JSON.stringify({ token, naam: naam.trim(), handtekening }),
      });

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || "Het ondertekenen is niet gelukt. Probeer het opnieuw.");
      }

      const result = await res.json();
      if (result.email) setKandidaatEmail(result.email);
      if (result.kandidaat_id) setKandidaatId(result.kandidaat_id);
      // Store contract reference for page reload detection
      if (result.contract_id) {
        sessionStorage.setItem(`contract_signed_${token}`, result.contract_id);
        sessionStorage.setItem(`contract_data_${token}`, JSON.stringify({
          contract_data: contractData,
          has_account: false,
          kandidaat_email: result.email || "",
          kandidaat_id: result.kandidaat_id || "",
        }));
      }
      setKlaar(true);
    } catch (err: any) {
      toast.error(foutTekst(err, "Dit lukte niet. Controleer je verbinding en probeer het opnieuw."));
    }
    setSaving(false);
  }

  async function maakAccountAan() {
    if (!wachtwoord || wachtwoord.length < 6) { toast.error("Kies een wachtwoord van minimaal 6 tekens."); return; }
    if (wachtwoord !== wachtwoord2) { toast.error("De twee wachtwoorden zijn niet gelijk."); return; }

    setRegistreren(true);
    try {
      const url = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/contract-register`;
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "apikey": import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY },
        body: JSON.stringify({ email: kandidaatEmail, password: wachtwoord, kandidaat_id: kandidaatId }),
      });

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || "Het account is niet aangemaakt. Probeer het opnieuw.");
      }

      setAccountAangemaakt(true);
    } catch (err: any) {
      toast.error(foutTekst(err, "Dit lukte niet. Controleer je verbinding en probeer het opnieuw."));
    }
    setRegistreren(false);
  }

  const kop = { fontSize: 20, fontWeight: 500 } as const;
  const uitleg = { fontSize: 15, color: "#C9DDF2", lineHeight: 1.5 } as const;

  if (loading) return <MonteurKaal midden><Laden label="Contract laden" /></MonteurKaal>;
  if (error) return (
    <MonteurKaal midden>
      <div className="flex flex-col gap-3">
        <FoutBlok tekst={<><span className="block" style={{ fontWeight: 500 }}>Deze link werkt niet</span><span style={{ color: "#C9DDF2" }}>{error}</span></>} />
        <Contact />
      </div>
    </MonteurKaal>
  );

  if (klaar && accountAangemaakt) return (
    <MonteurKaal midden>
      <div className="flex flex-col gap-4">
        <Klaar titel="Account aangemaakt" tekst="Je kunt nu inloggen in TerreVolt Werkboek met je e-mailadres en wachtwoord." />
        <Link to="/login" className="md-btn-primair w-full">Inloggen <ArrowRight size={20} strokeWidth={2} aria-hidden /></Link>
        <Contact />
      </div>
    </MonteurKaal>
  );

  if (klaar) {
    const kanAanmaken = !!wachtwoord && wachtwoord.length >= 6 && wachtwoord === wachtwoord2;
    return (
      <MonteurKaal>
        <div className="flex flex-col gap-5 pt-4">
          <Klaar titel="Je hebt ondertekend" tekst="TerreVolt B.V. moet nog ondertekenen. Daarna staat het definitieve contract in je profiel." />
          {kandidaatEmail && kandidaatId && (
            <form className="md-groep p-4 flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); if (kanAanmaken) maakAccountAan(); }}>
              <div>
                <h2 style={kop}>Maak je account aan</h2>
                <p style={{ ...uitleg, marginTop: 4 }}>Kies een wachtwoord voor TerreVolt Werkboek. Daarin bekijk je je planning en vul je per klus je uren of aantallen in.</p>
              </div>
              <Veld id="co-email" label="E-mailadres"><Invoer id="co-email" type="email" autoComplete="username" value={kandidaatEmail} readOnly disabled /></Veld>
              <Veld id="co-ww" label="Kies een wachtwoord" hint="Minimaal 6 tekens"><Invoer id="co-ww" type="password" autoComplete="new-password" value={wachtwoord} onChange={(e) => setWachtwoord(e.target.value)} /></Veld>
              <Veld id="co-ww2" label="Herhaal wachtwoord"><Invoer id="co-ww2" type="password" autoComplete="new-password" value={wachtwoord2} onChange={(e) => setWachtwoord2(e.target.value)} /></Veld>
              <button type="submit" disabled={registreren || !kanAanmaken} className="md-btn-primair w-full">{registreren ? "Bezig…" : "Account aanmaken"}</button>
            </form>
          )}
          <Contact />
        </div>
      </MonteurKaal>
    );
  }

  // Correctie verstuurd confirmation screen
  if (correctieVerstuurd && !showCorrectie) return (
    <MonteurKaal midden>
      <div className="flex flex-col gap-4">
        <Klaar icon={Send} titel="Correctie verstuurd" tekst="Je bericht is naar TerreVolt gestuurd. Is het contract aangepast, dan krijg je een nieuwe link." />
        <Contact />
      </div>
    </MonteurKaal>
  );

  if (!contractData) return null;
  const kanTekenen = !!naam.trim() && !!handtekening && akkoord;
  const stapNaam = ["Gegevens", "Lezen", "Ondertekenen"][stap - 1];

  return (
    <MonteurKaal>
      <div className="flex flex-col gap-5 pt-2">
        <div className="flex flex-col gap-2">
          <p className="md-num" style={{ fontSize: 13, color: "#C9DDF2" }}>Stap {stap} van 3 · {stapNaam}</p>
          <div role="progressbar" aria-label="Voortgang ondertekenen" aria-valuemin={0} aria-valuemax={3} aria-valuenow={stap} className="flex gap-1.5">
            {[1, 2, 3].map((n) => <span key={n} className="flex-1" style={{ height: 6, borderRadius: 9999, background: stap >= n ? "#18A84A" : "#1A4675" }} />)}
          </div>
        </div>

        {stap === 1 && !showCorrectie && (
          <div className="flex flex-col gap-4">
            <h1 style={kop}>Controleer je gegevens</h1>
            <dl className="md-groep">
              <Field label="Naam" value={contractData.ot_naam} />
              <Field label="Handelsnaam" value={contractData.ot_handelsnaam} />
              <Field label="Adres" value={`${contractData.ot_adres}, ${contractData.ot_postcode} ${contractData.ot_stad}`} />
              <Field label="KVK" value={contractData.ot_kvk} />
              {contractData.ot_btw && <Field label="BTW" value={contractData.ot_btw} />}
              <Field label="Uurtarief" value={`€${contractData.uurtarief.toFixed(2)}/uur excl. btw`} />
              <Field label="Looptijd" value={`${contractData.startdatum} – ${contractData.einddatum}`} />
            </dl>
            <button type="button" onClick={() => setStap(2)} className="md-btn-primair w-full">Alles klopt, doorgaan <ArrowRight size={20} strokeWidth={2} aria-hidden /></button>
            <button type="button" onClick={() => setShowCorrectie(true)} className="md-btn-sec w-full"><PencilLine size={18} strokeWidth={2} aria-hidden /> Klopt er iets niet? Geef het door</button>
          </div>
        )}

        {stap === 1 && showCorrectie && (
          <div className="flex flex-col gap-4">
            <div>
              <h1 style={kop}>Wat klopt er niet?</h1>
              <p style={{ ...uitleg, marginTop: 4 }}>Kies wat er aangepast moet worden. Na de aanpassing krijg je van TerreVolt een nieuwe link.</p>
            </div>
            <div role="group" aria-label="Wat klopt er niet?" className="md-groep">
              {CORRECTIE_OPTIES.map((opt) => {
                const aan = correctieItems.includes(opt.key);
                return (
                  <button key={opt.key} type="button" role="checkbox" aria-checked={aan} className="md-rij" onClick={() => toggleCorrectieItem(opt.key)}>
                    <span aria-hidden className="inline-flex items-center justify-center shrink-0" style={{ width: 24, height: 24, borderRadius: 7, border: aan ? "none" : "2px solid #7FA0C6", background: aan ? "#18A84A" : "transparent" }}>
                      {aan && <Check size={16} strokeWidth={3} color="#081C33" />}
                    </span>
                    <span className="flex-1" style={{ fontSize: 15, fontWeight: 500 }}>{opt.label}</span>
                  </button>
                );
              })}
            </div>
            <Veld id="co-toelichting" label="Toelichting: wat moet het zijn?" hint={<span className="md-num">{correctieToelichting.length}/2000</span>}>
              <Tekstvak id="co-toelichting" value={correctieToelichting} onChange={(e) => setCorrectieToelichting(e.target.value)} placeholder="Bijvoorbeeld: mijn adres is Kerkstraat 12, 1234 AB Amsterdam" maxLength={2000} />
            </Veld>
            <button type="button" onClick={verstuurCorrectie} disabled={correctieSaving || correctieItems.length === 0} className="md-btn-primair w-full">{correctieSaving ? "Bezig…" : "Correctie versturen"}</button>
            <button type="button" onClick={() => { setShowCorrectie(false); setCorrectieItems([]); setCorrectieToelichting(""); }} className="md-btn-sec w-full"><ChevronLeft size={18} strokeWidth={2} aria-hidden /> Toch akkoord, ga terug</button>
          </div>
        )}

        {stap === 2 && (
          <div className="flex flex-col gap-4">
            <h1 style={kop}>Lees het contract</h1>
            <div className="flex items-center gap-2">
              <div role="progressbar" aria-label="Gelezen" aria-valuemin={0} aria-valuemax={100} aria-valuenow={scrollPercent} className="flex-1" style={{ height: 6, borderRadius: 9999, background: "#1A4675" }}>
                <div style={{ height: "100%", width: `${scrollPercent}%`, borderRadius: 9999, background: "#18A84A", transition: "width .15s" }} />
              </div>
              <span className="md-num" style={{ fontSize: 13, color: "#C9DDF2" }}>{scrollPercent}%</span>
            </div>
            <div ref={scrollRef} onScroll={handleScroll} tabIndex={0} role="document" aria-label="Contracttekst" className="md-groep p-4 flex flex-col gap-4 overflow-y-auto"
              style={{ maxHeight: 420, fontSize: 14, lineHeight: 1.55, color: "#C9DDF2" }}>
              <h2 style={{ fontSize: 15, fontWeight: 500, color: "#fff" }}>OVERWEGINGEN</h2>
              <p className="whitespace-pre-line">{OVERWEGINGEN}</p>
              {vulArtikelen(contractData).map((a, i) => {
                const lines = a.trim().split("\n");
                return (
                  <div key={i}>
                    <h3 style={{ fontSize: 14, fontWeight: 500, color: "#fff" }}>{lines[0]}</h3>
                    <p className="whitespace-pre-line mt-1">{lines.slice(1).join("\n").trim()}</p>
                  </div>
                );
              })}
            </div>
            <label className="md-groep flex items-center gap-3 p-4" style={{ minHeight: 56, cursor: scrollPercent >= 95 ? "pointer" : "default" }}>
              <input type="checkbox" checked={gelezen} disabled={scrollPercent < 95} onChange={(e) => setGelezen(e.target.checked)} style={{ width: 22, height: 22, accentColor: "#18A84A", flexShrink: 0 }} />
              <span style={{ fontSize: 15, lineHeight: 1.4 }}>Ik heb het contract volledig gelezen en begrepen{scrollPercent < 95 && <span className="block" style={{ fontSize: 13, color: "#C9DDF2" }}>Scroll eerst door het hele contract.</span>}</span>
            </label>
            <div className="flex gap-2">
              <button type="button" onClick={() => setStap(1)} className="md-btn-sec flex-1"><ChevronLeft size={18} strokeWidth={2} aria-hidden /> Vorige</button>
              <button type="button" onClick={() => setStap(3)} disabled={!gelezen} className="md-btn-primair flex-1" style={{ minHeight: 48 }}>Ondertekenen</button>
            </div>
          </div>
        )}

        {stap === 3 && (
          <div className="flex flex-col gap-4">
            <h1 style={kop}>Ondertekening</h1>
            <p className="md-groep p-4" style={uitleg}>Door te ondertekenen ga je akkoord met de overeenkomst van opdracht met TerreVolt BV.</p>
            <Veld id="co-naam" label="Volledige naam" hint="Zoals vermeld in het contract">
              <Invoer id="co-naam" autoComplete="name" value={naam} onChange={(e) => setNaam(e.target.value)} placeholder="Typ je volledige naam" />
            </Veld>
            <div className="flex flex-col gap-1.5">
              <span style={{ fontSize: 13, color: "#C9DDF2" }}>Handtekening</span>
              <HandtekeningCanvas hoogte={150} onSave={setHandtekening} />
              {handtekening && <p className="inline-flex items-center gap-1.5" style={{ fontSize: 13, color: "#7BD99A" }}><Check size={14} strokeWidth={2} aria-hidden />Handtekening wordt gebruikt</p>}
            </div>
            <label className="md-groep flex items-start gap-3 p-4" style={{ cursor: "pointer" }}>
              <input type="checkbox" checked={akkoord} onChange={(e) => setAkkoord(e.target.checked)} style={{ width: 22, height: 22, accentColor: "#18A84A", flexShrink: 0, marginTop: 2 }} />
              <span style={{ fontSize: 15, lineHeight: 1.45 }}>Ik bevestig dat ik dit contract heb gelezen en begrepen en ga akkoord met alle voorwaarden, inclusief het relatiebeding, geheimhoudingsbeding en boetebeding.</span>
            </label>
            <p className="md-num" style={{ fontSize: 13, color: "#C9DDF2" }}>{contractData.onderteken_plaats}, {new Date().toLocaleDateString("nl-NL", { day: "numeric", month: "long", year: "numeric" })}</p>
            <div className="flex gap-2">
              <button type="button" onClick={() => setStap(2)} className="md-btn-sec flex-1"><ChevronLeft size={18} strokeWidth={2} aria-hidden /> Vorige</button>
              <button type="button" onClick={ondertekenen} disabled={saving || !kanTekenen} className="md-btn-primair flex-1" style={{ minHeight: 48 }}>{saving ? "Bezig…" : "Ondertekenen"}</button>
            </div>
          </div>
        )}
      </div>
    </MonteurKaal>
  );
}

function Klaar({ titel, tekst, icon: Icon = CheckCircle2 }: { titel: string; tekst: string; icon?: LucideIcon }) {
  return (
    <div role="status" className="flex flex-col gap-2">
      <span className="md-tegel" style={{ width: 56, height: 56, borderRadius: 18, background: "rgba(24,168,74,0.18)" }}><Icon size={28} strokeWidth={2} color="#7BD99A" aria-hidden /></span>
      <h1 style={{ fontSize: 28, fontWeight: 500, lineHeight: 1.2 }}>{titel}</h1>
      <p style={{ fontSize: 15, color: "#C9DDF2", lineHeight: 1.5 }}>{tekst}</p>
    </div>
  );
}

function Contact() {
  return (
    <div className="md-groep p-4">
      <p style={{ fontSize: 15, fontWeight: 500 }}>TerreVolt B.V.</p>
      <a href="mailto:info@terrevolt.nl" className="md-link" style={{ minHeight: 32 }}>info@terrevolt.nl</a>
    </div>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="md-rij" style={{ minHeight: 52, flexDirection: "column", alignItems: "stretch", gap: 0, justifyContent: "center" }}>
      <dt style={{ fontSize: 13, color: "#9DB8D6" }}>{label}</dt>
      <dd style={{ fontSize: 15, wordBreak: "break-word" }}>{value || "—"}</dd>
    </div>
  );
}
