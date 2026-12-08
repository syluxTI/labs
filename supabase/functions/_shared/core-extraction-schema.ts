/**
 * Source-of-truth Zod schemas for the AI interview extraction.
 *
 * Two responsibilities in one place:
 *   1. Runtime: `buildExtractionSchema(roteiro, opts)` builds a Zod schema
 *      that matches exactly the questions + subcritérios of the roteiro.
 *      Edge functions pipe this through `zod-to-json-schema` to produce
 *      the Anthropic tool's `input_schema`, so the model literally can't
 *      return block_ids/question_ids/subcritérios outside the contract.
 *   2. Static types: `ExtractionShape` is `z.infer<>` of the maximal
 *      schema (all blocks, all fields optional) — the React UI and the
 *      stored JSONB both type against this.
 *
 * NOTE: the actual roteiro data lives in
 *   - src/data/core/entrevista-dono-roteiro.ts
 *   - src/data/core/entrevista-lider-roteiro.ts
 * and is mirrored Deno-side in
 *   - supabase/functions/core-extract-interview/prompts.ts
 * This file only exports the *schema builders*; it doesn't import the
 * roteiro itself, so the same logic can be reused with the Deno copy.
 */

import { z } from "https://esm.sh/zod@3.25.76";
// LeaderCargo type inlined — Deno can't reach @/ paths.
export type LeaderCargo = "receita" | "operacao" | "financeiro" | "pessoas" | "gestao";

// ──────────────────────────── Roteiro shape (input) ────────────────────────────

/** Minimum shape the builder needs. Both src/data and the Deno mirror
 * already match this — the builder is purely structural. */
export interface RoteiroQuestionLike {
  id: string;
  text: string;
  subcriterios?: readonly string[];
}

export interface RoteiroBlockLike {
  id: string;
  number: number;
  title: string;
  /** Leader-cargo filter (universal blocks omit this). */
  pilares?: readonly LeaderCargo[];
  universal?: boolean;
  questions: readonly RoteiroQuestionLike[];
}

export interface RoteiroDefLike {
  intent: string;
  blocks: readonly RoteiroBlockLike[];
  summaryKeys: readonly string[];
  summaryGuide: string;
}

// ──────────────────────────── Schema builders ────────────────────────────

/** Build a Zod schema for ONE block. Layout matches what the rest of the
 * pipeline already expects:
 *   {
 *     answers: { <question_id>: "the answer string", ... },
 *     subcriterio_assignments: {
 *       <question_id>: { <subcriterio>: "evidence excerpt", ... },
 *       ...
 *     },
 *     inconsistencies: [...],
 *     notes: "..."
 *   }
 * `answers` keys are exactly the block's question_ids; each value is a
 * REQUIRED string — o modelo é forçado (strict tool use) a considerar cada
 * pergunta em vez de pular slots em silêncio. Perguntas realmente não
 * cobertas pelo transcript recebem o sentinela "não abordado na entrevista"
 * (instruído no prompt). `subcriterio_assignments` only includes
 * question_ids that have annotated subcritérios; the inner object's keys
 * are restricted to that question's allowed subcritérios.
 *
 * NADA aqui é `.optional()` nem `.nullable()`: o strict tool use limita o
 * schema a 24 parâmetros opcionais e a 16 parâmetros com union/nullable
 * (o roteiro do dono teria 157 e 80, respectivamente). Campos que podem
 * legitimamente ficar vazios são strings required com a convenção de
 * STRING VAZIA "" para "ausente" (instruída no prompt). Os "" são
 * removidos antes de persistir (stripNulls no core-extract-interview),
 * então o JSONB gravado mantém o shape antigo (só strings com conteúdo). */
function blockSchema(b: RoteiroBlockLike) {
  const answersShape: Record<string, z.ZodString> = {};
  const assignmentsShape: Record<string, z.ZodObject<z.ZodRawShape, "strict">> = {};

  for (const q of b.questions) {
    answersShape[q.id] = z.string();
    if ((q.subcriterios?.length ?? 0) > 0) {
      const innerShape: Record<string, z.ZodString> = {};
      for (const s of q.subcriterios!) {
        innerShape[s] = z.string();
      }
      assignmentsShape[q.id] = z.object(innerShape).strict();
    }
  }

  const baseShape: z.ZodRawShape = {
    answers: z.object(answersShape).strict(),
    inconsistencies: z.array(z.string()),
    notes: z.string(),
  };
  // Only expose subcriterio_assignments when at least one question in
  // the block has annotated subcritérios. Otherwise the key is rejected
  // (strict mode at the block level → additionalProperties: false).
  if (Object.keys(assignmentsShape).length > 0) {
    baseShape.subcriterio_assignments = z
      .object(assignmentsShape)
      .strict();
  }

  // Bloco obrigatório: com strict tool use, cada bloco do roteiro precisa
  // vir preenchido — antes era optional e o Haiku omitia blocos inteiros
  // (ex.: "responsabilidade") mesmo com o tema coberto na entrevista.
  return z.object(baseShape).strict();
}

