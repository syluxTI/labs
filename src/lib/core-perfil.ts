/**
 * Áreas funcionais do Perfil Ideal CORE — base do questionário em
 * docs/core/QuestionarioPerfilIdeal.pdf. O conteúdo de cada área é gerado
 * pela edge function `core-generate-perfil-ideal` a partir da extração da
 * entrevista do dono, e fica em `core.artifacts` com `artifact_type='perfil_ideal'`.
 *
 * Importante: estas 4 áreas NÃO são os 5 pilares de score do CORE
 * (gestao/pessoas/operacao/receita/financeiro). O questionário do PDF
 * trata Comercial+Marketing como UMA área só e não inclui Operação. As
 * áreas aqui refletem essa decisão.
 */
import {
  Briefcase,
  ShoppingCart,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";

export type PerfilAreaId =
  | "comercial_marketing"
  | "financeiro"
  | "gestao"
  | "pessoas";

export interface PerfilArea {
  id: PerfilAreaId;
  label: string;
  description: string;
  icon: LucideIcon;
}

export const PERFIL_AREAS: readonly PerfilArea[] = [
  {
    id: "comercial_marketing",
    label: "Comercial / Marketing",
    description: "Vendas, prospecção, branding, geração de demanda e relacionamento com cliente.",
    icon: ShoppingCart,
  },
  {
    id: "financeiro",
    label: "Financeiro",
    description: "Controle financeiro, fluxo de caixa, planejamento e indicadores.",
    icon: Wallet,
  },
  {
    id: "gestao",
    label: "Gestão",
    description: "Estratégia, governança, processos e rituais de gestão.",
    icon: Briefcase,
  },
  {
    id: "pessoas",
    label: "Pessoas",
    description: "Cultura, desenvolvimento, gestão de pessoas e recrutamento.",
    icon: Users,
  },
] as const;

export const PERFIL_AREA_BY_ID: Record<PerfilAreaId, PerfilArea> =
  Object.fromEntries(PERFIL_AREAS.map((a) => [a.id, a])) as Record<
    PerfilAreaId,
    PerfilArea
  >;

export function isPerfilAreaId(value: string | undefined): value is PerfilAreaId {
  if (!value) return false;
  return PERFIL_AREAS.some((a) => a.id === value);
}

/** Blocos descritivos por área — gerados pela IA. Mesma estrutura do schema
 * em `supabase/functions/_shared/perfil-ideal-schema.ts`. */
export type PerfilBlockKey =
  | "cultural_e_fit"
  | "comportamental"
  | "tecnico"
  | "riscos"
  | "alta_performance";

export interface PerfilBlockMeta {
  key: PerfilBlockKey;
  label: string;
  description: string;
}

export const PERFIL_BLOCKS: readonly PerfilBlockMeta[] = [
  {
    key: "cultural_e_fit",
    label: "Cultura e Fit",
    description: "Tipo de pessoa que combina com a cultura da empresa.",
  },
  {
    key: "comportamental",
    label: "Perfil comportamental",
    description: "Comportamentos esperados pra ter sucesso na função.",
  },
  {
    key: "tecnico",
    label: "Perfil técnico",
    description: "Conhecimentos, ferramentas e experiência.",
  },
  {
    key: "riscos",
    label: "Riscos de perfil",
    description: "Comportamentos ou perfis que comprometem a função.",
  },
  {
    key: "alta_performance",
    label: "Alta performance",
    description: "O que precisa entregar pra ser considerado destaque.",
  },
] as const;
