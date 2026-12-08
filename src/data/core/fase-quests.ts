/**
 * Quests por fase da jornada CORE — as "etapas pequenas" que o cliente
 * precisa concluir pra desbloquear a próxima fase.
 *
 * ⚠️ Espelha os critérios de `core.fase_complete()` em
 * `supabase/migrations/20260522190000_core_fase_auto_advance.sql`. Se os
 * critérios de avanço de fase mudarem no DB, atualize aqui também — o
 * avanço real continua sendo decidido pelo DB (triggers), esta lista é só
 * a visão do cliente ("o que falta") no Mapa do CORE.
 *
 * Exceção: a quest `entrevista_lideres` é **display-only** — mostra o
 * progresso das entrevistas de líder no checklist, mas NÃO faz parte dos
 * critérios de `core.fase_complete()` (não trava o avanço da fase).
 *
 * `route` é relativa a `/core/engagements/:engagementId` (rotas conferidas
 * em src/App.tsx e no `?view=` do ImersaoPage).
 */
import type { Fase } from "@/lib/core-methodology";

export type QuestCriterion =
  | { type: "artifact_signed"; artifact_type: string }
  | { type: "entrevista_dono" }
  | { type: "lideres" }
  | { type: "entrevista_lideres" }
  | { type: "required_docs" }
  | { type: "docs_validated" }
  | { type: "execucao_concluida" };

export interface FaseQuestDef {
  id: string;
  label: string;
  /** Caminho relativo ao engagement, ex.: "/termo", "/imersao?view=leaders". */
  route: string;
  criterion: QuestCriterion;
  /**
   * Quest de acompanhamento: aparece no checklist mas NÃO faz parte de
   * `core.fase_complete()` — não trava o avanço da fase. Consumido por
   * `computeFaseGate` para não listar como bloqueio o que não bloqueia.
   */
  displayOnly?: boolean;
}

export const FASE_QUESTS: Record<Fase, FaseQuestDef[]> = {
  imersao: [
    {
      id: "termo",
      label: "Termo de Alinhamento",
      route: "/termo",
      criterion: { type: "artifact_signed", artifact_type: "termo_alinhamento" },
    },
    {
      id: "entrevista",
      label: "Entrevista do dono",
      route: "/imersao?view=interview",
      criterion: { type: "entrevista_dono" },
    },
    {
      id: "lideres",
      label: "Cadastrar Líderes",
      route: "/imersao?view=leaders",
      criterion: { type: "lideres" },
    },
    {
      id: "entrevista_lideres",
      label: "Entrevista com Líderes",
      route: "/imersao?view=leaders",
      criterion: { type: "entrevista_lideres" },
      displayOnly: true,
    },
    {
      id: "documentos",
      label: "Enviar Documentos",
      route: "/imersao?view=documents",
      criterion: { type: "required_docs" },
    },
    {
      id: "documentos_validados",
      label: "Validação dos documentos",
      route: "/imersao?view=documents",
      criterion: { type: "docs_validated" },
    },
  ],
  diagnostico: [
    // O Checklist de Maturidade saiu do gate (migração 20260903120000):
    // 1 assinado em toda a prod com 17 ciclos travados por ele. A tela segue
    // existindo e alimentando o Score quando preenchida — opcional, não gate.
    {
      id: "diagnostico_estrutural",
      label: "Diagnóstico Estrutural",
      route: "/diagnostico-estrutural",
      criterion: {
        type: "artifact_signed",
        artifact_type: "diagnostico_estrutural",
      },
    },
  ],
  priorizacao: [
    {
      id: "mapa_decisao",
      label: "Mapa de Decisão",
      route: "/priorizacao",
      criterion: { type: "artifact_signed", artifact_type: "mapa_decisao" },
    },
  ],
  arquitetura: [
    {
      id: "plano_16_semanas",
      label: "Plano de 16 Semanas",
      route: "/arquitetura",
      criterion: { type: "artifact_signed", artifact_type: "plano_16_semanas" },
    },
  ],
  // O Controle é sub-fase da Execução Guiada. O gate é a conclusão marcada
  // pelo consultor (cycles.execucao_concluida_at, migração 20261009120000) —
  // o Checkpoint do Mês 3 saiu do produto e o Relatório de Evolução, mensal,
  // não mexe na fase.
  execucao_guiada: [
    {
      id: "execucao_concluida",
      label: "Execução concluída pelo consultor",
      route: "/execucao",
      criterion: { type: "execucao_concluida" },
    },
  ],
  consolidacao: [
    {
      id: "relatorio_final",
      label: "Relatório Final",
      route: "/consolidacao",
      criterion: {
        type: "artifact_signed",
        artifact_type: "relatorio_final_report",
      },
    },
  ],
};
