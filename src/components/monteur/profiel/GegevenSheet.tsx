import { useState } from "react";
import { format } from "date-fns";
import { Check } from "lucide-react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { GEGEVEN_VELDEN, valideerGegeven, type GegevenVeld, type ProfielWaarden } from "@/lib/profielGegevens";

interface Props {
  /** De velden die achter elkaar langskomen; één veld = alleen dat veld wijzigen. */
  velden: GegevenVeld[];
  /** True bij "Nu invullen": toont "Stap 1 van N" en "Later". */
  stappen: boolean;
  waarden: ProfielWaarden;
  onOpslaan: (patch: Record<string, string>) => Promise<{ ok: boolean; compleet: boolean }>;
  onClose: () => void;
}

const begin = (veld: GegevenVeld, w: ProfielWaarden) =>
  veld === "noodcontact" ? { a: w.noodcontact_naam ?? "", b: w.noodcontact_tel ?? "" } : { a: (w[veld] as string | null) ?? "", b: "" };

/** Onderblad om één gegeven in te vullen, of de ontbrekende gegevens stap voor stap. Monteer opnieuw (key) per keer openen. */
export function GegevenSheet({ velden, stappen, waarden, onOpslaan, onClose }: Props) {
  const [index, setIndex] = useState(0);
  const veld = velden[index];
  const [invoer, setInvoer] = useState(() => begin(velden[0], waarden));
  const [fout, setFout] = useState<string | null>(null);
  const [bezig, setBezig] = useState(false);
  const [klaar, setKlaar] = useState(false);
  const info = GEGEVEN_VELDEN[veld];
  const laatste = index >= velden.length - 1;
  const leeg = !invoer.a.trim() || (veld === "noodcontact" && !invoer.b.trim());

  const verder = (compleet: boolean) => {
    if (laatste) { if (stappen && compleet) setKlaar(true); else onClose(); return; }
    const volgende = velden[index + 1];
    setIndex(index + 1); setInvoer(begin(volgende, waarden)); setFout(null);
  };

  const opslaan = async () => {
    if (bezig) return;
    const r = valideerGegeven(veld, invoer.a, invoer.b, format(new Date(), "yyyy-MM-dd"));
    if ("fout" in r) { setFout(r.fout); return; }
    setBezig(true);
    const res = await onOpslaan(r.patch);
    setBezig(false);
    if (res.ok) verder(res.compleet);
  };

  const wijzig = (deel: "a" | "b", v: string) => { setInvoer((i) => ({ ...i, [deel]: v })); setFout(null); };

  return (
    <BottomSheet open onClose={onClose} className="monteur-dark" ariaLabel={klaar ? "Je gegevens zijn compleet" : info.label} topRadius={24}>
      {klaar ? (
        <div className="flex flex-col gap-3 pb-2">
          <p className="flex items-center gap-2.5" style={{ fontSize: 20, fontWeight: 500, color: "#7BD99A" }}><Check size={22} strokeWidth={2.5} aria-hidden />Je gegevens zijn compleet</p>
          <p style={{ fontSize: 15, color: "#C9DDF2", lineHeight: 1.45 }}>Kantoor ziet je nieuwe gegevens direct. Je kunt ze altijd wijzigen in je profiel.</p>
          <button type="button" className="md-btn-primair w-full" onClick={onClose}>Klaar</button>
        </div>
      ) : (
        <form className="flex flex-col gap-3 pb-2" onSubmit={(e) => { e.preventDefault(); opslaan(); }} noValidate>
          <p style={{ fontSize: 13, color: "#9DB8D6" }}>{stappen ? `Stap ${index + 1} van ${velden.length}` : "Wijzigen"}</p>
          <label htmlFor="gegeven-a" style={{ fontSize: 22, fontWeight: 500 }}>{info.label}</label>
          <p style={{ fontSize: 15, color: "#C9DDF2", lineHeight: 1.45 }}>{info.uitleg}</p>
          <input
            id="gegeven-a" className="md-invoer" value={invoer.a} onChange={(e) => wijzig("a", e.target.value)} placeholder={info.placeholder}
            type={veld === "telefoon" ? "tel" : veld === "geboortedatum" ? "date" : "text"}
            inputMode={veld === "telefoon" ? "tel" : undefined}
            autoComplete={veld === "telefoon" ? "tel" : veld === "adres" ? "street-address" : veld === "geboortedatum" ? "bday" : "off"}
            max={veld === "geboortedatum" ? format(new Date(), "yyyy-MM-dd") : undefined}
            aria-invalid={!!fout} aria-describedby={fout ? "gegeven-fout" : undefined}
          />
          {veld === "noodcontact" && (
            <input className="md-invoer" value={invoer.b} onChange={(e) => wijzig("b", e.target.value)} placeholder="Telefoonnummer, 06 12345678"
              type="tel" inputMode="tel" autoComplete="off" aria-label="Telefoonnummer noodcontact" aria-invalid={!!fout} />
          )}
          {fout && <p id="gegeven-fout" role="alert" style={{ fontSize: 13, color: "#F5C84C" }}>{fout}</p>}
          <button type="submit" className="md-btn-primair w-full" disabled={leeg || bezig}>
            {bezig ? "Bezig…" : stappen && !laatste ? "Opslaan en verder" : "Opslaan"}
          </button>
          <button type="button" onClick={() => (stappen ? verder(false) : onClose())} className="w-full" style={{ height: 48, fontSize: 15, fontWeight: 500, color: "#C9DDF2", textAlign: "center" }}>
            {stappen ? "Later" : "Annuleren"}
          </button>
        </form>
      )}
    </BottomSheet>
  );
}
