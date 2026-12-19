// Bestekregistratie stukwerk: lezen en de gecontroleerde serveracties. Bedragen komen nooit uit een gewone tabelvraag
// van de monteur en worden niet bewaard: geen lokale opslag, geen cache na het sluiten van het scherm.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/hooks/useProfile";
import { adminProjects } from "@/lib/projectsAdmin";
import { BESTEK_KOLOMMEN, type BedragRij, type Bestekcode, type BestekRegel, type OrderRegel, type PrijslijstRij, type StukwerkOrder, type TariefRij, type Weekstaat } from "@/lib/stukwerk/bestek";

const db = supabase as any;
const getal = (v: unknown) => (v === null || v === undefined ? null : Number(v));
const naarRegel = (r: any): BestekRegel => ({ ...r, gepland: getal(r.gepland), uitgevoerd: getal(r.uitgevoerd), goedgekeurd_aantal: getal(r.goedgekeurd_aantal) });
const rpc = async <T = unknown>(naam: string, args: Record<string, unknown> = {}): Promise<T> => {
  const { data, error } = await db.rpc(naam, args);
  if (error) throw error;
  return data as T;
};
/** Prijsgegevens: altijd vers van de server, zodat intrekken direct werkt, en nooit bewaard. */
const VERS = { staleTime: 0, gcTime: 0, refetchOnMount: "always" as const, refetchOnWindowFocus: true, retry: false };

export function useBestekcodes(enabled = true) {
  return useQuery<Bestekcode[]>({
    queryKey: ["bestekcodes"], enabled, staleTime: 30 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await db.from("stukwerk_bestekcodes").select("opdrachtgever_id, code, omschrijving, eenheid, uitleg, volgorde, actief").order("volgorde");
      if (error) throw error;
      return (data ?? []) as Bestekcode[];
    },
  });
}

// ── Monteur ─────────────────────────────────────────────────────────
/** Eigen bestekregels in de periode: alleen aantallen. */
export function useMijnBestek(van: string, tot: string, enabled = true) {
  const { user } = useAuth();
  const { profileId } = useProfile();
  return useQuery<BestekRegel[]>({
    queryKey: ["mijn-bestek", user?.id ?? null, profileId ?? null, van, tot], enabled: enabled && !!user && !!profileId,
    queryFn: async () => {
      const { data, error } = await db.from("stukwerk_bestek_regels").select(BESTEK_KOLOMMEN).eq("medewerker_id", profileId).gte("datum", van).lte("datum", tot).order("datum").order("code");
      if (error) throw error;
      return (data ?? []).map(naarRegel);
    },
  });
}

export function useMijnWeekstaten(van: string, tot: string, enabled = true) {
  const { user } = useAuth();
  const { profileId } = useProfile();
  return useQuery<Weekstaat[]>({
    queryKey: ["mijn-weekstaten", user?.id ?? null, profileId ?? null, van, tot], enabled: enabled && !!user && !!profileId,
    queryFn: async () => {
      const { data, error } = await db.from("stukwerk_weekstaten").select("id, medewerker_id, opdrachtgever_id, week_start, status, ingediend_op, beoordeeld_op, toelichting").eq("medewerker_id", profileId).gte("week_start", van).lte("week_start", tot);
      if (error) throw error;
      return (data ?? []) as Weekstaat[];
    },
  });
}

/** Voor welke opdrachtgevers mag de ingelogde monteur de eigen stukprijzen zien? De server controleert dit bij elke aanroep opnieuw. */
export function useMijnPrijsstatus(enabled = true) {
  const { user } = useAuth();
  return useQuery<string[]>({
    queryKey: ["mijn-prijsstatus", user?.id ?? null], enabled: enabled && !!user, ...VERS,
    queryFn: async () => ((await rpc<{ opdrachtgever_id: string }[]>("stukwerk_mijn_prijsstatus_v1")) ?? []).map((r) => r.opdrachtgever_id),
  });
}