/** Build the cycle-level summary schema. Treats `findings` as string[]
 * and `maturity_level` (lider only) as 0-5; everything else is a
 * required free-form string. `maturity_level` é union de literais em vez
 * de .min()/.max() — strict tool use (structured outputs) rejeita os
 * keywords `minimum`/`maximum`; a union emite `enum`, que é suportado. */
function summarySchema(roteiro: RoteiroDefLike) {
  const shape: Record<string, z.ZodTypeAny> = {};
  for (const k of roteiro.summaryKeys) {
    if (k === "findings") {
      shape[k] = z.array(z.string());
    } else if (k === "maturity_level") {
      shape[k] = z.union([
        z.literal(0),
        z.literal(1),
        z.literal(2),
        z.literal(3),
        z.literal(4),
        z.literal(5),
      ]);
    } else {
      shape[k] = z.string();
    }
  }
  return z.object(shape).strict();
}

/** Filter the roteiro's blocks for a specific leader cargo. Universal
 * blocks (no `pilares` field) always pass; area-specific ones only when
 * `cargo` matches. Dono (no cargo) gets every block since no dono block
 * carries a cargo tag. */
export function filterBlocksForCargo<B extends RoteiroBlockLike>(
  blocks: readonly B[],
  cargo?: LeaderCargo,
): B[] {
  return blocks.filter((b) => {
    if (!b.pilares || b.pilares.length === 0) return true;
    if (!cargo) return false;
    return b.pilares.includes(cargo);
  });
}

/**
 * Versão plural: filtra blocos cuja `pilares` intersecta com QUALQUER
 * cargo do líder. Usado quando o líder cobre múltiplos pilares — a
 * extração inclui blocos universais + blocos das áreas combinadas.
 */
export function filterBlocksForCargos<B extends RoteiroBlockLike>(
  blocks: readonly B[],
  cargos: readonly LeaderCargo[],
): B[] {
  return blocks.filter((b) => {
    if (!b.pilares || b.pilares.length === 0) return true;
    if (cargos.length === 0) return false;
    return b.pilares.some((p) => cargos.includes(p));
  });
}

export interface BuildExtractionSchemaOptions {
  /** Legado: single cargo. Quando setado, restringe pra esse pilar. */
  cargo?: LeaderCargo;
  /** Múltiplos cargos do líder (post BRL-32). União dos blocos das áreas. */
  cargos?: readonly LeaderCargo[];
  /** Quando false, omite `summary` do schema — usado na passada de
   * completude (retry strict) quando o resumo já veio na primeira. */
  includeSummary?: boolean;
}

/** Build the full extraction Zod schema for a given roteiro. Aceita
 * `cargos` (array) ou `cargo` (legado single) — quando ambos vêm, `cargos`
 * vence. */
export function buildExtractionSchema(
  roteiro: RoteiroDefLike,
  opts: BuildExtractionSchemaOptions = {},
) {
  const effectiveCargos: LeaderCargo[] = opts.cargos
    ? [...opts.cargos]
    : opts.cargo
      ? [opts.cargo]
      : [];
  const blocks = effectiveCargos.length > 0
    ? filterBlocksForCargos(roteiro.blocks, effectiveCargos)
    : filterBlocksForCargo(roteiro.blocks, opts.cargo);
  const blocksShape: Record<string, ReturnType<typeof blockSchema>> = {};
  for (const b of blocks) {
    blocksShape[b.id] = blockSchema(b);
  }
  const rootShape: z.ZodRawShape = {
    blocks: z.object(blocksShape).strict(),
  };
  if (opts.includeSummary !== false) {
    rootShape.summary = summarySchema(roteiro);
  }
  return z.object(rootShape).strict();
}

// ──────────────────────────── Static types ────────────────────────────

/** Maximal shape — all blocks, all fields optional. Used by the React
 * side to type `core.meetings.extraction` JSONB without worrying about
 * which kind/cargo populated it. */
export type ExtractionShape = {
  blocks: Record<
    string,
    {
      [questionId: string]:
        | {
            answer?: string;
            subcriterio_assignments?: Record<string, string>;
          }
        | string[] // inconsistencies
        | string   // notes
        | undefined;
    }
  >;
  summary?: Record<string, unknown>;
};
