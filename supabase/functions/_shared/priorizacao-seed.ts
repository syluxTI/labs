/**
 * Semeia o documento-gate `mapa_decisao` (a "Decisão estratégica" da
 * Priorização) a partir do relatório que a IA já gera
 * (`mapa_decisao_report`) — o consultor revisa, ajusta e assina em vez de
 * redigir do zero. Mesmo contrato do Diagnóstico Estrutural
 * (`diagnostico-seed.ts`): IA grava `status:"approved"`; save humano
 * (draft/review/signed) trava a IA; `signed` nunca é tocado.
 *
 * Os tipos locais espelham `DecisionContent` de
 * `src/pages/core/engagements/fase3/PriorizacaoPage.tsx` — manter em sincronia.
 *
 * Defensivo por necessidade: generate-core-mapa-decisao não valida o JSON da
 * IA com zod, então todo acesso aqui tolera campo ausente/malformado.
 */

export type SeedPilar = "gestao" | "pessoas" | "operacao" | "receita";

export interface MapaDecisaoSeedContent {
  pilar_principal: SeedPilar | null;
  pilar_secundario: SeedPilar | null;
  justificativa: string;
  riscos: string;
  proximos_passos: string;
  /** Ids de participantes não existem no relatório — fica para o consultor. */
  ownership: Array<{ pilar: SeedPilar; participant_id: string | null }>;
  // ── Procedência (o editor descarta ao salvar) ──
  generated_at: string;
  seeded_from: "mapa_decisao_report";
  model: string;
}

const PILARES: SeedPilar[] = ["gestao", "pessoas", "operacao", "receita"];

function coercePilar(p: unknown): SeedPilar | null {
  return typeof p === "string" && (PILARES as string[]).includes(p)
    ? (p as SeedPilar)
    : null;
}

function texto(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

function lista(v: unknown): string[] {
  return Array.isArray(v)
    ? v.filter((i): i is string => typeof i === "string" && i.trim() !== "")
    : [];
}

export function buildMapaDecisaoSeed(opts: {
  /** `report` cru do wrapper de mapa_decisao_report (sem validação upstream). */
  report: unknown;
  model: string;
  now?: Date;
}): MapaDecisaoSeedContent {
  const r = (opts.report ?? {}) as {
    contexto?: unknown;
    decisao?: {
      pilar_principal?: unknown;
      pilar_secundario?: unknown;
      justificativa?: unknown;
      riscos?: unknown;
      proximos_30_dias?: unknown;
    };
  };
  const d = r.decisao ?? {};

  const contexto = texto(r.contexto);
  const justificativaBase = texto(d.justificativa);
  const justificativa = [contexto, justificativaBase]
    .filter(Boolean)
    .join("\n\n");

  return {
    pilar_principal: coercePilar(d.pilar_principal),
    pilar_secundario: coercePilar(d.pilar_secundario),
    justificativa,
    riscos: lista(d.riscos).map((x) => `- ${x}`).join("\n"),
    proximos_passos: lista(d.proximos_30_dias).map((x) => `- ${x}`).join("\n"),
    ownership: [],
    generated_at: (opts.now ?? new Date()).toISOString(),
    seeded_from: "mapa_decisao_report",
    model: opts.model,
  };
}

/** O artifact atual é seed da IA (re-semeável, e fora das fontes do prompt)? */
export function isMapaAiSeed(
  artifact: { status?: string | null; content?: unknown } | null | undefined,
): boolean {
  if (!artifact || artifact.status !== "approved") return false;
  const c = artifact.content as { seeded_from?: string } | null | undefined;
  return c?.seeded_from === "mapa_decisao_report";
}
