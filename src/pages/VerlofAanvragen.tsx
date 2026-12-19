import { useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { DayPicker, DateRange } from "react-day-picker";
import { format, differenceInCalendarDays, addDays, isWeekend } from "date-fns";
import { nl } from "date-fns/locale";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { useVerlofAanvraag, MAX_DAGEN } from "@/hooks/useVerlofAanvraag";
import { BottomNav } from "@/components/BottomNav";
import { useNavBadges } from "@/hooks/useNavBadges";

const NAVY = "var(--app-navy)";
const SURFACE = "var(--bg-surface)";
const SURFACE_2 = "var(--bg-surface-2)";
const GREEN = "var(--accent)";
const GREEN_DARK = "var(--accent)";
const TEXT = "var(--text-primary)";
const MUTED = "var(--text-muted)";
const SUBTLE = "var(--text-muted)";

export default function VerlofAanvragen() {
  const navigate = useNavigate();
  const { badges } = useNavBadges();
  const { success, type, setType, range, setRange, reden, setReden, sending, today, maxDate, aantalDagen, aantalWerkdagen, validatieFout, isValid, handleVerstuur } = useVerlofAanvraag();

  /* ── SUCCESS SCREEN ── */
  if (success) {
    return (
      <div style={{
        minHeight: "100dvh",
        background: NAVY,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: "32px 24px calc(env(safe-area-inset-bottom, 0px) + 96px)",
        position: "relative",
        overflow: "hidden",
      }}>
        <div style={{
          position: "absolute", top: "20%", left: "50%", transform: "translateX(-50%)",
          width: 400, height: 400, borderRadius: "50%",
          background: "radial-gradient(circle, var(--accent-light), transparent 70%)",
          pointerEvents: "none",
        }} />

        <div style={{
          width: 96, height: 96, borderRadius: "50%",
          background: `linear-gradient(135deg, ${GREEN}, ${GREEN_DARK})`,
          display: "flex", alignItems: "center", justifyContent: "center",
          marginBottom: 28, boxShadow: "0 20px 60px var(--accent-border)",
          position: "relative", zIndex: 1,
        }}>
          <span className="material-symbols-outlined" style={{
            fontSize: 56, color: "var(--accent-dark)", fontVariationSettings: "'FILL' 1",
          }}>check_circle</span>
        </div>

        <h1 style={{
          fontFamily: "Hanken Grotesk", fontWeight: 800, fontSize: 32, color: TEXT,
          marginBottom: 12, textAlign: "center", position: "relative", zIndex: 1,
        }}>
          Aanvraag verstuurd
        </h1>
        <p style={{
          fontFamily: "Hanken Grotesk", fontSize: 14, color: MUTED, textAlign: "center",
          maxWidth: 320, lineHeight: 1.5, marginBottom: 32, position: "relative", zIndex: 1,
        }}>
          Je aanvraag wacht op beoordeling. De status zie je in je profiel.
        </p>

        <div style={{
          width: "100%", maxWidth: 360, display: "flex", flexDirection: "column",
          gap: 10, marginBottom: 28, position: "relative", zIndex: 1,
        }}>
          <button
            onClick={() => navigate("/profiel")}
            style={{
              width: "100%", padding: "18px 0", borderRadius: 16,
              background: `linear-gradient(135deg, ${GREEN}, ${GREEN_DARK})`,
              border: "none", color: "var(--accent-dark)", fontFamily: "Hanken Grotesk",
              fontWeight: 800, fontSize: 16, cursor: "pointer",
              boxShadow: "0 12px 40px var(--accent-border)",
            }}>
            Terug naar overzicht
          </button>
        </div>

        <div style={{
          width: "100%", maxWidth: 360, display: "grid",
          gridTemplateColumns: "1fr 1fr", gap: 10, position: "relative", zIndex: 1,
        }}>
          <div style={{ background: SURFACE_2, borderRadius: 14, padding: "14px 16px" }}>
            <p style={{
              fontSize: 9, fontWeight: 700, color: SUBTLE, fontFamily: "Hanken Grotesk",
              textTransform: "uppercase", letterSpacing: "0.15em", marginBottom: 6,
            }}>STATUS</p>
            <p style={{
              fontFamily: "Hanken Grotesk", fontWeight: 800, fontSize: 14,
              color: GREEN, letterSpacing: "0.05em",
            }}>AANGEVRAAGD</p>
          </div>
          <div style={{ background: SURFACE_2, borderRadius: 14, padding: "14px 16px" }}>
            <p style={{
              fontSize: 9, fontWeight: 700, color: SUBTLE, fontFamily: "Hanken Grotesk",
              textTransform: "uppercase", letterSpacing: "0.15em", marginBottom: 6,
            }}>PERIODE</p>
            <p style={{
              fontFamily: "Hanken Grotesk", fontWeight: 800, fontSize: 14,
              color: TEXT, letterSpacing: "0.05em",
            }}>
              {aantalDagen} {aantalDagen === 1 ? "DAG" : "DAGEN"}
            </p>
          </div>
        </div>

        <BottomNav badges={badges} />
      </div>
    );
  }

  /* ── FORM SCREEN ── */
  return (
    <div style={{
      minHeight: "100dvh",
      background: NAVY,
      paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 180px)",
    }}>
      {/* Calendar styling override — duidelijke range, grotere cellen, betere hiërarchie */}
      <style>{`
        .verlof-cal {
          --rdp-cell-size: 44px;
          --rdp-accent-color: ${GREEN};
          --rdp-background-color: var(--accent-light);
          margin: 0;
        }
        .verlof-cal .rdp-months { justify-content: center; }
        .verlof-cal .rdp-month { width: 100%; }
        .verlof-cal .rdp-table { width: 100%; max-width: 100%; border-collapse: separate; border-spacing: 0; }
        .verlof-cal .rdp-caption {
          padding: 4px 6px 14px;
        }
        .verlof-cal .rdp-caption_label {
          font-family: 'Hanken Grotesk', sans-serif; font-weight: 800; font-size: 17px;
          color: ${TEXT}; text-transform: capitalize; letter-spacing: 0.01em;
        }
        .verlof-cal .rdp-nav_button {
          color: ${GREEN}; background: ${SURFACE_2}; border: none;
          width: 38px; height: 38px; border-radius: 12px;
          transition: background 0.15s, transform 0.1s;
        }
        .verlof-cal .rdp-nav_button:hover { background: var(--accent-light); }
        .verlof-cal .rdp-nav_button:active { transform: scale(0.94); }
        .verlof-cal .rdp-head_cell {
          color: ${MUTED}; font-family: 'Hanken Grotesk', sans-serif;
          font-weight: 700; font-size: 11px; text-transform: uppercase;
          letter-spacing: 0.12em; padding: 4px 0 10px;
        }
        .verlof-cal .rdp-cell {
          padding: 2px 0;
          position: relative;
        }
        .verlof-cal .rdp-day {
          color: ${TEXT}; font-family: 'Hanken Grotesk', sans-serif; font-weight: 600;
          font-size: 14px; border-radius: 12px;
          width: 40px; height: 40px;
          transition: background 0.15s, color 0.15s;
        }
        .verlof-cal .rdp-day:hover:not([disabled]):not(.rdp-day_selected) {
          background: var(--planning-border-soft);
        }
        /* Vandaag — duidelijke groene ring */
        .verlof-cal .rdp-day_today:not(.rdp-day_selected) {
          color: ${GREEN}; font-weight: 800;
          box-shadow: inset 0 0 0 2px ${GREEN};
        }
        /* Disabled (verleden / te ver vooruit) — visueel gedempt, niet doorgestreept */
        .verlof-cal .rdp-day_disabled {
          color: ${SUBTLE} !important; opacity: 0.5;
          font-weight: 500;
        }
        .verlof-cal .rdp-day_outside {
          color: ${SUBTLE}; opacity: 0.45; font-weight: 500;
        }

        /* ── RANGE: doorlopende balk over de hele cel ── */
        /* Middle days: volle balk, geen ronde hoeken, sterk contrast */
        .verlof-cal .rdp-day_range_middle {
          background: var(--accent-light) !important;
          color: ${TEXT} !important;
          border-radius: 0 !important;
          font-weight: 700 !important;
          width: 100% !important;
          box-shadow: none !important;
        }
        .verlof-cal .rdp-cell:has(.rdp-day_range_middle) {
          background: var(--accent-light);
        }
        /* Start: pill links, balk vult de cel rechts */
        .verlof-cal .rdp-cell:has(.rdp-day_range_start):not(:has(.rdp-day_range_end)) {
          background: linear-gradient(to right, transparent 50%, var(--accent-light) 50%);
        }
        /* End: balk vult de cel links, pill rechts */
        .verlof-cal .rdp-cell:has(.rdp-day_range_end):not(:has(.rdp-day_range_start)) {
          background: linear-gradient(to right, var(--accent-light) 50%, transparent 50%);
        }
        /* Start & end pills — sterke groene knop met schaduw */
        .verlof-cal .rdp-day_range_start,
        .verlof-cal .rdp-day_range_end {
          background: ${GREEN} !important;
          color: var(--accent-dark) !important;
          font-weight: 800 !important;
          border-radius: 50% !important;
          width: 40px !important;
          height: 40px !important;
          box-shadow: 0 6px 18px color-mix(in srgb, var(--accent) 35%, transparent), inset 0 0 0 2px color-mix(in srgb, var(--bg-surface) 80%, transparent) !important;
          z-index: 1;
          position: relative;
        }
        /* Single day (start === end) */
        .verlof-cal .rdp-day_range_start.rdp-day_range_end {
          border-radius: 50% !important;
        }
        .verlof-cal .rdp-cell:has(.rdp-day_range_start.rdp-day_range_end) {
          background: transparent !important;
        }
        /* Eerste klik (alleen 'from' gekozen, nog geen 'to') */
        .verlof-cal .rdp-day_selected:not(.rdp-day_range_middle):not(.rdp-day_range_start):not(.rdp-day_range_end) {
          background: ${GREEN} !important;
          color: var(--accent-dark) !important;
          border-radius: 50% !important;
          font-weight: 800 !important;
          box-shadow: 0 6px 18px color-mix(in srgb, var(--accent) 35%, transparent), inset 0 0 0 2px color-mix(in srgb, var(--bg-surface) 80%, transparent) !important;
        }
        /* Weekenden subtiel afgewisseld zodat ma-vr werkdagen visueel pop'en */
        .verlof-cal .rdp-head_cell:nth-child(6),
        .verlof-cal .rdp-head_cell:nth-child(7) {
          color: ${SUBTLE};
        }
      `}</style>

      {/* Header */}
      <header className="mobile-safe-header" style={{
        display: "flex", alignItems: "center", gap: 12, padding: "16px 20px 12px",
      }}>
        <button
          onClick={() => navigate(-1)}
          aria-label="Terug"
          style={{
            width: 40, height: 40, borderRadius: 12, background: SURFACE,
            border: "none", color: TEXT, display: "flex",
            alignItems: "center", justifyContent: "center", cursor: "pointer",
          }}>
          <span className="material-symbols-outlined" style={{ fontSize: 22 }}>arrow_back</span>
        </button>
        <h1 style={{
          fontFamily: "Hanken Grotesk", fontWeight: 800, fontSize: 20, color: TEXT,
          letterSpacing: "-0.01em",
        }}>
          Verlofaanvraag
        </h1>
      </header>

      <main style={{
        padding: "0 20px", display: "flex", flexDirection: "column", gap: 16,
      }}>
        {/* Soort verlof */}
        <section style={{ background: SURFACE, borderRadius: 20, padding: 20 }}>
          <p style={{
            fontSize: 10, fontWeight: 700, color: SUBTLE, fontFamily: "Hanken Grotesk",
            textTransform: "uppercase", letterSpacing: "0.15em", marginBottom: 12,
          }}>Soort verlof</p>
          <div style={{ display: "flex", padding: 4, background: SURFACE_2, borderRadius: 14, gap: 4 }}>
            {(["vakantie", "verlof", "anders"] as const).map(t => (
              <button
                key={t}
                onClick={() => setType(t)}
                style={{
                  flex: 1, padding: "12px 8px", borderRadius: 10, border: "none",
                  background: type === t ? `linear-gradient(135deg, ${GREEN}, ${GREEN_DARK})` : "transparent",
                  color: type === t ? "var(--accent-dark)" : MUTED,
                  fontFamily: "Hanken Grotesk", fontWeight: 700, fontSize: 13,
                  cursor: "pointer", textTransform: "capitalize",
                  boxShadow: type === t ? "0 4px 12px var(--accent-border)" : "none",
                  transition: "all 0.15s",
                }}>{t}</button>
            ))}
          </div>
          <p style={{ fontFamily: "Hanken Grotesk", fontSize: 12, color: MUTED, lineHeight: 1.45, marginTop: 10 }}>Je kiest hier alleen onder welke naam de aanvraag in de planning komt. Elke aanvraag wacht daarna op beoordeling.</p>
        </section>

        {/* Kalender */}
        <section style={{ background: SURFACE, borderRadius: 20, padding: "20px 12px 16px" }}>
          <div style={{ padding: "0 8px 12px", display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
            <div>
              <h2 style={{
                fontFamily: "Hanken Grotesk", fontWeight: 700, fontSize: 15,
                color: TEXT, marginBottom: 4,
              }}>
                Kies je periode
              </h2>
              <p style={{
                fontFamily: "Hanken Grotesk", fontSize: 12, color: MUTED, lineHeight: 1.4,
              }}>
                Tik op de eerste dag en daarna op de laatste dag. Beide dagen tellen mee; voor één dag tik je twee keer op dezelfde dag.
              </p>
            </div>
            {(range?.from || range?.to) && (
              <button
                onClick={() => { setRange(undefined); toast.success("Selectie gewist"); }}
                style={{
                  display: "flex", alignItems: "center", gap: 6,
                  padding: "8px 14px", borderRadius: 12,
                  background: "var(--danger-light)",
                  border: "1px solid rgba(255,113,108,0.35)",
                  color: "var(--danger)", fontFamily: "Hanken Grotesk",
                  fontWeight: 700, fontSize: 12, cursor: "pointer", whiteSpace: "nowrap",
                }}>
                <span className="material-symbols-outlined" style={{ fontSize: 16 }}>restart_alt</span>
                Selectie wissen
              </button>
            )}
          </div>

          <DayPicker
            mode="range"
            selected={range}
            onSelect={(r) => {
              if (!r?.from || !r?.to) { setRange(r); return; }
              // Hard guard: einddatum altijd >= startdatum (DayPicker doet dit normaal,
              // maar deze guard maakt het expliciet en vangt edge cases af)
              if (r.to < r.from) {
                toast.error("Einddatum kan niet vóór de startdatum liggen.");
                setRange({ from: r.from, to: undefined });
                return;
              }
              const dagen = differenceInCalendarDays(r.to, r.from) + 1;
              if (dagen > MAX_DAGEN) {
                toast.error(`Maximaal ${MAX_DAGEN} dagen per aanvraag.`);
                return;
              }
              setRange(r);
            }}
            disabled={[{ before: today }, { after: maxDate }]}
            locale={nl}
            weekStartsOn={1}
            showOutsideDays
            className="verlof-cal pointer-events-auto"
            components={{
              IconLeft: () => <ChevronLeft className="h-4 w-4" />,
              IconRight: () => <ChevronRight className="h-4 w-4" />,
            }}
          />

          {/* Validatiefout */}
          {validatieFout && (
            <div style={{
              marginTop: 12, padding: "12px 14px", borderRadius: 12,
              background: "var(--danger-light)", border: "1px solid rgba(255,113,108,0.35)",
              display: "flex", alignItems: "flex-start", gap: 10,
            }}>
              <span className="material-symbols-outlined" style={{ fontSize: 18, color: "var(--danger)", flexShrink: 0, marginTop: 1 }}>error</span>
              <p style={{ fontFamily: "Hanken Grotesk", fontSize: 12, color: "var(--danger)", fontWeight: 600, lineHeight: 1.4 }}>
                {validatieFout}
              </p>
            </div>
          )}

          {/* Summary — compacte periode-bar met icoon */}
          {isValid && range?.from && range?.to && (
            <div style={{
              marginTop: 14, padding: "14px 16px", borderRadius: 14,
              background: SURFACE_2,
              display: "flex", alignItems: "center", gap: 14,
            }}>
              <div style={{
                width: 40, height: 40, borderRadius: 12,
                background: "var(--accent-light)",
                display: "flex", alignItems: "center", justifyContent: "center",
                flexShrink: 0,
              }}>
                <span className="material-symbols-outlined" style={{ fontSize: 22, color: GREEN }}>
                  calendar_today
                </span>
              </div>
              <div style={{ minWidth: 0, flex: 1 }}>
                <p style={{
                  fontFamily: "Hanken Grotesk", fontWeight: 800, fontSize: 15, color: TEXT,
                  lineHeight: 1.2, marginBottom: 4,
                }}>
                  {format(range.from, "d MMM", { locale: nl })}
                  {" – "}
                  {format(range.to, "d MMM yyyy", { locale: nl })}
                </p>
                <p style={{
                  fontFamily: "Hanken Grotesk", fontSize: 12, color: MUTED, fontWeight: 600,
                }}>
                  {aantalDagen} {aantalDagen === 1 ? "dag" : "dagen"}
                  {aantalWerkdagen !== aantalDagen && ` • ${aantalWerkdagen} ${aantalWerkdagen === 1 ? "werkdag" : "werkdagen"}`}
                </p>
              </div>
            </div>
          )}
        </section>

        {/* Reden */}
        <section style={{ background: SURFACE, borderRadius: 20, padding: 20 }}>
          <p style={{
            fontSize: 10, fontWeight: 700, color: SUBTLE, fontFamily: "Hanken Grotesk",
            textTransform: "uppercase", letterSpacing: "0.15em", marginBottom: 8,
          }}>
            Reden (niet verplicht)
          </p>
          <textarea
            value={reden}
            onChange={e => setReden(e.target.value)}
            placeholder="Bijvoorbeeld: vakantie"
            rows={3}
            style={{
              width: "100%", background: SURFACE_2, border: "none", borderRadius: 12,
              padding: "14px", color: TEXT, fontFamily: "Hanken Grotesk", fontSize: 13,
              resize: "none", outline: "none", boxSizing: "border-box",
            }} />
        </section>
      </main>

      {/* Sticky footer */}
      <div style={{
        position: "fixed",
        bottom: 0, left: 0, right: 0,
        zIndex: 40,
        background: `linear-gradient(180deg, transparent, ${NAVY} 30%)`,
        padding: "20px 20px calc(env(safe-area-inset-bottom, 0px) + 90px)",
        pointerEvents: "none",
      }}>
        <button
          onClick={handleVerstuur}
          disabled={!isValid || sending}
          style={{
            pointerEvents: "auto",
            width: "100%", padding: "16px 0", borderRadius: 14,
            background: isValid ? `linear-gradient(135deg, ${GREEN}, ${GREEN_DARK})` : SURFACE,
            border: "none", color: isValid ? "var(--accent-dark)" : SUBTLE,
            fontFamily: "Hanken Grotesk", fontWeight: 800, fontSize: 15,
            letterSpacing: "0.01em",
            cursor: isValid && !sending ? "pointer" : "not-allowed",
            opacity: sending ? 0.6 : 1,
            boxShadow: isValid ? "0 12px 40px color-mix(in srgb, var(--accent) 25%, transparent)" : "none",
            transition: "all 0.2s",
          }}>
          {sending ? "Bezig…" : "Aanvraag versturen"}
        </button>
      </div>

      <BottomNav badges={badges} />
    </div>
  );
}
