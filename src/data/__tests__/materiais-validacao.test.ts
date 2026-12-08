import { describe, it, expect } from "vitest";
import { getMateriaisPorPilar, materiaisPorPilar } from "../materiais-validacao";

describe("getMateriaisPorPilar — pilar resolution", () => {
  it("returns the materials configured for a known pilar", () => {
    // We assert against the underlying data so changes to the count
    // surface here rather than getting baked into a stale literal.
    expect(getMateriaisPorPilar("compliance")).toBe(materiaisPorPilar.compliance);
    expect(getMateriaisPorPilar("compliance").length).toBe(
      materiaisPorPilar.compliance.length,
    );
  });

  it("returns empty array for pilars not configured", () => {
    expect(getMateriaisPorPilar("pessoas")).toEqual([]);
    expect(getMateriaisPorPilar("vendas")).toEqual([]);
    expect(getMateriaisPorPilar("processos")).toEqual([]);
  });

  it("returns empty array for unknown pilar (defensive default)", () => {
    expect(getMateriaisPorPilar("unknown")).toEqual([]);
    expect(getMateriaisPorPilar("")).toEqual([]);
  });
});

/* ─── Material content integrity per pilar ─────────────────────────── */
/* Replaces the previous structure-only "returns N items" tests with
   content-shape validation that would fail if a material were added
   with a missing field, blank label, or duplicate id. */

describe.each(Object.entries(materiaisPorPilar))(
  "materiaisPorPilar[%s] — content integrity",
  (_pilar, materials) => {
    it("every material has a non-empty id, categoria, and nome", () => {
      for (const m of materials) {
        expect(m.id, `material id must be set (${m.nome})`).toMatch(/.+/);
        expect(m.categoria, `material categoria must be set (${m.id})`).toMatch(/.+/);
        expect(m.nome, `material nome must be set (${m.id})`).toMatch(/.+/);
      }
    });

    it("material IDs are unique within the pilar", () => {
      const ids = materials.map((m) => m.id);
      expect(new Set(ids).size).toBe(ids.length);
    });

    it("obrigatorio is a boolean on every material", () => {
      for (const m of materials) {
        expect(typeof m.obrigatorio).toBe("boolean");
      }
    });

    it("ids are kebab-case slugs (no spaces, no uppercase)", () => {
      // Stable URL-safe slugs are required for the metadata-keyed status map.
      for (const m of materials) {
        expect(m.id, `material id must be a kebab-case slug`).toMatch(
          /^[a-z0-9]+(-[a-z0-9]+)*$/,
        );
      }
    });
  },
);
