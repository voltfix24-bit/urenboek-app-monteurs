import { useState } from "react";
import { toast } from "sonner";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { NumericInput } from "@/components/ui/NumericInput";
import { valideer, zzpSchema } from "@/lib/validatie";

export interface ZzpWaarden {
  bedrijfsnaam?: string | null; contactpersoon?: string | null; kvk_nummer?: string | null; btw_nummer?: string | null;
  iban?: string | null; factuuradres?: string | null; betalingstermijn?: number | null;
}

const VELDEN = [
  { key: "bedrijfsnaam", label: "Bedrijfsnaam" },
  { key: "contactpersoon", label: "Contactpersoon" },
  { key: "kvk_nummer", label: "KvK-nummer" },
  { key: "btw_nummer", label: "BTW-nummer" },
  { key: "iban", label: "IBAN" },
  { key: "factuuradres", label: "Factuuradres" },
] as const;

/** Bedrijfs- of ZZP-gegevens bewerken met de bestaande controle op KvK, BTW en IBAN. */
export function ZzpSheet({ titel, waarden, onOpslaan, onClose }: {
  titel: string; waarden: ZzpWaarden; onOpslaan: (patch: Record<string, string | number | null>) => Promise<boolean>; onClose: () => void;
}) {
  const [form, setForm] = useState({
    bedrijfsnaam: waarden.bedrijfsnaam || "", contactpersoon: waarden.contactpersoon || "", kvk_nummer: waarden.kvk_nummer || "",
    btw_nummer: waarden.btw_nummer || "", iban: waarden.iban || "", factuuradres: waarden.factuuradres || "", betalingstermijn: waarden.betalingstermijn || 30,
  });
  const [fouten, setFouten] = useState<Record<string, string>>({});
  const [bezig, setBezig] = useState(false);

  const opslaan = async () => {
    if (bezig) return;
    const iban = form.iban.replace(/\s/g, "");
    const r = valideer(zzpSchema, { bedrijfsnaam: form.bedrijfsnaam, kvk_nummer: form.kvk_nummer, btw_nummer: form.btw_nummer, iban, factuuradres: form.factuuradres });
    if (!r.success) { setFouten(r.errors); toast.error("Controleer je KvK-nummer, btw-nummer en IBAN."); return; }
    setFouten({});
    setBezig(true);
    const ok = await onOpslaan({
      bedrijfsnaam: form.bedrijfsnaam || null, contactpersoon: form.contactpersoon || null, kvk_nummer: form.kvk_nummer || null,
      btw_nummer: form.btw_nummer || null, iban: iban || null, factuuradres: form.factuuradres || null, betalingstermijn: form.betalingstermijn,
    });
    setBezig(false);
    if (ok) { toast.success("Bedrijfsgegevens opgeslagen"); onClose(); }
  };

  return (
    <BottomSheet open onClose={onClose} className="monteur-dark" ariaLabel={titel} topRadius={24}>
      <form className="flex flex-col gap-3 pb-2" onSubmit={(e) => { e.preventDefault(); opslaan(); }} noValidate>
        <h2 style={{ fontSize: 20, fontWeight: 500 }}>{titel}</h2>
        {VELDEN.map((f) => (
          <div key={f.key} className="flex flex-col gap-1.5">
            <label htmlFor={`zzp-${f.key}`} style={{ fontSize: 13, color: "#9DB8D6" }}>{f.label}</label>
            <input id={`zzp-${f.key}`} className="md-invoer" value={form[f.key]} aria-invalid={!!fouten[f.key]}
              onChange={(e) => { setForm({ ...form, [f.key]: e.target.value }); if (fouten[f.key]) setFouten(({ [f.key]: _weg, ...rest }) => rest); }} />
            {fouten[f.key] && <p role="alert" style={{ fontSize: 13, color: "#F5C84C" }}>{fouten[f.key]}</p>}
          </div>
        ))}
        <div className="flex flex-col gap-1.5">
          <label htmlFor="zzp-termijn" style={{ fontSize: 13, color: "#9DB8D6" }}>Betalingstermijn (dagen)</label>
          <NumericInput id="zzp-termijn" integer min={0} max={365} value={form.betalingstermijn} emptyAs={30} selectOnFocus
            onChange={(v) => setForm({ ...form, betalingstermijn: v ?? 30 })} className="md-invoer" />
        </div>
        <button type="submit" className="md-btn-primair w-full" disabled={bezig}>{bezig ? "Bezig…" : "Opslaan"}</button>
        <button type="button" onClick={onClose} className="w-full" style={{ height: 48, fontSize: 15, fontWeight: 500, color: "#C9DDF2", textAlign: "center" }}>Annuleren</button>
      </form>
    </BottomSheet>
  );
}
