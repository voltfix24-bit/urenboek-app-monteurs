import { format, parseISO } from "date-fns";
import { nl } from "date-fns/locale";
import { Download, Receipt } from "lucide-react";
import { MonteurShell } from "@/components/monteur/MonteurShell";
import { Laden, LegeToestand } from "@/components/monteur/MonteurUI";
import { useActiveMedewerker } from "@/hooks/useActiveMedewerker";
import { useMijnOrders, useWeekDownloads } from "@/hooks/useMijnOrders";
import { euroDecimals as euro } from "@/lib/formatting";

/* eslint-disable @typescript-eslint/no-explicit-any */

function Weken({ orders }: { orders: any[] }) {
  const { groepen, loading, busyKey, handleDownload } = useWeekDownloads(orders);
  if (loading) return <Laden label="Weken laden..." />;
  if (groepen.length === 0) return null;
  return (
    <section>
      <h2 className="md-kop">Per week downloaden</h2>
      <div className="md-groep">
        {groepen.map((g) => (
          <div key={g.key} className="md-rij">
            <span className="md-tegel"><Receipt size={18} strokeWidth={2} color="#C9DDF2" aria-hidden /></span>
            <span className="flex-1 min-w-0">
              <span className="block md-num" style={{ fontSize: 15, fontWeight: 500 }}>Week {g.week} · {g.jaar}</span>
              <span className="block md-num" style={{ fontSize: 13, color: "#9DB8D6" }}>
                {format(parseISO(g.van), "d MMM", { locale: nl })} – {format(parseISO(g.tot), "d MMM", { locale: nl })} · {g.totaalUren.toFixed(1).replace(".", ",")} uur · <span style={{ color: "#C9DDF2" }}>{euro(g.totaalBedrag)}</span>
              </span>
            </span>
            <button type="button" onClick={() => handleDownload(g.key, g.orderRegels)} disabled={busyKey === g.key}
              aria-label={`Download PDF van week ${g.week}`} className="md-btn-sec shrink-0" style={{ minHeight: 44, padding: "0 12px", fontSize: 14 }}>
              {busyKey === g.key ? <span className="md-draaier" style={{ width: 16, height: 16, borderWidth: 2 }} aria-hidden /> : <Download size={16} strokeWidth={2} aria-hidden />}
              PDF{g.orderRegels.length > 1 ? "'s" : ""}
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}

/** Eigen inkooporders in de monteursstijl (zzp en onderaannemers), met PDF per week. */
export default function MonteurOrders() {
  const { orders, loading, totaalBedrag } = useMijnOrders();
  const { isOnderaannemer } = useActiveMedewerker();
  const aantal = (statussen: string[]) => orders.filter((o) => statussen.includes(o.status)).length;
  // Onderaannemers hebben Orders in hun menubalk; anderen komen hier vanuit hun profiel.
  const terug = isOnderaannemer ? undefined : "/profiel";

  return (
    <MonteurShell titel={isOnderaannemer ? "Orders" : "Mijn orders"} terug={terug} terugLabel="Terug naar profiel">
      {loading ? <Laden hoog /> : (
        <div className="pt-3 flex flex-col gap-1">
          <div className="md-groep p-4">
            <p style={{ fontSize: 13, color: "#9DB8D6" }}>Totaal van al je orders, excl. btw</p>
            <p className="md-num" style={{ fontSize: 28, fontWeight: 500, margin: "2px 0 10px" }}>{euro(totaalBedrag)}</p>
            <div className="flex flex-wrap gap-x-4 gap-y-1 md-num" style={{ fontSize: 13, color: "#C9DDF2" }}>
              <span className="inline-flex items-center gap-1.5"><span aria-hidden style={{ width: 8, height: 8, borderRadius: 9999, background: "#7BD99A" }} />{aantal(["betaald"])} betaald</span>
              <span className="inline-flex items-center gap-1.5"><span aria-hidden style={{ width: 8, height: 8, borderRadius: 9999, background: "#F5B400" }} />{aantal(["verzonden"])} in behandeling</span>
              <span className="inline-flex items-center gap-1.5"><span aria-hidden style={{ width: 8, height: 8, borderRadius: 9999, background: "#9DB8D6" }} />{aantal(["nieuw", "concept"])} nieuw</span>
            </div>
          </div>
          {orders.length > 0 && <Weken orders={orders} />}
          {orders.length === 0 && (
            <div className="pt-3"><LegeToestand icon={Receipt} titel="Nog geen inkooporders" tekst="Je manager maakt een inkooporder aan zodra je uren zijn goedgekeurd." /></div>
          )}
        </div>
      )}
    </MonteurShell>
  );
}
