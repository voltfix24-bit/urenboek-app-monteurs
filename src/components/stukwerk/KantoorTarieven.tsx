import { useState } from "react";
import { format, parseISO } from "date-fns";
import { nl } from "date-fns/locale";
import { toast } from "sonner";
import { useBestekTariefToevoegen, useBestekTarieven, useBestekcodes, type BestekTarief } from "@/hooks/useBestek";
import { useStukwerkMonteurs } from "@/hooks/useWeekproductie";
import { useProfile } from "@/hooks/useProfile";
import { vandaagNL } from "@/lib/datumNL";
import { euro, invoer, kaart, knop, meldFout } from "./KantoorBestek";

/** Het tarief dat op de datum geldt: de laatste ingangsdatum op of vóór die dag. Zonder rij is er geen tarief, nooit nul. */
export function tariefOp(tarieven: BestekTarief[], code: string, medewerkerId: string | null, datum: string): BestekTarief | null {
  return tarieven.filter((t) => t.code === code && t.medewerker_id === medewerkerId && t.geldig_vanaf <= datum).sort((a, b) => b.geldig_vanaf.localeCompare(a.geldig_vanaf))[0] ?? null;
}

/** Stukprijzen per bestekcode en ingangsdatum. Alleen managers; hier staat geen enkele prijs in de code. */
export function KantoorTarieven() {
  const codes = useBestekcodes();
  const tarieven = useBestekTarieven();
  const monteurs = useStukwerkMonteurs();
  const toevoegen = useBestekTariefToevoegen();
  const { profileId } = useProfile();
  const vandaag = vandaagNL();
  const [code, setCode] = useState("");
  const [voor, setVoor] = useState("");
  const [vanaf, setVanaf] = useState(vandaag);
  const [bedrag, setBedrag] = useState("");
  if (codes.isLoading || tarieven.isLoading || monteurs.isLoading) return <div style={{ ...kaart, minHeight: 160 }} aria-busy="true" />;
  if (codes.isError || tarieven.isError || monteurs.isError) return <div style={kaart} className="p-4 text-sm" role="alert">De tarieven konden niet worden geladen. <button type="button" className="underline ml-1" onClick={() => { codes.refetch(); tarieven.refetch(); monteurs.refetch(); }}>Opnieuw proberen</button></div>;
  const lijst = tarieven.data ?? [];
  const kolommen: { id: string | null; naam: string }[] = [{ id: null, naam: "Verkoop" }, ...(monteurs.data ?? []).map((m) => ({ id: m.id, naam: `Inkoop ${m.naam}` }))];
  const gekozen = (codes.data ?? []).find((c) => c.code === code);
  const getal = /^\d{1,7}([.,]\d{1,2})?$/.test(bedrag.trim()) ? Number(bedrag.trim().replace(",", ".")) : null;
  const ontbreekt = (codes.data ?? []).filter((c) => c.actief).reduce((s, c) => s + kolommen.filter((k) => !tariefOp(lijst, c.code, k.id, vandaag)).length, 0);

  return (
    <div className="space-y-4">
      <p className="text-sm" style={{ color: "var(--text-secondary)" }}>Een tarief geldt vanaf de ingangsdatum tot er een nieuwere regel is. Bij akkoord op een post wordt het tarief van de werkdatum vastgelegd; latere wijzigingen veranderen afgeronde posten niet. Deze prijslijst staat los van de R-codes en uurtarieven.</p>
      {ontbreekt > 0 && <p role="alert" className="text-sm rounded-xl px-4 py-3" style={{ background: "var(--warn-bg, #FBEFC9)", color: "var(--warn-text)" }}>Vandaag ontbreken {ontbreekt} tarieven. Een post zonder inkoop- of verkooptarief kan niet op akkoord; er wordt nooit met nul gerekend.</p>}
      <form style={kaart} className="p-4 flex items-end gap-2 flex-wrap" onSubmit={(e) => {
        e.preventDefault();
        if (!gekozen || !getal || !vanaf) return;
        toevoegen.mutate({ opdrachtgever_id: gekozen.opdrachtgever_id, medewerker_id: voor || null, code, geldig_vanaf: vanaf, tarief: getal, created_by: profileId } as never,
          { onSuccess: () => { setBedrag(""); toast.success("Tarief toegevoegd"); }, onError: meldFout });
      }}>
        <label className="text-xs flex flex-col gap-1 flex-1" style={{ color: "var(--text-muted)", minWidth: 240 }}>Bestekpost
          <select value={code} onChange={(e) => setCode(e.target.value)} style={{ ...invoer, width: "100%" }}><option value="">Kies een bestekpost</option>{(codes.data ?? []).map((c) => <option key={`${c.opdrachtgever_id}-${c.code}`} value={c.code}>{c.code} · {c.omschrijving}</option>)}</select></label>
        <label className="text-xs flex flex-col gap-1" style={{ color: "var(--text-muted)" }}>Soort
          <select value={voor} onChange={(e) => setVoor(e.target.value)} style={invoer}>{kolommen.map((k) => <option key={k.id ?? "verkoop"} value={k.id ?? ""}>{k.naam}</option>)}</select></label>
        <label className="text-xs flex flex-col gap-1" style={{ color: "var(--text-muted)" }}>Geldig vanaf
          <input type="date" value={vanaf} onChange={(e) => setVanaf(e.target.value)} style={invoer} /></label>
        <label className="text-xs flex flex-col gap-1" style={{ color: "var(--text-muted)" }}>Tarief per {gekozen?.eenheid ?? "eenheid"} (€)
          <input value={bedrag} onChange={(e) => setBedrag(e.target.value)} inputMode="decimal" style={{ ...invoer, width: 120 }} /></label>
        <button type="submit" style={{ ...knop, background: "var(--accent)", color: "#fff" }} disabled={!gekozen || !getal || !vanaf || toevoegen.isPending}>Tarief toevoegen</button>
      </form>
      <div style={kaart} className="overflow-x-auto">
        <table className="w-full text-sm" style={{ minWidth: 640, color: "var(--text-primary)" }}>
          <thead><tr style={{ color: "var(--text-muted)" }}><th scope="col" className="px-3 py-2 text-left font-medium">Bestekpost</th>{kolommen.map((k) => <th key={k.id ?? "v"} scope="col" className="px-3 py-2 text-right font-medium">{k.naam}</th>)}</tr></thead>
          <tbody>
            {(codes.data ?? []).map((c) => (
              <tr key={`${c.opdrachtgever_id}-${c.code}`} style={{ borderTop: "1px solid var(--planning-border-soft)" }}>
                <th scope="row" className="px-3 py-2 text-left font-normal"><span style={{ fontFamily: "DM Mono, monospace", marginRight: 8 }}>{c.code}</span>{c.omschrijving} <span style={{ color: "var(--text-muted)" }}>· per {c.eenheid}</span></th>
                {kolommen.map((k) => {
                  const nu = tariefOp(lijst, c.code, k.id, vandaag);
                  const later = lijst.filter((t) => t.code === c.code && t.medewerker_id === k.id && t.geldig_vanaf > vandaag).length;
                  return <td key={k.id ?? "v"} className="px-3 py-2 text-right" style={{ fontFamily: "DM Mono, monospace" }}>
                    {nu ? <>{euro(nu.tarief)}<span className="block text-xs" style={{ color: "var(--text-muted)" }}>vanaf {format(parseISO(nu.geldig_vanaf), "d MMM yyyy", { locale: nl })}{later ? ` · ${later} later` : ""}</span></> : <span style={{ color: "var(--warn-text)" }}>ontbreekt</span>}
                  </td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