/** Eigen inkooptarief en verdienste per regel; leeg zolang de prijzen niet zijn vrijgegeven. */
export const laadMijnBedragen = async (van: string, tot: string): Promise<TariefRij[]> =>
  ((await rpc<any[]>("stukwerk_mijn_bedragen_v1", { _van: van, _tot: tot })) ?? []).map((r) => ({ regel_id: r.regel_id, tarief: getal(r.tarief), bedrag: getal(r.bedrag) }));

export function useMijnBedragen(van: string, tot: string, enabled: boolean) {
  const { user } = useAuth();
  return useQuery<TariefRij[]>({ queryKey: ["mijn-bestek-bedragen", user?.id ?? null, van, tot], enabled: enabled && !!user, ...VERS, queryFn: () => laadMijnBedragen(van, tot) });
}

/** De eigen prijslijst: alle posten met de eigen stukprijs van vandaag. De server geeft niets terug zolang de prijzen niet zijn vrijgegeven. */
export const laadMijnPrijslijst = async (): Promise<PrijslijstRij[]> =>
  ((await rpc<any[]>("stukwerk_mijn_prijslijst_v1")) ?? []).map((r) => ({ opdrachtgever_id: r.opdrachtgever_id, code: r.code, omschrijving: r.omschrijving, eenheid: r.eenheid, volgorde: Number(r.volgorde), tarief: getal(r.tarief), geldig_vanaf: r.geldig_vanaf ?? null }));

/** Staat de lijst open, dan vraagt het scherm haar elke minuut opnieuw (alleen zolang de app zichtbaar is), ook met een venster open: na intrekken geeft de server niets meer terug. */
export function useMijnPrijslijst(enabled: boolean) {
  const { user } = useAuth();
  return useQuery<PrijslijstRij[]>({ queryKey: ["mijn-prijslijst", user?.id ?? null], enabled: enabled && !!user, ...VERS, queryFn: laadMijnPrijslijst, refetchInterval: 60_000 });
}

export interface MijnOrder { id: string; nummer: string; week_start: string; vrijgegeven_op: string; regels: OrderRegel[] }
export const laadMijnStukwerkOrders = async (): Promise<MijnOrder[]> =>
  ((await rpc<any[]>("stukwerk_mijn_orders_v1")) ?? []).map((o) => ({ ...o, regels: (o.regels ?? []).map((r: any) => ({ ...r, aantal: Number(r.aantal), tarief: Number(r.tarief), bedrag: Number(r.bedrag) })) }));

export function useMijnStukwerkOrders(enabled: boolean) {
  const { user } = useAuth();
  return useQuery<MijnOrder[]>({ queryKey: ["mijn-stukwerk-orders", user?.id ?? null], enabled: enabled && !!user, ...VERS, queryFn: laadMijnStukwerkOrders });
}

const MONTEUR_KEYS = ["mijn-bestek", "mijn-weekstaten", "mijn-bestek-bedragen", "mijn-weekproductie"];
export function useBestekMonteurActies() {
  const qc = useQueryClient();
  const klaar = () => MONTEUR_KEYS.forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
  return {
    invullen: useMutation({ retry: false, onSuccess: klaar, mutationFn: (a: { planningId: string; regels: unknown[]; gemeld: boolean | null; bijWie: string }) =>
      rpc("stukwerk_bestek_invullen_v1", { _planning_id: a.planningId, _regels: a.regels, _meerwerk_gemeld: a.gemeld, _gemeld_bij: a.bijWie }) }),
    indienen: useMutation({ retry: false, onSuccess: klaar, mutationFn: (a: { opdrachtgeverId: string; weekStart: string }) =>
      rpc("stukwerk_weekstaat_indienen_v1", { _opdrachtgever_id: a.opdrachtgeverId, _week_start: a.weekStart }) }),
  };
}

