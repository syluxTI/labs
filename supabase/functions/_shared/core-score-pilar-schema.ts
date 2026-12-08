/**
 * Zod schema for `core-score-pilar`'s structured output.
 *
 * One schema factory per pilar. `subcriterio` is an enum constrained to
 * that pilar's 5 canonical values (CORE_Ref_Calculo §A2), so the agent
 * literally can't assign a wrong subcritério via the tool call.
 */

import { z } from "https://esm.sh/zod@3.25.76";
// SUBCRITERIOS_BY_PILAR inlined — Deno can't reach @/ paths. Keep in
// sync with src/lib/core-methodology.ts and the Deno mirror in
// supabase/functions/_shared/core-consultores/index.ts.
export type SubcriterioPilar = "receita" | "operacao" | "pessoas" | "gestao" | "financeiro";
export const SUBCRITERIOS_BY_PILAR: Record<SubcriterioPilar, readonly string[]> = {
  receita: ["previsibilidade", "conversao", "canal", "ticket", "expansao"],
  operacao: ["padronizacao", "eficiencia", "qualidade", "capacidade", "gargalos"],
  pessoas: ["lideranca", "clareza", "cultura", "produtividade", "retencao"],
  gestao: ["kpis", "rotina", "decisao", "accountability", "estrategia"],
  financeiro: ["margem", "caixa", "precificacao", "separacao", "leitura"],
};

export interface BuildScorePilarSchemaOptions {
  /** Restrict the schema to the leader_contact ids in the current cycle.
   * When omitted, respondent_id is any string (uuid format hint). */
  validLeaderIds?: readonly string[];
}

/** Build the Zod schema for one pilar's scoring output. */
export function buildScorePilarSchema(
  pilar: SubcriterioPilar,
  opts: BuildScorePilarSchemaOptions = {},
) {
  const subs = SUBCRITERIOS_BY_PILAR[pilar];
  // z.enum needs a non-empty tuple — every pilar has 5, but TS narrows
  // it as readonly string[]. Cast to mutable tuple for z.enum.
  const subsEnum = z.enum(subs as readonly [string, ...string[]]);

  const respondentIdSchema = opts.validLeaderIds && opts.validLeaderIds.length > 0
    ? z
        .enum(opts.validLeaderIds as readonly [string, ...string[]])
        .nullable()
    : z.string().uuid().nullable();

  return z
    .object({
      scores: z.array(
        z
          .object({
            subcriterio: subsEnum,
            respondent_kind: z.enum(["dono", "leader"]),
            respondent_id: respondentIdSchema,
            nota: z.number().int().min(1).max(5),
            rationale: z.string(),
            confidence: z.enum(["high", "medium", "low"]),
          })
          .strict(),
      ),
    })
    .strict();
}

/** Static type for the React side. Subcritério is the union of all five
 * pilares' subcritérios since the UI doesn't always know which pilar
 * produced a row. Restrict via runtime narrowing where needed. */
export type ScorePilarOutput = {
  scores: Array<{
    subcriterio: string;
    respondent_kind: "dono" | "leader";
    respondent_id: string | null;
    nota: number;
    rationale: string;
    confidence: "high" | "medium" | "low";
  }>;
};
