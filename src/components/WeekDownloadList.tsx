import { Download } from "lucide-react";
import { useWeekDownloads } from "@/hooks/useMijnOrders";
import { euroDecimals as euro } from "@/lib/formatting";
import { format, parseISO } from "date-fns";
import { nl } from "date-fns/locale";

interface Props {
  orders: any[];
  /** Toon naam van monteur per order (alleen handig voor manager-view). */
  toonNaam?: boolean;
  /** Toon bedragen in de lijst. Zet uit voor gewone monteurs. */
  toonBedrag?: boolean;
}

export function WeekDownloadList({ orders, toonNaam = false, toonBedrag = true }: Props) {
  const { groepen, loading, busyKey, handleDownload } = useWeekDownloads(orders);

  if (loading) {
    return (
      <div className="rounded-2xl p-3.5 text-center text-xs"
        style={{ background: "var(--bg-surface)", border: "1px solid var(--planning-border-soft)", color: "var(--text-muted)" }}>
        Weken laden...
      </div>
    );
  }
  if (groepen.length === 0) return null;

  return (
    <div className="space-y-2">
      <p className="text-xs font-semibold uppercase tracking-wider px-1" style={{ color: "var(--text-muted)" }}>
        Per week downloaden
      </p>
      {groepen.map(g => (
        <div key={g.key} className="rounded-2xl p-3.5 flex items-center justify-between gap-3"
          style={{ background: "var(--bg-surface)", border: "1px solid var(--planning-border-soft)" }}>
          <div className="min-w-0">
            <p className="text-sm font-bold" style={{ color: "var(--text-primary)", fontFamily: "Hanken Grotesk" }}>
              Week {g.week} - {g.jaar}
            </p>
            <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
              {format(parseISO(g.van), "d MMM", { locale: nl })} - {format(parseISO(g.tot), "d MMM", { locale: nl })}
              {" - "}
              {g.totaalUren.toFixed(1).replace(".", ",")} uur
              {toonBedrag && (
                <>
                  {" - "}
                  <span style={{ fontFamily: "DM Mono, monospace", color: "var(--accent)" }}>{euro(g.totaalBedrag)}</span>
                </>
              )}
            </p>
            {toonNaam && (
              <p className="text-[10px] mt-0.5 truncate" style={{ color: "var(--text-muted)" }}>
                {[...new Set(g.orderRegels.map(o => o.order.medewerker_naam || o.order.medewerker_full_name).filter(Boolean))].join(", ")}
              </p>
            )}
          </div>
          <button
            onClick={() => handleDownload(g.key, g.orderRegels)}
            disabled={busyKey === g.key}
            className="shrink-0 px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
            style={{ background: "var(--accent-light)", border: "1px solid var(--accent-border)", color: "var(--accent)" }}
          >
            {busyKey === g.key ? (
              <span className="inline-block rounded-full animate-spin" style={{ width: 14, height: 14, border: "2px solid var(--accent)", borderTopColor: "transparent" }} />
            ) : <Download className="h-3.5 w-3.5" />}
            PDF{g.orderRegels.length > 1 ? "'s" : ""}
          </button>
        </div>
      ))}
    </div>
  );
}
