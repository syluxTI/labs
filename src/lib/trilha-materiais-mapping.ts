// Pure mapping logic that associates a downloaded course ebook (PDF) with the
// correct Trilhas class. The reference is the AlpaClass content already synced
// into vanguard.trilha_modulos (title = "Content | Module"); since those rows
// carry no alpaclass_* ids, association is by MODULE TITLE.
//
// This is extracted from scripts/import-alpaclass-materials.ts so the resolution
// rules can be unit-tested (the script itself does the I/O — reading files,
// querying the DB, uploading to storage).

/** Accent-insensitive, lowercase, whitespace-collapsed normalization. */
export const normalize = (s: string): string =>
  (s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

/** First integer found (e.g. "Aula 03" -> 3, "01 Ebook" -> 1, "Módulo 7" -> 7). */
export function extractNumber(s: string): number | null {
  const m = normalize(s).match(/(?:aula|modulo)?\s*0*(\d+)/);
  return m ? parseInt(m[1], 10) : null;
}

/** URL/storage-safe slug from a display title, capped at 80 chars. */
export function slugify(s: string): string {
  return normalize(s).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
}

export type Level = "moduleNum" | "fixed";

export interface CourseRule {
  /** matched (via `includes`) against the normalized top-level folder name */
  key: string;
  /** module-title prefix (moduleNum) / display label */
  label: string;
  level: Level;
  /** for level "fixed": the exact normalized module title */
  fixedTitleNorm?: string;
  /** builds the material's display title from its number */
  materialTitle: (n: number) => string;
}

// Ordered — the first rule whose `key` appears in the folder name wins.
export const COURSE_RULES: CourseRule[] = [
  { key: "financ", label: "Finanças", level: "moduleNum",
    materialTitle: (n) => (n === 1 ? "Ebook — Introdução à Gestão Financeira" : `Ebook Finanças — Módulo ${n}`) },
  { key: "marketing", label: "Marketing Digital", level: "moduleNum",
    materialTitle: (n) => `E-book Marketing Digital — Módulo ${n}` },
  { key: "vendas", label: "Vendas", level: "moduleNum",
    materialTitle: (n) => `Ebook Vendas — Módulo ${n}` },
  { key: "cultura", label: "Cultura e Liderança", level: "moduleNum",
    materialTitle: (n) => `Ebook Cultura e Liderança — Módulo ${n}` },
  { key: "lideranca", label: "Cultura e Liderança", level: "moduleNum",
    materialTitle: (n) => `Ebook Cultura e Liderança — Módulo ${n}` },
  { key: "gestao empresarial", label: "Gestão Empresarial", level: "fixed",
    fixedTitleNorm: "gestao empresarial | aulas",
    materialTitle: (n) => `Ebook Gestão Empresarial — Aula ${n}` },
  { key: "planejamento", label: "Planejamento Estratégico", level: "fixed",
    fixedTitleNorm: "planejamento estrategico",
    materialTitle: (n) => `Ebook Planejamento Estratégico — Aula ${n}` },
];

// Top-level folders to ignore entirely (duplicates / non-course groupings).
export const SKIP_FOLDER_KEYWORDS = ["vanguard i.e"];

/** The folder context of a local PDF, enough to resolve its class. */
export interface PdfDescriptor {
  topFolder: string;
  subFolder: string;
  fileName: string;
}

export type ResolveStatus = "ok" | "skip" | "unmatched";

export interface MaterialTarget {
  status: ResolveStatus;
  /** the exact module title (from `moduleTitles`) this PDF belongs to */
  moduleTitle?: string;
  /** display title for the material row */
  materialTitle?: string;
  /** sort order (the module/aula number) */
  sortOrder?: number;
  /** why it was skipped/unmatched */
  reason?: string;
}

/**
 * Resolve which class a PDF belongs to, given the list of existing module
 * titles (from vanguard.trilha_modulos). Pure — no I/O.
 */
export function resolveMaterialTarget(pdf: PdfDescriptor, moduleTitles: string[]): MaterialTarget {
  const topNorm = normalize(pdf.topFolder);

  if (SKIP_FOLDER_KEYWORDS.some((k) => topNorm.includes(k))) {
    return { status: "skip", reason: "duplicate / non-course folder" };
  }

  const rule = COURSE_RULES.find((r) => topNorm.includes(r.key));
  if (!rule) return { status: "unmatched", reason: `no course rule for folder "${pdf.topFolder}"` };

  // Number: from the sub-folder for module courses, from the filename for fixed (Aula N).
  const num = rule.level === "moduleNum" ? extractNumber(pdf.subFolder) : extractNumber(pdf.fileName);
  if (num == null) return { status: "unmatched", reason: "could not read module/aula number" };

  let moduleTitle: string | undefined;
  if (rule.level === "fixed") {
    moduleTitle = moduleTitles.find((t) => normalize(t) === rule.fixedTitleNorm);
  } else {
    const re = new RegExp(`^${normalize(rule.label)} \\| modulo ${num}\\b`);
    moduleTitle = moduleTitles.find((t) => re.test(normalize(t)));
  }
  if (!moduleTitle) return { status: "unmatched", reason: `no trilha_modulo title for ${rule.label} #${num}` };

  return { status: "ok", moduleTitle, materialTitle: rule.materialTitle(num), sortOrder: num };
}
