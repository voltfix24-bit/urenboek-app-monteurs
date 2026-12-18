import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, waitFor, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { getPermissies } from "@/lib/permissions";
import { MONTEUR_ROUTES, ROUTE_INDELING } from "@/lib/monteurRoutes";

/**
 * Bewaakt dat elk scherm dat een monteur kan zien binnen de donkere monteursstijl valt
 * (MonteurShell / MonteurKaal, `.monteur-dark`) en geen Material Symbols bevat.
 * Verzonnen accounts; er gaat niets naar de backend.
 */
type Persona = "monteur" | "wv" | "onderaannemer" | "onboarding" | "manager";
const state = vi.hoisted(() => ({ persona: "monteur" as string, ingelogd: true }));

vi.mock("@/hooks/useAuth", async () => {
  const perms = await vi.importActual<typeof import("@/lib/permissions")>("@/lib/permissions");
  return {
    DEV_MODE: false, DEV_USERS: [], setDevUser: () => undefined,
    useAuth: () => {
      const roles = state.persona === "manager" ? ["manager"] : state.persona === "wv" ? ["wv"] : ["monteur"];
      const sessie = state.ingelogd ? { user: { id: "u1", email: "test@example.com" } } : null;
      return {
        session: sessie, user: sessie?.user ?? null, profile: { full_name: "Test Persoon" }, roles,
        isManager: roles.includes("manager"), isUitvoerder: roles.includes("uitvoerder"), canManagePlanning: roles.includes("manager"),
        permissies: perms.getPermissies(roles), rolLabel: perms.getRolLabel(roles), loading: false, signOut: vi.fn(),
      };
    },
  };
});
vi.mock("@/hooks/useProfile", () => ({
  useProfile: () => ({
    profileId: "p1", loading: false, refetch: vi.fn(),
    profile: { id: "p1", full_name: "Test Persoon", telefoon: "", adres: "", rijbewijs: false, vaste_vrije_dagen: [], uurtarief: null, account_status: state.persona === "onboarding" ? "onboarding" : "active" },
  }),
}));
vi.mock("@/hooks/useActiveMedewerker", () => ({
  useActiveMedewerker: () => {
    const oa = state.persona === "onderaannemer";
    const team = oa ? [{ id: "p1", full_name: "Test Persoon (jij)", is_self: true }, { id: "p2", full_name: "Ploeglid Een", is_self: false }] : [{ id: "p1", full_name: "Test Persoon (jij)", is_self: true }];
    return { isOnderaannemer: oa, team, activeProfileId: oa ? "p2" : "p1", activeLid: team[team.length - 1], setActiveProfileId: vi.fn(), loading: false };
  },
}));
vi.mock("@/hooks/useNavBadges", () => ({
  useNavBadges: () => ({ badges: { openGoedkeuringen: 0, ongelezen: 0, verlofAanvragen: 0, afgekeurdeUren: 0, openOveruren: 0, nieuweOrders: 0, openOrders: 0, nieuweKandidaten: 0 }, isManager: false, profileId: "p1" }),
}));
vi.mock("@/hooks/usePasskeyStatus", () => ({ usePasskeyStatus: () => "backend_uit" }));
vi.mock("@/components/InstallPrompt", () => ({ canShowInstallPrompt: () => false, triggerInstallPrompt: vi.fn(), InstallPrompt: () => null }));
vi.mock("@/components/UpdatePrompt", () => ({ UpdatePrompt: () => null }));
vi.mock("@/integrations/supabase/client", () => {
  // Elke leesvraag geeft een leeg antwoord; .single()/.maybeSingle() geven niets terug.
  const keten = (leeg: unknown): unknown => new Proxy(function () { /* aanroepbaar */ }, {
    get(_t, k) {
      if (k === "then") return (res: (v: unknown) => void) => res({ data: leeg, error: null, count: 0 });
      if (k === "single" || k === "maybeSingle") return () => keten(null);
      return () => keten(leeg);
    },
  });
  const kanaal: Record<string, unknown> = {};
  kanaal.on = () => kanaal; kanaal.subscribe = () => kanaal;
  return {
    supabase: {
      from: () => keten([]), rpc: () => keten([]),
      channel: () => kanaal, removeChannel: () => undefined,
      functions: { invoke: async () => ({ data: null, error: null }) },
      storage: { from: () => ({ createSignedUrl: async () => ({ data: null, error: null }), upload: async () => ({ error: null }) }) },
      auth: {
        getSession: async () => ({ data: { session: null } }),
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe() { /* niets */ } } } }),
        passkey: { list: async () => ({ data: [], error: null }) },
      },
    },
  };
});

