import { describe, it, expect } from "vitest";
import {
  normalize,
  extractNumber,
  slugify,
  resolveMaterialTarget,
  type PdfDescriptor,
} from "@/lib/trilha-materiais-mapping";

// A realistic slice of the synced vanguard.trilha_modulos titles (prod).
const MODULE_TITLES = [
  "BRL Onboarding",
  "Finanças | Módulo 1 — Fundamentos",
  "Finanças | Módulo 2 — Rotina Financeira",
  "Marketing Digital | Módulo 1 — Fundamentos",
  "Marketing Digital | Módulo 3 — Vendas na Prática",
  "Marketing Digital | Módulo 7 — Ferramentas",
  "Vendas | Módulo 1 — Tecnologia e Vendas",
  "Cultura e Liderança | Módulo 1 — Cultura Organizacional",
  "Cultura e Liderança | Módulo 2 — Liderança",
  "Cultura e Liderança | Módulo 3 — Inovação",
  "Gestão Empresarial | Aulas",
  "Planejamento Estratégico",
];

// Helper mirroring the real folder layout.
const pdf = (topFolder: string, subFolder: string, fileName: string): PdfDescriptor => ({
  topFolder,
  subFolder,
  fileName,
});

describe("normalize", () => {
  it("strips accents, lowercases, and collapses whitespace", () => {
    expect(normalize("Módulo 2_  Marketing Digital")).toBe("modulo 2_ marketing digital");
    expect(normalize("Gestão Empresarial | Aulas")).toBe("gestao empresarial | aulas");
    expect(normalize("  Planejamento   Estratégico ")).toBe("planejamento estrategico");
  });

  it("is null-safe", () => {
    expect(normalize(undefined as unknown as string)).toBe("");
  });
});

describe("extractNumber", () => {
  it("reads the first integer, ignoring leading zeros and the aula/modulo prefix", () => {
    expect(extractNumber("Aula 03")).toBe(3);
    expect(extractNumber("01 Ebook - Gestão Empresarial")).toBe(1);
    expect(extractNumber("Marketing Digital _ Módulo 7")).toBe(7);
    expect(extractNumber("Ebook - Gestão Empresarial -Aula 03")).toBe(3);
  });

  it("returns null when there is no number", () => {
    expect(extractNumber("Aulas")).toBeNull();
    expect(extractNumber("Encontros")).toBeNull();
  });
});

describe("slugify", () => {
  it("produces a url-safe slug from a display title", () => {
    expect(slugify("E-book Marketing Digital — Módulo 3")).toBe("e-book-marketing-digital-modulo-3");
    expect(slugify("Ebook — Introdução à Gestão Financeira")).toBe("ebook-introducao-a-gestao-financeira");
  });

  it("caps length at 80 chars", () => {
    expect(slugify("a".repeat(200)).length).toBe(80);
  });
});

