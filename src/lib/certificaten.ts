import { differenceInDays, parseISO } from "date-fns";
import { supabase } from "@/integrations/supabase/client";

export interface CertGebied {
  code: string;
  label: string;
  info: string | null;
}

export interface CertConfig {
  type: string;
  label: string;
  heeftNiveau: boolean;
  niveaus?: string[];
  heeftVervaldatum: boolean;
  heeftGebieden?: boolean;
  gebieden?: CertGebied[];
  kortLabel?: string;
  info?: string | null;
  infoLink?: string;
}

export const CERT_CONFIG: CertConfig[] = [
  {
    type: "BEI_BLS",
    label: "Stipel BEI BLS",
    heeftNiveau: true,
    niveaus: ["VOP", "VP", "AVP", "WV"],
    heeftVervaldatum: true,
    info: null,
  },
  {
    type: "BEI_BHS",
    label: "Stipel BEI BHS",
    heeftNiveau: true,
    niveaus: ["VOP", "VP", "AVP", "WV"],
    heeftVervaldatum: true,
    info: null,
  },
  {
    type: "KBM",
    label: "Kleine Blusmiddelen (KBM)",
    heeftNiveau: false,
    heeftVervaldatum: true,
    info: null,
  },
  {
    type: "LRH",
    label: "Levensreddend Handelen (LRH)",
    heeftNiveau: false,
    heeftVervaldatum: true,
    info: null,
  },
  {
    type: "VCA",
    label: "VCA",
    heeftNiveau: false,
    heeftVervaldatum: true,
    info: null,
  },
  {
    type: "VWLW",
    label: "Veilig Werken Langs de Weg (VWLW)",
    heeftNiveau: false,
    heeftVervaldatum: true,
    info: null,
  },
  {
    type: "POORT",
    label: "Poortinstructie",
    heeftNiveau: false,
    heeftVervaldatum: false,
    kortLabel: "Poortinstructie TSO/DSO",
    info: `Waar doe ik de poortinstructie?
De poortinstructie volg je via www.poortinstructienetbeheernederland.nl

Volg je de poortinstructies op een telefoon of een tablet? Open hem dan in Chrome en houd je apparaat horizontaal.

Je kiest eerst of je een bezoeker of professional bent. De Professional poortinstructie is 3 jaar geldig. De Bezoeker poortinstructie is 1 jaar geldig.

LET OP: als je een aanwijzing hebt, MOET je de professional-optie kiezen. De bezoekersinstructie wordt voor aanwijzingen niet erkend.`,
    infoLink: "https://www.poortinstructienetbeheernederland.nl",
  },
  {
    type: "GGI",
    label: "Gebiedsgebonden Instructies (GGI)",
    heeftNiveau: false,
    heeftVervaldatum: false,
    heeftGebieden: true,
    gebieden: [
      { code: "Amsterdam", label: "Amsterdam", info: null },
      { code: "NHN", label: "NHN", info: "Noord-Holland Noord" },
      { code: "RBNH", label: "RBNH", info: "Regio Beneden Noord Holland" },
      { code: "Veluwe_Flevoland", label: "Veluwe Flevoland", info: null },
      { code: "Oost_West_Gelderland", label: "Oost West Gelderland", info: null },
      { code: "Gooi_Amstelland", label: "Gooi Amstelland", info: null },
      { code: "FNOP", label: "FNOP", info: "Friesland Noord Oost Polder" },
    ],
  },
  {
    type: "RIJBEWIJS",
    label: "Rijbewijs",
    heeftNiveau: false,
    heeftVervaldatum: true,
    info: null,
  },
  {
    type: "BHV",
    label: "BHV",
    heeftNiveau: false,
    heeftVervaldatum: true,
    info: null,
  },
  {
    type: "ASBEST",
    label: "Asbest",
    heeftNiveau: true,
    niveaus: ["module_1", "module_2", "module_4"],
    heeftVervaldatum: true,
    info: null,
  },
];


/* ── Gedeelde berekeningen voor het certificatenoverzicht (bestaand en donker) ── */

export interface CertificaatRij {
  id: string;
  type: string;
  naam: string;
  subtype?: string | null;
  vervaldatum: string | null;
  ggi_gebieden?: string[] | null;
  bestand_url?: string | null;
}

export const CERT_WAARSCHUWING_DAGEN = 60;
export interface CertWaarschuwing { type: string; label: string; dagen: number; vervaldatum: string }

export function groepeerCertificaten<T extends { type: string }>(certificaten: T[]): Record<string, T[]> {
  const grouped: Record<string, T[]> = {};
  for (const c of certificaten) (grouped[c.type] ??= []).push(c);
  return grouped;
}

/** Per type de meest urgente registratie die verlopen is of binnen 60 dagen verloopt, meest urgent eerst. */
export function certWaarschuwingen(certificaten: CertificaatRij[], nu = new Date()): CertWaarschuwing[] {
  const grouped = groepeerCertificaten(certificaten);
  return CERT_CONFIG
    .map((cfg) => {
      const items = (grouped[cfg.type] ?? []).filter((c) => c.vervaldatum);
      if (items.length === 0) return null;
      const meestUrgent = items.reduce((min, c) => parseISO(c.vervaldatum!).getTime() < parseISO(min.vervaldatum!).getTime() ? c : min);
      const dagen = differenceInDays(parseISO(meestUrgent.vervaldatum!), nu);
      if (dagen > CERT_WAARSCHUWING_DAGEN) return null;
      return { type: cfg.type, label: cfg.kortLabel || cfg.label, dagen, vervaldatum: meestUrgent.vervaldatum! } as CertWaarschuwing;
    })
    .filter((w): w is CertWaarschuwing => w !== null)
    .sort((a, b) => a.dagen - b.dagen);
}

export type VervalSoort = "geen" | "verlopen" | "binnenkort" | "geldig";
export function vervalSoort(verval: string | null, nu = new Date()): VervalSoort {
  if (!verval) return "geen";
  const diff = differenceInDays(parseISO(verval), nu);
  if (diff < 0) return "verlopen";
  if (diff <= 30) return "binnenkort";
  return "geldig";
}

/** Eerst-vervallend bovenaan; registraties zonder vervaldatum onderaan. */
export function sorteerOpVervaldatum<T extends { vervaldatum: string | null }>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    if (!a.vervaldatum && !b.vervaldatum) return 0;
    if (!a.vervaldatum) return 1;
    if (!b.vervaldatum) return -1;
    return parseISO(a.vervaldatum).getTime() - parseISO(b.vervaldatum).getTime();
  });
}

/** Opent het bewijs in een nieuw tabblad; het tabblad wordt eerst geopend zodat iOS Safari het niet blokkeert. */
export async function openCertificaatBestand(path: string) {
  const newWin = window.open("", "_blank");
  const { data, error } = await supabase.storage.from("certificaten").createSignedUrl(path, 3600);
  if (error || !data?.signedUrl) { if (newWin) newWin.close(); return; }
  if (newWin) newWin.location.href = data.signedUrl;
  else window.location.href = data.signedUrl;
}
