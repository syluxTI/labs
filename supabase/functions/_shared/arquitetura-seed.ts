/**
 * Seeds da Fase 4 (Arquitetura): a IA preenche os documentos editáveis a
 * partir dos relatórios que ela mesma gera — o consultor revisa e aprova.
 *
 * Mesmo contrato das fases 2–3 (diagnostico-seed / priorizacao-seed):
 *   - seed grava `status:"approved"` (marca da IA); save humano
 *     (draft/review/signed) trava a IA para sempre;
 *   - NUNCA `signed`: o trigger `advance_from_artifact` avançaria a fase
 *     sozinho — aqui isso vale dobrado, porque o Plano de 16 Semanas É o
 *     gate da fase;
 *   - ids determinísticos (`seed-*`): regerar substitui em vez de duplicar;
 *   - anti-eco via `isArquiteturaSeed` — seed não volta como
 *     "rascunho do consultor" nas fontes do prompt.
 *
 * Os tipos locais ESPELHAM as interfaces do editor em
 * `src/pages/core/engagements/fase4/ArquiteturaPage.tsx` — mudanças de shape
 * lá precisam refletir aqui. Defensivo: os geradores não validam o JSON da
 * IA com zod, então todo acesso tolera campo ausente/malformado.
 *
 * Blueprint foi removido do produto (set/2026): KPIs saem do deck do
 * Diagnóstico (única fonte IA com nome+baseline+meta) e a RACI nasce dos
 * KRs do OKR.
 */

export type SeedPilar = "gestao" | "pessoas" | "operacao" | "receita";
const PILARES: SeedPilar[] = ["gestao", "pessoas", "operacao", "receita"];

function coercePilar(p: unknown, fallback: SeedPilar): SeedPilar {
  return typeof p === "string" && (PILARES as string[]).includes(p)
    ? (p as SeedPilar)
    : fallback;
}

