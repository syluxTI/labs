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

import { z } from "zod";
import type { LeaderCargo } from "@/lib/core-methodology";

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
 * `answers` keys are exactly the block's question_ids; each value is an
 * optional string. `subcriterio_assignments` only includes question_ids
 * that have annotated subcritérios; the inner object's keys are restricted
 * to that question's allowed subcritérios. All fields optional — the
 * transcript may not cover every slot. */
function blockSchema(b: RoteiroBlockLike) {
  const answersShape: Record<string, z.ZodOptional<z.ZodString>> = {};
  const assignmentsShape: Record<string, z.ZodOptional<z.ZodObject<z.ZodRawShape, "strict">>> = {};

  for (const q of b.questions) {
    answersShape[q.id] = z.string().optional();
    if ((q.subcriterios?.length ?? 0) > 0) {
      const innerShape: Record<string, z.ZodOptional<z.ZodString>> = {};
      for (const s of q.subcriterios!) {
        innerShape[s] = z.string().optional();
      }
      assignmentsShape[q.id] = z.object(innerShape).strict().optional();
    }
  }

  const baseShape: z.ZodRawShape = {
    answers: z.object(answersShape).strict().optional(),
    inconsistencies: z.array(z.string()).optional(),
    notes: z.string().optional(),
  };
  // Only expose subcriterio_assignments when at least one question in
  // the block has annotated subcritérios. Otherwise the key is rejected
  // (strict mode at the block level → additionalProperties: false).
  if (Object.keys(assignmentsShape).length > 0) {
    baseShape.subcriterio_assignments = z
      .object(assignmentsShape)
      .strict()
      .optional();
  }

  return z.object(baseShape).strict().optional();
}

/** Build the cycle-level summary schema. Treats `findings` as string[]
 * and `maturity_level` (lider only) as 0-5 integer; everything else is
 * optional free-form string. */
function summarySchema(roteiro: RoteiroDefLike) {
  const shape: Record<string, z.ZodTypeAny> = {};
  for (const k of roteiro.summaryKeys) {
    if (k === "findings") {
      shape[k] = z.array(z.string()).optional();
    } else if (k === "maturity_level") {
      shape[k] = z.number().int().min(0).max(5).optional();
    } else {
      shape[k] = z.string().optional();
    }
  }
  return z.object(shape).strict().optional();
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
 * cargo do líder. Usado quando o líder cobre múltiplos pilares.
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
  /** Legado: single cargo. */
  cargo?: LeaderCargo;
  /** Múltiplos cargos do líder. União dos blocos das áreas. */
  cargos?: readonly LeaderCargo[];
}

/** Build the full extraction Zod schema for a given roteiro. Aceita
 * `cargos` (array) ou `cargo` (legado). */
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
  return z
    .object({
      blocks: z.object(blocksShape).strict(),
      summary: summarySchema(roteiro),
    })
    .strict();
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
