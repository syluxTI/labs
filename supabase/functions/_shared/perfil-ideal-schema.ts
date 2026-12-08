/**
 * Zod schema do "Perfil Ideal por Área" gerado a partir da entrevista do dono.
 *
 * Base: docs/core/QuestionarioPerfilIdeal.pdf — 4 áreas funcionais x 5 blocos
 * descritivos (cultural+fit, comportamental, técnico, riscos, alta performance).
 *
 * Esse schema vira o input_schema do tool-use do Claude em
 * `core-generate-perfil-ideal`. O resultado é persistido em
 * `core.artifacts.content` (JSONB) com `artifact_type='perfil_ideal'`.
 *
 * Importante: Operação NÃO está nas áreas. O questionário cobre só 4 áreas
 * funcionais (Comercial/Marketing, Financeiro, Gestão, Pessoas). Operação
 * é um pilar de score do CORE, mas não tem perfil de líder dedicado.
 */
import { z } from "https://esm.sh/zod@3.25.76";

export const PERFIL_AREA_IDS = [
  "comercial_marketing",
  "financeiro",
  "gestao",
  "pessoas",
] as const;

export type PerfilAreaId = (typeof PERFIL_AREA_IDS)[number];

export const PERFIL_BLOCK_KEYS = [
  "cultural_e_fit",
  "comportamental",
  "tecnico",
  "riscos",
  "alta_performance",
] as const;

export type PerfilBlockKey = (typeof PERFIL_BLOCK_KEYS)[number];

const blockSchema = z.object({
  cultural_e_fit: z.string().min(20),
  comportamental: z.string().min(20),
  tecnico: z.string().min(20),
  riscos: z.string().min(20),
  alta_performance: z.string().min(20),
}).strict();

export const perfilIdealSchema = z.object({
  areas: z.object({
    comercial_marketing: blockSchema,
    financeiro: blockSchema,
    gestao: blockSchema,
    pessoas: blockSchema,
  }).strict(),
}).strict();

export type PerfilIdealContent = z.infer<typeof perfilIdealSchema>;

/** Shape final salvo no `core.artifacts.content` (inclui metadata). */
export interface PerfilIdealArtifactContent extends PerfilIdealContent {
  generated_at: string;
  model: string;
  edited_by_consultant?: boolean;
}