function texto(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

interface Procedencia {
  generated_at: string;
  seeded_from: string;
  model: string;
}

function procedencia(seededFrom: string, model: string, now?: Date): Procedencia {
  return {
    generated_at: (now ?? new Date()).toISOString(),
    seeded_from: seededFrom,
    model,
  };
}

// ── OKR ───────────────────────────────────────────────────────────────

export interface OkrSeedContent extends Procedencia {
  pilar: SeedPilar;
  objetivo: string;
  krs: Array<{
    id: string;
    text: string;
    baseline: string;
    target: string;
    deadline: string;
  }>;
}

export function buildOkrSeed(opts: {
  report: unknown;
  pilar: SeedPilar;
  model: string;
  now?: Date;
}): OkrSeedContent {
  const r = (opts.report ?? {}) as {
    objetivo?: { declaracao?: unknown };
    key_results?: Array<{
      numero?: unknown;
      declaracao?: unknown;
      baseline?: unknown;
      alvo?: unknown;
      prazo?: unknown;
    }>;
  };
  const krs = (r.key_results ?? [])
    .map((k, i) => ({
      id: `seed-kr-${typeof k.numero === "number" ? k.numero : i + 1}`,
      text: texto(k.declaracao),
      baseline: texto(k.baseline),
      target: texto(k.alvo),
      deadline: texto(k.prazo),
    }))
    .filter((k) => k.text !== "");
  return {
    pilar: opts.pilar,
    objetivo: texto(r.objetivo?.declaracao),
    krs,
    ...procedencia("okr_report", opts.model, opts.now),
  };
}

// ── KPIs (fonte: deck do Diagnóstico + amarração do OKR) ──────────────

export interface KpisSeedContent extends Procedencia {
  pilar: SeedPilar;
  kpis: Array<{
    id: string;
    name: string;
    definition: string;
    formula: string;
    frequency: "diaria" | "semanal" | "quinzenal" | "mensal";
    source: string;
    owner: string;
    baseline: string;
    target: string;
    unit: string;
  }>;
}

/**
 * KPIs do pilar a partir do deck do Diagnóstico
 * (`DiagnosticoEstruturalReport.okr.objetivos[].kpis[]` — nome, valor_atual e
 * meta), complementados pelo `OKRReport.key_results[].kpi` quando o nome
 * casar. Máximo 5 (limite do editor).
 */
export function buildKpisSeed(opts: {
  diagnosticoReport: unknown;
  okrReport: unknown | null;
  pilar: SeedPilar;
  model: string;
  now?: Date;
}): KpisSeedContent {
  const d = (opts.diagnosticoReport ?? {}) as {
    okr?: {
      objetivos?: Array<{
        pilar?: unknown;
        objetivo?: unknown;
        kpis?: Array<{ nome?: unknown; valor_atual?: unknown; meta?: unknown }>;
      }>;
    };
  };
  const okrR = (opts.okrReport ?? {}) as {
    key_results?: Array<{ kpi?: unknown; baseline?: unknown; alvo?: unknown }>;
  };
  const doPilar = (d.okr?.objetivos ?? []).filter(
    (o) => coercePilar(o.pilar, opts.pilar) === opts.pilar,
  );
  const vistos = new Set<string>();
  const kpis: KpisSeedContent["kpis"] = [];
  for (const o of doPilar) {
    for (const k of o.kpis ?? []) {
      const name = texto(k.nome);
      if (!name || vistos.has(name.toLowerCase())) continue;
      vistos.add(name.toLowerCase());
      // Amarração com o OKR: KR que aponta este KPI pode trazer baseline/meta
      // mais frescos que o deck.
      const kr = (okrR.key_results ?? []).find(
        (x) => texto(x.kpi).toLowerCase() === name.toLowerCase(),
      );
      kpis.push({
        id: `seed-kpi-${kpis.length}`,
        name,
        definition: texto(o.objetivo)
          ? `Acompanha o objetivo: ${texto(o.objetivo)}`
          : "",
        formula: "",
        frequency: "quinzenal",
        source: "",
        owner: "",
        baseline: texto(kr?.baseline) || texto(k.valor_atual),
        target: texto(kr?.alvo) || texto(k.meta),
        unit: "",
      });
      if (kpis.length >= 5) break;
    }
    if (kpis.length >= 5) break;
  }
  return {
    pilar: opts.pilar,
    kpis,
    ...procedencia("okr_report", opts.model, opts.now),
  };
}

// ── RACI (fonte: KRs do OKR) ──────────────────────────────────────────

export interface RaciSeedContent extends Procedencia {
  pilar: SeedPilar;
  rows: Array<{
    id: string;
    activity: string;
    /** Pessoas são decisão do consultor — a IA não conhece participant_ids. */
    assignments: Record<string, never>;
  }>;
}

export function buildRaciSeed(opts: {
  okrReport: unknown;
  pilar: SeedPilar;
  model: string;
  now?: Date;
}): RaciSeedContent {
  const r = (opts.okrReport ?? {}) as {
    key_results?: Array<{ numero?: unknown; declaracao?: unknown }>;
  };
  const rows = (r.key_results ?? [])
    .map((k, i) => ({
      id: `seed-raci-${typeof k.numero === "number" ? k.numero : i + 1}`,
      activity: texto(k.declaracao),
      assignments: {} as Record<string, never>,
    }))
    .filter((row) => row.activity !== "");
  return {
    pilar: opts.pilar,
    rows,
    ...procedencia("okr_report", opts.model, opts.now),
  };
}

// ── Plano de 16 Semanas ───────────────────────────────────────────────

/** O editor DESCARTA content com weeks.length !== 16 — sempre 16 aqui. */
export const PLANO_SEED_WEEKS = 16;

export interface PlanoSeedContent extends Procedencia {
  pilar: SeedPilar;
  weeks: Array<{
    week: number;
    actions: Array<{ id: string; text: string; owner: string; done: boolean }>;
  }>;
}

export function buildPlanoSeed(opts: {
  report: unknown;
  pilar: SeedPilar;
  /** nome (lowercase/trim) → user_id dos participantes do pilar. */
  ownersPorNome: Record<string, string>;
  model: string;
  now?: Date;
}): PlanoSeedContent {
  const r = (opts.report ?? {}) as {
    fases?: Array<{
      semanas?: Array<{
        numero?: unknown;
        acoes?: Array<{ texto?: unknown; dono?: unknown; entregavel?: unknown }>;
      }>;
    }>;
  };
  const weeks = Array.from({ length: PLANO_SEED_WEEKS }, (_, i) => ({
    week: i + 1,
    actions: [] as PlanoSeedContent["weeks"][number]["actions"],
  }));
  for (const fase of r.fases ?? []) {
    for (const semana of fase.semanas ?? []) {
      const n = typeof semana.numero === "number" ? semana.numero : NaN;
      if (!Number.isInteger(n) || n < 1 || n > PLANO_SEED_WEEKS) continue;
      const alvo = weeks[n - 1];
      for (const acao of semana.acoes ?? []) {
        const base = texto(acao.texto);
        if (!base) continue;
        const entregavel = texto(acao.entregavel);
        const donoNome = texto(acao.dono).toLowerCase();
        alvo.actions.push({
          id: `seed-acao-${n}-${alvo.actions.length}`,
          text: entregavel ? `${base} — entregável: ${entregavel}` : base,
          owner: opts.ownersPorNome[donoNome] ?? "",
          done: false,
        });
      }
    }
  }
  return {
    pilar: opts.pilar,
    weeks,
    ...procedencia("plano_16_semanas_report", opts.model, opts.now),
  };
}

// ── Contrato "trabalho humano manda" ──────────────────────────────────

export function isArquiteturaSeed(
  artifact: { status?: string | null; content?: unknown } | null | undefined,
): boolean {
  if (!artifact || artifact.status !== "approved") return false;
  const c = artifact.content as { seeded_from?: string } | null | undefined;
  return typeof c?.seeded_from === "string" && c.seeded_from !== "";
}
