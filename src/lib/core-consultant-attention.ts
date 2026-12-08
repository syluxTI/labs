import { PILARES, PILAR_LABELS, type Pilar } from "@/lib/core-methodology";
import type { PilarEspecialidade } from "@/lib/consultant-specialties";
import {
  ONBOARDING_DOCUMENT_SLOTS,
  type OnboardingDocumentSlotId,
} from "@/data/core/onboarding-documents";

/**
 * "Precisa da minha atenção" — regra do BRL-208 que decide quais clientes
 * entram no "Meu pipeline"/"Minhas empresas" de um consultor especialista.
 *
 * Um engagement é do consultor quando:
 *  (a) tem documento de onboarding de pilar coberto por ele aguardando
 *      revisão humana (analysis_status = 'pending' — fases de Imersão/
 *      Diagnóstico, antes de existir pilar priorizado), OU
 *  (b) o ciclo ativo tem pilar_principal/pilar_secundario dentro dos pilares
 *      cobertos por ele (definidos no fim da Priorização).
 *
 * Os pilares cobertos são derivados das especialidades do consultor
 * (shared.consultant_specialties → shared.specialty_pillars; no frontend,
 * `pilaresDeEspecialidades`). Financeiro é um pilar próprio: docs
 * financeiros vão para quem tem a especialidade financeiro, não mais para o
 * especialista de gestão.
 *
 * Sem atribuição explícita nesta etapa: dois consultores do mesmo pilar
 * veem os mesmos clientes (distribuição de carga fica pra depois).
 */

/** Pilar de slot de documento — os 4 pilares de maturidade + `financeiro`,
 * mesmo vocabulário de PilarEspecialidade. */
export type DocPilar = PilarEspecialidade;

export const DOC_PILARES: readonly DocPilar[] = [...PILARES, "financeiro"];

export const DOC_PILAR_LABELS: Record<DocPilar, string> = {
  ...PILAR_LABELS,
  financeiro: "Financeiro",
};

/** slot → pilar do slot, derivado da fonte de verdade dos Documentos Frios. */
export const SLOT_PILAR: Record<OnboardingDocumentSlotId, DocPilar> =
  Object.fromEntries(
    ONBOARDING_DOCUMENT_SLOTS.map((s) => [s.id, s.pilar]),
  ) as Record<OnboardingDocumentSlotId, DocPilar>;

export type AttentionReason =
  | { kind: "docs"; pilar: DocPilar; count: number }
  | { kind: "pilar"; pilar: Pilar; which: "principal" | "secundario" };

export interface ConsultantAttentionInput {
  /** Pilares cobertos pelo consultor — `pilaresDeEspecialidades` sobre as
   * especialidades dele (shared.consultant_specialties). */
  pilares: readonly PilarEspecialidade[];
  /** Strings cruas do DB (cycle.pilar_principal/secundario) — validadas
   * contra PILARES antes de comparar. */
  pilarPrincipal: string | null | undefined;
  pilarSecundario: string | null | undefined;
  /** Contagem de docs pending por pilar do slot (pode ter 'financeiro'). */
  pendingDocCountByPilar: Partial<Record<DocPilar, number>>;
}

export interface ConsultantAttention {
  isMine: boolean;
  /** Vazio quando isMine=false. Ordem: pilar principal, secundário, docs. */
  reasons: AttentionReason[];
}

const isPilar = (value: unknown): value is Pilar =>
  typeof value === "string" && (PILARES as readonly string[]).includes(value);

const isDocPilar = (value: unknown): value is DocPilar =>
  typeof value === "string" && (DOC_PILARES as readonly string[]).includes(value);

export function computeConsultantAttention(
  input: ConsultantAttentionInput,
): ConsultantAttention {
  const { pilares, pilarPrincipal, pilarSecundario } = input;
  if (pilares.length === 0) return { isMine: false, reasons: [] };

  const reasons: AttentionReason[] = [];

  if (isPilar(pilarPrincipal) && pilares.includes(pilarPrincipal)) {
    reasons.push({ kind: "pilar", pilar: pilarPrincipal, which: "principal" });
  }
  if (isPilar(pilarSecundario) && pilares.includes(pilarSecundario)) {
    reasons.push({
      kind: "pilar",
      pilar: pilarSecundario,
      which: "secundario",
    });
  }

  const pendingByPilar = new Map<DocPilar, number>();
  for (const [raw, count] of Object.entries(input.pendingDocCountByPilar)) {
    if (!count || !isDocPilar(raw)) continue;
    pendingByPilar.set(raw, (pendingByPilar.get(raw) ?? 0) + count);
  }
  for (const pilar of DOC_PILARES) {
    const count = pendingByPilar.get(pilar);
    if (count && pilares.includes(pilar)) {
      reasons.push({ kind: "docs", pilar, count });
    }
  }

  return { isMine: reasons.length > 0, reasons };
}
