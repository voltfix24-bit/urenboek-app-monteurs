import { useRef, useState } from "react";
import { format, parseISO } from "date-fns";
import { nl } from "date-fns/locale";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { useStukwerkContractActies, useStukwerkContracten, type ContractStand } from "@/hooks/useBestek";
import { vandaagNL } from "@/lib/datumNL";
import { foutTekst } from "@/lib/foutmelding";

const kaart = { background: "var(--bg-surface)", border: "1px solid var(--planning-border-soft, #e5e7eb)", borderRadius: 16 } as const;
const knop = { minHeight: 40, padding: "0 14px", borderRadius: 10, fontSize: 14, fontWeight: 600 } as const;
const fout = (e: unknown) => toast.error(foutTekst(e, "Opslaan lukte niet. Probeer het opnieuw."));
const TYPES = ["application/pdf", "image/jpeg", "image/png"];

function Koppeling({ medewerkerId, stand }: { medewerkerId: string; stand: ContractStand }) {
  const a = useStukwerkContractActies(medewerkerId);
  const c = stand.contract;
  const heeftBestand = !!c?.bestand_pad;
  const [getekendOp, setGetekendOp] = useState(vandaagNL());
  const kies = useRef<HTMLInputElement>(null);
  const bezig = a.koppelen.isPending || a.verwijderen.isPending || a.prijzenTonen.isPending;
  const vinkId = `prijzen-${medewerkerId}-${stand.opdrachtgever_id}`;
  const upload = (bestand: File | undefined) => {
    if (kies.current) kies.current.value = "";
    if (!bestand) return;
    if (!TYPES.includes(bestand.type)) return void toast.error("Kies een pdf, jpg of png.");
    if (bestand.size > 10 * 1024 * 1024) return void toast.error("Het bestand is groter dan 10 MB.");
    a.koppelen.mutate({ opdrachtgeverId: stand.opdrachtgever_id, bestand, getekendOp }, { onSuccess: () => toast.success("Contract gekoppeld. Stukprijzen tonen staat uit."), onError: fout });
  };
  return (
    <div className="flex flex-col gap-3 p-4" style={{ borderTop: "1px solid var(--planning-border-soft, #e5e7eb)" }}>
      <p className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>Stukwerk {stand.opdrachtgever_naam}</p>
      {heeftBestand ? (
        <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
          Getekend contract gekoppeld: {c!.bestand_naam}{c!.getekend_op ? `, op papier getekend op ${format(parseISO(c!.getekend_op), "d MMMM yyyy", { locale: nl })}` : ""}.
        </p>
      ) : <p className="text-sm" style={{ color: "var(--text-secondary)" }}>Nog geen getekend contract gekoppeld. Upload een privékopie van het contract dat op kantoor op papier is getekend. Werkboek tekent niets digitaal.</p>}
      <div className="flex items-end gap-2 flex-wrap">
        <label className="text-xs flex flex-col gap-1" style={{ color: "var(--text-muted)" }}>Getekend op
          <input type="date" value={getekendOp} max={vandaagNL()} onChange={(e) => setGetekendOp(e.target.value)} style={{ minHeight: 40, padding: "0 10px", borderRadius: 10, border: "1px solid var(--planning-border-soft, #e5e7eb)", background: "var(--bg-surface)", color: "var(--text-primary)" }} /></label>
        <input ref={kies} type="file" accept=".pdf,image/jpeg,image/png" className="hidden" aria-hidden tabIndex={-1} onChange={(e) => upload(e.target.files?.[0])} />
        <button type="button" style={{ ...knop, background: heeftBestand ? "var(--bg-surface-2)" : "var(--accent)", color: heeftBestand ? "var(--text-primary)" : "#fff" }} disabled={bezig || !getekendOp} onClick={() => kies.current?.click()}>{a.koppelen.isPending ? "Bezig…" : heeftBestand ? "Contract vervangen" : "Getekend contract uploaden"}</button>
        {heeftBestand && <button type="button" style={{ ...knop, background: "var(--bg-surface-2)", color: "var(--text-primary)" }} onClick={() => a.openen(c!.bestand_pad!).catch(fout)}>Bekijken</button>}
        {heeftBestand && <button type="button" style={{ ...knop, background: "var(--bg-surface-2)", color: "var(--text-primary)" }} disabled={bezig} onClick={() => a.verwijderen.mutate({ opdrachtgeverId: stand.opdrachtgever_id }, { onSuccess: () => toast.success("Contract verwijderd. Stukprijzen tonen staat uit."), onError: fout })}>Verwijderen</button>}
      </div>
      <div className="flex items-start gap-3">
        <input id={vinkId} type="checkbox" checked={!!c?.prijzen_tonen} disabled={!heeftBestand || bezig} style={{ width: 22, height: 22, marginTop: 2 }}
          onChange={(e) => a.prijzenTonen.mutate({ opdrachtgeverId: stand.opdrachtgever_id, aan: e.target.checked }, { onSuccess: () => toast.success(e.target.checked ? "De monteur ziet nu zijn eigen stukprijzen" : "De monteur ziet geen prijzen meer"), onError: fout })} />
        <label htmlFor={vinkId} className="text-sm" style={{ color: heeftBestand ? "var(--text-primary)" : "var(--text-muted)" }}>
          <span className="font-semibold">Eigen stukprijzen tonen</span>
          <span className="block text-xs" style={{ color: "var(--text-muted)" }}>
            {heeftBestand ? "Staat dit aan, dan ziet de monteur zijn eigen inkoopprijs, verdiensten en vrijgegeven orders. Verkoopprijzen en marge ziet hij nooit. Bij vervangen of verwijderen van het contract gaat dit vinkje vanzelf uit." : "Kan pas aan nadat het getekende contract is geüpload. Tot die tijd ziet de monteur alleen aantallen."}
          </span>
        </label>
      </div>
    </div>
  );
}

/**
 * Op het account van een medewerker, alleen voor managers en alleen bij een actieve stukwerkinstelling:
 * de privékopie van het op papier getekende contract en het losse vinkje voor de eigen stukprijzen.
 */
export function StukwerkContractBlok({ medewerkerId }: { medewerkerId: string }) {
  const { isManager } = useAuth();
  const q = useStukwerkContracten(isManager ? medewerkerId : null);
  if (!isManager || q.isLoading) return null;
  if (q.isError) return <div style={kaart} className="p-4 text-sm" role="alert">De stukwerkinstelling kon niet worden geladen. <button type="button" className="underline ml-1" onClick={() => q.refetch()}>Opnieuw proberen</button></div>;
  if (!q.data?.length) return null;
  return (
    <section style={kaart} aria-label="Stukwerkcontract en stukprijzen">
      <div className="p-4">
        <h3 className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>Stukwerkcontract en stukprijzen</h3>
        <p className="text-xs" style={{ color: "var(--text-muted)" }}>Alleen zichtbaar voor managers. Het bestand staat in een afgeschermde map.</p>
      </div>
      {q.data.map((s) => <Koppeling key={s.opdrachtgever_id} medewerkerId={medewerkerId} stand={s} />)}
    </section>
  );
}