/** Privéfoto bij een klus: in de eigen map, alleen leesbaar voor de monteur zelf en managers. */
export async function uploadKlusFoto(profileId: string, planningId: string, bestand: File): Promise<string> {
  const ext = (bestand.name.split(".").pop() ?? "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
  const pad = `${profileId}/${planningId}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from("stukwerk-fotos").upload(pad, bestand, { contentType: bestand.type || undefined });
  if (error) throw error;
  return pad;
}
export async function fotoLink(pad: string): Promise<string> {
  const { data, error } = await supabase.storage.from("stukwerk-fotos").createSignedUrl(pad, 120);
  if (error) throw error;
  return data.signedUrl;
}

// ── Kantoor (alleen managers; de database weigert anderen) ──────────
export interface KantoorBestek { regels: BestekRegel[]; bedragen: BedragRij[]; weekstaten: Weekstaat[]; orders: StukwerkOrder[]; orderRegels: (OrderRegel & { order_id: string })[] }
async function laadKantoorBestek(van: string, tot: string): Promise<KantoorBestek> {
  const [rg, ws, od] = await Promise.all([
    db.from("stukwerk_bestek_regels").select(BESTEK_KOLOMMEN).gte("datum", van).lte("datum", tot).order("datum").order("code"),
    db.from("stukwerk_weekstaten").select("id, medewerker_id, opdrachtgever_id, week_start, status, ingediend_op, beoordeeld_op, toelichting").gte("week_start", van).lte("week_start", tot),
    db.from("stukwerk_orders").select("*").gte("week_start", van).lte("week_start", tot).order("aangemaakt_op"),
  ]);
  for (const r of [rg, ws, od]) if (r.error) throw r.error;
  const regels: BestekRegel[] = (rg.data ?? []).map(naarRegel);
  const ids = regels.map((r) => r.id), orderIds = (od.data ?? []).map((o: any) => o.id);
  const [bd, orr] = await Promise.all([
    ids.length ? db.from("stukwerk_bestek_bedragen").select("regel_id, inkoop_tarief, verkoop_tarief").in("regel_id", ids) : { data: [], error: null },
    orderIds.length ? db.from("stukwerk_order_regels").select("*").in("order_id", orderIds) : { data: [], error: null },
  ]);
  if (bd.error) throw bd.error;
  if (orr.error) throw orr.error;
  return {
    regels, weekstaten: (ws.data ?? []) as Weekstaat[], orders: (od.data ?? []) as StukwerkOrder[],
    bedragen: (bd.data ?? []).map((b: any) => ({ regel_id: b.regel_id, inkoop_tarief: Number(b.inkoop_tarief), verkoop_tarief: Number(b.verkoop_tarief) })),
    orderRegels: (orr.data ?? []).map((r: any) => ({ ...r, aantal: Number(r.aantal), tarief: Number(r.tarief), bedrag: Number(r.bedrag) })),
  };
}
export function useKantoorBestek(van: string, tot: string) {
  return useQuery<KantoorBestek>({ queryKey: ["kantoor-bestek", van, tot], ...VERS, queryFn: () => laadKantoorBestek(van, tot) });
}

export function useBestekKantoorActies() {
  const qc = useQueryClient();
  const klaar = () => ["kantoor-bestek", "stukwerk-kantoor", "kantoor-weekproductie"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
  const m = <A,>(fn: (a: A) => Promise<unknown>) => useMutation({ retry: false, onSuccess: klaar, mutationFn: fn });
  return {
    regelOpslaan: m((a: { planningId: string; regelId: string | null; code: string; gepland: number; locatie: string; specificatie: string }) =>
      rpc("stukwerk_bestek_regel_opslaan_v1", { _planning_id: a.planningId, _regel_id: a.regelId, _code: a.code, _gepland: a.gepland, _locatie: a.locatie, _specificatie: a.specificatie })),
    regelVerwijderen: m((a: { regelId: string }) => rpc("stukwerk_bestek_regel_verwijderen_v1", { _regel_id: a.regelId })),
    meerwerk: m((a: { regelId: string; status: "open" | "goedgekeurd" | "afgewezen" }) => rpc("stukwerk_bestek_meerwerk_v1", { _regel_id: a.regelId, _status: a.status })),
    beoordelen: m((a: { regelId: string; besluit: "open" | "goedgekeurd" | "afgewezen"; aantal: number | null; toelichting: string }) =>
      rpc("stukwerk_bestek_beoordelen_v1", { _regel_id: a.regelId, _besluit: a.besluit, _aantal: a.aantal, _toelichting: a.toelichting })),
    weekstaat: m((a: { id: string; besluit: "goedgekeurd" | "teruggezet"; toelichting: string }) => rpc("stukwerk_weekstaat_beoordelen_v1", { _weekstaat_id: a.id, _besluit: a.besluit, _toelichting: a.toelichting })),
    orderMaken: m((a: { weekstaatId: string; soort: "inkoop" | "productiestaat" }) => rpc("stukwerk_order_maken_v1", { _weekstaat_id: a.weekstaatId, _soort: a.soort })),
    orderVrijgeven: m((a: { orderId: string; aan: boolean }) => rpc("stukwerk_order_vrijgeven_v1", { _order_id: a.orderId, _aan: a.aan })),
    orderStatus: m((a: { orderId: string; status: string; referentie: string; toelichting: string }) =>
      rpc("stukwerk_order_status_v1", { _order_id: a.orderId, _status: a.status, _referentie: a.referentie, _toelichting: a.toelichting })),
  };
}

export interface KantoorNamen { projecten: Map<string, { nummer: string; naam: string; opdrachtgever_id: string | null }>; medewerkers: Map<string, string>; opdrachtgevers: Map<string, string> }
export function useKantoorNamen() {
  return useQuery<KantoorNamen>({
    queryKey: ["kantoor-bestek-namen"], staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const [pr, pf, og] = await Promise.all([adminProjects(), supabase.from("profiles").select("id, full_name"), supabase.from("opdrachtgevers").select("id, naam")]);
      if (pr.error) throw pr.error;
      if (pf.error) throw pf.error;
      if (og.error) throw og.error;
      return {
        projecten: new Map(((pr.data ?? []) as any[]).map((p) => [p.id, { nummer: p.nummer ?? "", naam: p.naam ?? "", opdrachtgever_id: p.opdrachtgever_id ?? null }])),
        medewerkers: new Map((pf.data ?? []).map((p) => [p.id, p.full_name ?? "Onbekend"])),
        opdrachtgevers: new Map((og.data ?? []).map((o) => [o.id, o.naam])),
      };
    },
  });
}

// ── Getekend contract en prijsvrijgave (manager) ────────────────────
export interface StukwerkContract { medewerker_id: string; opdrachtgever_id: string; bestand_pad: string | null; bestand_naam: string | null; getekend_op: string | null; geupload_op: string | null; prijzen_tonen: boolean }
export interface ContractStand { opdrachtgever_id: string; opdrachtgever_naam: string; contract: StukwerkContract | null }
/** De actieve stukwerkkoppelingen van een medewerker met het gekoppelde contract. Leeg als er geen koppeling is. */
export function useStukwerkContracten(medewerkerId: string | null) {
  return useQuery<ContractStand[]>({
    queryKey: ["stukwerk-contracten", medewerkerId], enabled: !!medewerkerId, ...VERS,
    queryFn: async () => {
      const [sm, ct] = await Promise.all([
        supabase.from("stukwerk_medewerkers").select("opdrachtgever_id, opdrachtgevers(naam)").eq("medewerker_id", medewerkerId!).eq("actief", true),
        db.from("stukwerk_contracten").select("medewerker_id, opdrachtgever_id, bestand_pad, bestand_naam, getekend_op, geupload_op, prijzen_tonen").eq("medewerker_id", medewerkerId),
      ]);
      if (sm.error) throw sm.error;
      if (ct.error) throw ct.error;
      return (sm.data ?? []).map((s: any) => ({ opdrachtgever_id: s.opdrachtgever_id, opdrachtgever_naam: s.opdrachtgevers?.naam ?? "Opdrachtgever", contract: (ct.data ?? []).find((c: any) => c.opdrachtgever_id === s.opdrachtgever_id) ?? null }));
    },
  });
}

const CONTRACT_BUCKET = "stukwerk-contracten";
export function useStukwerkContractActies(medewerkerId: string) {
  const qc = useQueryClient();
  const klaar = () => qc.invalidateQueries({ queryKey: ["stukwerk-contracten", medewerkerId] });
  const opruimen = async (pad: string | null) => { if (pad) await supabase.storage.from(CONTRACT_BUCKET).remove([pad]); };
  return {
    /** Uploadt de privékopie en koppelt hem; de server controleert of het bestand er echt staat en zet het vinkje uit. */
    koppelen: useMutation({ retry: false, onSettled: klaar, mutationFn: async (a: { opdrachtgeverId: string; bestand: File; getekendOp: string }) => {
      const ext = (a.bestand.name.split(".").pop() ?? "pdf").toLowerCase().replace(/[^a-z0-9]/g, "") || "pdf";
      const pad = `${medewerkerId}/${a.opdrachtgeverId}/${crypto.randomUUID()}.${ext}`;
      const up = await supabase.storage.from(CONTRACT_BUCKET).upload(pad, a.bestand, { contentType: a.bestand.type || undefined });
      if (up.error) throw up.error;
      try {
        const oud = await rpc<string | null>("stukwerk_contract_koppelen_v1", { _medewerker_id: medewerkerId, _opdrachtgever_id: a.opdrachtgeverId, _pad: pad, _naam: a.bestand.name, _getekend_op: a.getekendOp });
        await opruimen(oud);
      } catch (e) { await opruimen(pad); throw e; }
    } }),
    verwijderen: useMutation({ retry: false, onSettled: klaar, mutationFn: async (a: { opdrachtgeverId: string }) =>
      opruimen(await rpc<string | null>("stukwerk_contract_verwijderen_v1", { _medewerker_id: medewerkerId, _opdrachtgever_id: a.opdrachtgeverId })) }),
    prijzenTonen: useMutation({ retry: false, onSettled: klaar, mutationFn: (a: { opdrachtgeverId: string; aan: boolean }) =>
      rpc("stukwerk_prijzen_tonen_v1", { _medewerker_id: medewerkerId, _opdrachtgever_id: a.opdrachtgeverId, _aan: a.aan }) }),
    openen: async (pad: string) => {
      const { data, error } = await supabase.storage.from(CONTRACT_BUCKET).createSignedUrl(pad, 60);
      if (error) throw error;
      window.open(data.signedUrl, "_blank", "noopener,noreferrer");
    },
  };
}

// ── Tarieven per ingangsdatum (manager) ─────────────────────────────
export interface BestekTarief { id: string; opdrachtgever_id: string; medewerker_id: string | null; code: string; geldig_vanaf: string; tarief: number }
export function useBestekTarieven(enabled = true) {
  return useQuery<BestekTarief[]>({
    queryKey: ["bestek-tarieven"], enabled, ...VERS,
    queryFn: async () => {
      const { data, error } = await db.from("stukwerk_bestek_tarieven").select("id, opdrachtgever_id, medewerker_id, code, geldig_vanaf, tarief").order("code").order("geldig_vanaf", { ascending: false });
      if (error) throw error;
      return (data ?? []).map((t: any) => ({ ...t, tarief: Number(t.tarief) }));
    },
  });
}
export function useBestekTariefToevoegen() {
  const qc = useQueryClient();
  return useMutation({ retry: false, onSuccess: () => qc.invalidateQueries({ queryKey: ["bestek-tarieven"] }), mutationFn: async (a: Omit<BestekTarief, "id">) => {
    const { error } = await db.from("stukwerk_bestek_tarieven").insert(a);
    if (error) throw error;
  } });
}
