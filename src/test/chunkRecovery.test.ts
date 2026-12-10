import { describe, expect, it, vi, beforeEach } from "vitest";
import {
  formatErrorSummary,
  isChunkLoadError,
  tryAutoRecoverChunkError,
} from "@/lib/chunkRecovery";

describe("chunkRecovery", () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it("herkent dynamische import- en chunkfouten in alle browsers", () => {
    expect(isChunkLoadError(new TypeError("Failed to fetch dynamically imported module: /assets/Planning-abc.js"))).toBe(true);
    expect(isChunkLoadError(new Error("Importing a module script failed."))).toBe(true);
    expect(isChunkLoadError(new Error("error loading dynamically imported module"))).toBe(true);
    expect(isChunkLoadError(Object.assign(new Error("Loading chunk 12 failed"), { name: "ChunkLoadError" }))).toBe(true);
  });

  it("herkent gewone runtimefouten niet als chunkfout", () => {
    expect(isChunkLoadError(new TypeError("Cannot read properties of undefined"))).toBe(false);
    expect(isChunkLoadError(null)).toBe(false);
  });

  it("herstelt hooguit één keer binnen 30 seconden om herlaad-loops te voorkomen", () => {
    const reload = vi.fn();
    const err = new TypeError("Failed to fetch dynamically imported module");

    expect(tryAutoRecoverChunkError(err, 1_000_000, reload)).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);

    // Tweede poging binnen 30s wordt tegengehouden
    expect(tryAutoRecoverChunkError(err, 1_010_000, reload)).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);

    // Na 30s mag het weer
    expect(tryAutoRecoverChunkError(err, 1_035_000, reload)).toBe(true);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it("kort lange foutmeldingen netjes in voor de foutmelding onderaan", () => {
    const summary = formatErrorSummary(new TypeError("a".repeat(200)));
    expect(summary.startsWith("TypeError: ")).toBe(true);
    expect(summary.length).toBeLessThanOrEqual(140);
  });
});