import { AppRoutes } from "@/App";

const VOORBEELD: Record<string, string> = {
  "/contract/ondertekenen/:token": "/contract/ondertekenen/voorbeeld-token",
  "/stukwerk/:planningId": "/stukwerk/11111111-1111-4111-8111-111111111111?datum=2027-01-20",
  "*": "/deze-pagina-bestaat-niet",
};
const pad = (route: string) => VOORBEELD[route] ?? route;
const OPENBAAR_ZONDER_SESSIE = new Set(["/login", "/setup", "/reset-password", "/auth/callback", "/contract/ondertekenen/:token"]);

async function toon(route: string, persona: Persona, breed: boolean) {
  state.persona = persona;
  state.ingelogd = !OPENBAAR_ZONDER_SESSIE.has(route);
  window.matchMedia = ((query: string) => ({ matches: breed, media: query, onchange: null, addListener() { /* */ }, removeListener() { /* */ }, addEventListener() { /* */ }, removeEventListener() { /* */ }, dispatchEvent: () => false })) as unknown as typeof window.matchMedia;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[pad(route)]}><AppRoutes /></MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, json: async () => ({ error: "not_found" }) })));
  sessionStorage.clear(); localStorage.clear();
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); document.body.className = ""; });

describe("indeling van de routes", () => {
  it("elke route in App.tsx heeft een indeling, en andersom", () => {
    const bron = readFileSync(resolve(process.cwd(), "src/App.tsx"), "utf8");
    const inApp = [...bron.matchAll(/<Route path="([^"]+)"/g)].map((m) => m[1]).sort();
    expect(inApp.length).toBeGreaterThan(20);
    expect(Object.keys(ROUTE_INDELING).sort()).toEqual(inApp);
  });

  it("de werkvoorbereider komt op geen enkele kantoorroute", async () => {
    const { ROUTE_ACCESS } = await import("@/lib/routeAccess");
    const wv = getPermissies(["wv"]);
    const kantoor = Object.entries(ROUTE_INDELING).filter(([, s]) => s === "kantoor").map(([p]) => p);
    expect(kantoor.filter((p) => ROUTE_ACCESS[p]?.(wv))).toEqual([]);
  });
});

describe.each<[Persona]>([["monteur"], ["wv"], ["onderaannemer"], ["onboarding"]])("monteursroutes als %s", (persona) => {
  describe.each<[string, boolean]>([["smal", false], ["breed", true]])("scherm %s", (_naam, breed) => {
    it.each(MONTEUR_ROUTES)("%s valt binnen de donkere monteursstijl", async (route) => {
      const { container } = await toon(route, persona, breed);
      await waitFor(() => expect(container.querySelector("[data-monteur-scherm]")).not.toBeNull(), { timeout: 4000 });
      // Alles wat op de pagina staat hoort bij de donkere stijl: geen los licht blok ernaast.
      const buiten = [...container.children].filter((el) => !el.matches(".monteur-dark") && !el.closest(".monteur-dark"));
      expect(buiten.map((el) => el.outerHTML.slice(0, 120))).toEqual([]);
      expect(document.querySelectorAll(".material-symbols-outlined").length).toBe(0);
      expect(document.body.classList.contains("monteur-dark")).toBe(true);
    });
  });
});

describe("kantoor houdt het eigen scherm op gedeelde routes", () => {
  it.each(["/mededelingen", "/ziek-melden", "/verlof-aanvragen", "/mijn-orders"])("%s is voor een manager niet het monteurscherm", async (route) => {
    const { container } = await toon(route, "manager", false);
    await waitFor(() => expect(container.textContent?.length ?? 0).toBeGreaterThan(0), { timeout: 4000 });
    expect(container.querySelector("[data-monteur-scherm]")).toBeNull();
  });
});