describe("resolveMaterialTarget", () => {
  it("maps a module-numbered ebook to '<Course> | Módulo N' by the SUB-FOLDER number", () => {
    const r = resolveMaterialTarget(
      pdf("Módulo 2_  Marketing Digital", "Marketing Digital _ Módulo 3", "E-book Vanguard - Marketing - Módulo 3.pdf"),
      MODULE_TITLES,
    );
    expect(r.status).toBe("ok");
    expect(r.moduleTitle).toBe("Marketing Digital | Módulo 3 — Vendas na Prática");
    expect(r.materialTitle).toBe("E-book Marketing Digital — Módulo 3");
    expect(r.sortOrder).toBe(3);
  });

  it("uses the special Finanças Módulo 1 title", () => {
    const r = resolveMaterialTarget(
      pdf("Módulo 1_ Finanças", "Finanças _ Módulo 1", "Ebook Introdução à Gestão Financeira Módulo1.pdf"),
      MODULE_TITLES,
    );
    expect(r.status).toBe("ok");
    expect(r.moduleTitle).toBe("Finanças | Módulo 1 — Fundamentos");
    expect(r.materialTitle).toBe("Ebook — Introdução à Gestão Financeira");
  });

  it("maps Cultura e Liderança by module number", () => {
    const r = resolveMaterialTarget(
      pdf("Módulo 4_ Cultura e Liderança", "Cultura e Liderança _ Módulo 2", "Ebook - Cultura Liderança - Lilian Cruz 02.pdf"),
      MODULE_TITLES,
    );
    expect(r.status).toBe("ok");
    expect(r.moduleTitle).toBe("Cultura e Liderança | Módulo 2 — Liderança");
    expect(r.sortOrder).toBe(2);
  });

  it("maps a fixed (Aula N) ebook to its single module, numbering from the FILENAME", () => {
    const r = resolveMaterialTarget(
      pdf("Modulo 5_ Gestão Empresarial", "Aulas", "Ebook - Gestão Empresarial - Aula 2.pdf"),
      MODULE_TITLES,
    );
    expect(r.status).toBe("ok");
    expect(r.moduleTitle).toBe("Gestão Empresarial | Aulas");
    expect(r.materialTitle).toBe("Ebook Gestão Empresarial — Aula 2");
    expect(r.sortOrder).toBe(2);
  });

  it("maps Planejamento (single module, no sub-header) by filename number", () => {
    const r = resolveMaterialTarget(
      pdf("Modulo 6_ Planejamento Estratégico", "Aulas", "Ebook - Planejamento Estrátegico - Aula 7.pdf"),
      MODULE_TITLES,
    );
    expect(r.status).toBe("ok");
    expect(r.moduleTitle).toBe("Planejamento Estratégico");
    expect(r.sortOrder).toBe(7);
  });

  it("takes the module number from the sub-folder, NOT the filename, for module courses", () => {
    // filename says 'Módulo 5' but the sub-folder (authoritative) says 1
    const r = resolveMaterialTarget(
      pdf("Módulo 2_  Marketing Digital", "Marketing Digital _ Módulo 1", "E-book - Marketing - Módulo 5.pdf"),
      MODULE_TITLES,
    );
    expect(r.moduleTitle).toBe("Marketing Digital | Módulo 1 — Fundamentos");
    expect(r.sortOrder).toBe(1);
  });

  it("skips the duplicate/non-course folder", () => {
    const r = resolveMaterialTarget(
      pdf("Vanguard I.E", "1. Finanças", "Ebook Introdução à Gestão Financeira Módulo1.pdf"),
      MODULE_TITLES,
    );
    expect(r.status).toBe("skip");
  });

  it("is unmatched when the folder maps to no course rule", () => {
    const r = resolveMaterialTarget(pdf("Algum Curso Novo", "Módulo 1", "x.pdf"), MODULE_TITLES);
    expect(r.status).toBe("unmatched");
    expect(r.reason).toMatch(/no course rule/);
  });

  it("is unmatched when the course exists but the numbered module isn't synced", () => {
    // Marketing Módulo 6 is not present in MODULE_TITLES
    const r = resolveMaterialTarget(
      pdf("Módulo 2_  Marketing Digital", "Marketing Digital _ Módulo 6", "E-book - Marketing - Módulo 6.pdf"),
      MODULE_TITLES,
    );
    expect(r.status).toBe("unmatched");
    expect(r.reason).toMatch(/no trilha_modulo title for Marketing Digital #6/);
  });

  it("does not confuse Módulo 1 with Módulo 10 (word boundary)", () => {
    const r = resolveMaterialTarget(
      pdf("Módulo 1_ Finanças", "Finanças _ Módulo 1", "x.pdf"),
      ["Finanças | Módulo 10 — Extra", "Finanças | Módulo 1 — Fundamentos"],
    );
    expect(r.moduleTitle).toBe("Finanças | Módulo 1 — Fundamentos");
  });

  it("is unmatched when a module course has no readable number", () => {
    const r = resolveMaterialTarget(pdf("Módulo 1_ Finanças", "Sem numero", "x.pdf"), MODULE_TITLES);
    expect(r.status).toBe("unmatched");
    expect(r.reason).toMatch(/number/);
  });
});
