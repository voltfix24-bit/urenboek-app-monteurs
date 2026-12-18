import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { format } from "date-fns";
import type { MijnPlanningRegel } from "@/lib/monteurView";
import type { MijnBoeking } from "@/hooks/useMonteurData";

const state = vi.hoisted(() => ({
  inserts: [] as Record<string, unknown>[],
  updates: [] as Record<string, unknown>[],
  ploeglid: false,
}));

vi.mock("@/hooks/useActiveMedewerker", () => ({
  useActiveMedewerker: () => state.ploeglid
    ? { isOnderaannemer: true, activeProfileId: "ploeglid-2", team: [{ id: "monteur-1", full_name: "Ik", is_self: true }, { id: "ploeglid-2", full_name: "Ploeglid", is_self: false }] }
    : { isOnderaannemer: false, activeProfileId: "monteur-1", team: [] },
}));

vi.mock("@/hooks/useProfile", () => ({ useProfile: () => ({ profileId: "monteur-1" }) }));
vi.mock("@/lib/overurenCheck", () => ({ checkOveruren: vi.fn(() => Promise.resolve()) }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: () => {
      type Keten = {
        insert: (payload: Record<string, unknown>) => Keten;
        update: (payload: Record<string, unknown>) => Keten;
        select: () => Keten;
        eq: () => Keten;
        single: () => Promise<{ data: { id: string }; error: null }>;
        then: (ok: (value: unknown) => unknown) => Promise<unknown>;
      };
      const keten: Keten = {
        insert: (payload) => { state.inserts.push(payload); return keten; },
        update: (payload) => { state.updates.push(payload); return keten; },
        select: () => keten,
        eq: () => keten,
        single: () => Promise.resolve({ data: { id: "boeking-nieuw" }, error: null }),
        then: (ok) => Promise.resolve({ error: null }).then(ok),
      };
      return keten;
    },
  },
}));

import { UrenBoekenSheet } from "@/components/monteur/UrenBoekenSheet";

const datum = format(new Date(), "yyyy-MM-dd");
function regel(id: string, projectId: string, projectNaam: string, straat: string, starttijd: string, eindtijd: string): MijnPlanningRegel {
  return {
    id, datum, starttijd, eindtijd, project_id: projectId, project_naam: projectNaam, project_nummer: id.toUpperCase(),
    straat, postcode: "1234 AB", stad: "Vaassen", adres: null, werklocatie: null,
    contactpersoon: null, contact_telefoon: null, activiteit: null, collega_ids: null, updated_at: "",
    opdrachtgever_id: null, opdrachtgever_naam: null, opdrachtgever_rang: null,
  };
}

const regels = [
  regel("a", "project-a", "Ochtendklus", "Jasmijnstraat 3", "07:00:00", "12:00:00"),
  regel("b", "project-b", "Middagklus", "Kabelstraat 8", "13:00:00", "18:00:00"),
];

function boeking(projectId: string, status: string): MijnBoeking {
  return { id: `boeking-${projectId}`, datum, project_id: projectId, uren: 4, status, type: "monteren", beschrijving: "monteren" };
}

function toon(dagBoekingen: MijnBoeking[]) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <UrenBoekenSheet open onClose={vi.fn()} regels={regels} dagRegels={regels} dagBoekingen={dagBoekingen} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  state.inserts.length = 0;
  state.updates.length = 0;
  state.ploeglid = false;
});

describe("uren boeken bij meerdere klussen op één dag", () => {
  it("boekt de gekozen tweede klus op het tweede project", async () => {
    toon([]);
    const tweede = screen.getByRole("button", { name: /Kabelstraat 8/ });
    fireEvent.click(tweede);
    expect(tweede).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "4:00 uur indienen" }));
    expect(await screen.findByText("Uren ingediend")).toBeInTheDocument();
    expect(state.inserts).toHaveLength(1);
    expect(state.inserts[0]).toMatchObject({ project_id: "project-b", datum, uren: 4 });
    expect(state.updates).toContainEqual({ status: "ingediend" });
  });

  it("opent na een ingediende eerste boeking automatisch de nog te boeken klus", async () => {
    toon([boeking("project-a", "ingediend")]);
    expect(screen.getByRole("button", { name: /Kabelstraat 8/ })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("4:00 ingediend")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "4:00 uur indienen" }));
    expect(await screen.findByText("Uren ingediend")).toBeInTheDocument();
    expect(state.inserts[0]).toMatchObject({ project_id: "project-b", uren: 4 });
  });

  it("laat een goedgekeurde eerste klus ongemoeid en de tweede klus boekbaar", () => {
    toon([boeking("project-a", "goedgekeurd")]);
    expect(screen.getByRole("button", { name: /Jasmijnstraat 3/ })).toBeDisabled();
    expect(screen.getByRole("button", { name: /Kabelstraat 8/ })).toHaveAttribute("aria-pressed", "true");
    expect(state.inserts).toHaveLength(0);
  });
});

describe("uren boeken namens een ploeglid (onderaannemer)", () => {
  it("boekt de geplande uren op naam van het gekozen ploeglid", async () => {
    state.ploeglid = true;
    toon([]);
    fireEvent.click(screen.getByRole("button", { name: "4:00 uur indienen" }));
    expect(await screen.findByText("Uren ingediend")).toBeInTheDocument();
    expect(state.inserts).toHaveLength(1);
    expect(state.inserts[0]).toMatchObject({ medewerker_id: "ploeglid-2", project_id: "project-a", uren: 4 });
  });

  it("weigert meer dan het dagmaximum en slaat niets op", async () => {
    state.ploeglid = true;
    toon([boeking("project-b", "ingediend")]);
    fireEvent.click(screen.getByRole("button", { name: "15 minuten meer" }));
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Uitloop" } });
    fireEvent.click(screen.getByRole("button", { name: "4:15 uur indienen" }));
    await Promise.resolve();
    expect(state.inserts).toHaveLength(0);
    expect(state.updates).toHaveLength(0);
    expect(screen.queryByText("Uren ingediend")).toBeNull();
  });

  it("zegt bij een volle dag dat indienen niet kan, zonder een overurenmelding te beloven", () => {
    toon([{ ...boeking("project-a", "ingediend"), uren: 8 }]);
    fireEvent.click(screen.getByRole("button", { name: "15 minuten meer" }));
    expect(screen.getByRole("status")).toHaveTextContent("Deze dag is vol: de geplande uren zijn al ingediend.");
    expect(screen.getByRole("status")).toHaveTextContent("vraag je planner dan om de planning aan te passen");
    expect(screen.queryByText(/overurenmelding/)).toBeNull();
    expect(state.inserts).toHaveLength(0);
  });

  it("toont de overurenhint alleen als er nog ruimte is", () => {
    toon([boeking("project-a", "ingediend")]);
    fireEvent.click(screen.getByRole("button", { name: "15 minuten meer" }));
    expect(screen.getByText(/De rest gaat als aparte overurenmelding naar je planner/)).toBeInTheDocument();
    expect(screen.queryByText(/Deze dag is vol/)).toBeNull();
  });
});
