/**
 * Próximo passo do consultor — a próxima ação HUMANA que faz o ciclo andar.
 *
 * `fase-quests.ts` espelha o gate formal do DB (`core.fase_complete()`): "o
 * que precisa estar assinado". Este módulo responde outra pergunta: "o que o
 * consultor faz AGORA" — a cadeia operacional que antecede o gate (gerar o
 * relatório → revisar o documento semeado → assinar). É a generalização do
 * que o `ArquiteturaPendencias` já fazia só para a fase 4.
 *
 * Consumo: `useProximoPasso` (hook) → `ConsoleProximoPasso` (banner no topo
 * do console de Empresas). O clique navega IN-PLACE via `ConsoleNavTarget`
 * (nunca troca de página); ferramentas sem superfície embutida (atas) usam
 * `href` como fallback de rota.
 */
import type { Fase, Pilar } from "@/lib/core-methodology";
import type { PhaseQuest } from "@/hooks/core/usePhaseQuests";

/**
 * Âncora de navegação in-place do console: qual fase selecionar e, dentro do
 * painel dela, qual aba/estado aplicar. Cada painel interpreta os campos que
 * conhece e ignora o resto.
 */
export interface ConsoleNavTarget {
  fase: Fase;
  /** Aba do PAINEL da fase (ex.: "editor", "documentos", "estrutural", "ferramentas"). */
  tab?: string;
  /** Aba INTERNA do editor embutido ("matriz" | "decisao" | "okr" | "kpi" | "raci" | "plano"). */
  subTab?: string;
  /** Pilar em edição (arquitetura). */
  pilar?: Pilar;
  /** Sub-view da Imersão ("interview" | "leaders" | "documents"). */
  view?: string;
}

export interface ProximoPasso {
  id: string;
  /** A ação, no imperativo: "Assinar o Mapa de Decisão". */
  label: string;
  /** Uma linha de contexto. */
  detalhe?: string;
  /** Navegação in-place (preferida). */
  target?: ConsoleNavTarget;
  /** Fallback: rota-filha de ferramenta (atas) ou portal (termo). */
  href?: string;
  /** false = lembrete (ex.: publicar) — não trava o avanço da fase. */
  bloqueia: boolean;
}

interface ArtifactLike {
  id?: string;
  artifact_type: string;
  pilar?: string | null;
  status: string;
}

export interface ProximoPassoInput {
  fase: Fase;
  cycle: {
    ciclo_maturidade?: string | null;
    pilar_principal?: string | null;
    pilar_secundario?: string | null;
    priorizacao_published_at?: string | null;
    arquitetura_published_at?: string | null;
    execucao_concluida_at?: string | null;
  };
  artifacts: ArtifactLike[];
  /** De `usePhaseQuests` — usado só pela imersão (6 quests com progresso). */
  quests: Partial<Record<Fase, PhaseQuest[]>>;
  /** Base das rotas de ferramenta (`/core/empresas/:cid/engagements/:eid`). */
  toolsBase: string;
  /** Base do portal do cliente (`/core/engagements/:eid`) — só para o termo. */
  portalBase: string;
}

const byType = (artifacts: ArtifactLike[], type: string) =>
  artifacts.find((a) => a.artifact_type === type);

const signed = (a: ArtifactLike | undefined) => a?.status === "signed";

/** Sub-view da Imersão para cada quest — null = sem superfície no console. */
const IMERSAO_QUEST_VIEW: Record<string, string | null> = {
  termo: null,
  entrevista: "interview",
  lideres: "leaders",
  entrevista_lideres: "leaders",
  documentos: "documents",
  documentos_validados: "documents",
};

/** Rótulo imperativo por quest da imersão (o label da quest é substantivo). */
const IMERSAO_QUEST_ACAO: Record<string, string> = {
  termo: "Colher a assinatura do Termo de Alinhamento",
  entrevista: "Realizar a entrevista do dono",
  lideres: "Cadastrar os líderes (ou marcar que não há)",
  entrevista_lideres: "Acompanhar as entrevistas dos líderes",
  documentos: "Acompanhar o envio de documentos do cliente",
  documentos_validados: "Validar os documentos enviados",
};

/**
 * Alvo in-place para as quests do `ConsoleFaseGate`. `null` = a quest não tem
 * superfície embutida no console (mantém o link do portal do cliente).
 */
export function questConsoleTarget(
  fase: Fase,
  questId: string,
): ConsoleNavTarget | null {
  if (fase === "imersao") {
    const view = IMERSAO_QUEST_VIEW[questId];
    return view ? { fase, view } : null;
  }
  switch (questId) {
    case "diagnostico_estrutural":
      return { fase: "diagnostico", tab: "estrutural" };
    case "mapa_decisao":
      return { fase: "priorizacao", tab: "editor", subTab: "decisao" };
    case "plano_16_semanas":
      return { fase: "arquitetura", tab: "editor", subTab: "plano" };
    case "execucao_concluida":
      return { fase: "execucao_guiada", tab: "controle" };
    case "relatorio_final":
      return { fase: "consolidacao", tab: "ferramentas" };
    default:
      return null;
  }
}

/**
 * A próxima ação humana da fase informada. `null` = fase em dia (o avanço é
 * automático via trigger quando o gate assina — não há o que fazer aqui).
 */
export function computeProximoPasso(input: ProximoPassoInput): ProximoPasso | null {
  const { fase, cycle, artifacts, quests, toolsBase, portalBase } = input;

  if (fase === "imersao") {
    const pendente = (quests.imersao ?? []).find(
      (q) => !q.done && !q.displayOnly,
    );
    if (!pendente) return null;
    const view = IMERSAO_QUEST_VIEW[pendente.id];
    return {
      id: `imersao_${pendente.id}`,
      label: IMERSAO_QUEST_ACAO[pendente.id] ?? pendente.label,
      detalhe: pendente.progress
        ? `${pendente.progress.done}/${pendente.progress.total} concluído`
        : undefined,
      target: view ? { fase, view } : undefined,
      href: view ? undefined : `${portalBase}${pendente.route}`,
      bloqueia: true,
    };
  }

  if (fase === "diagnostico") {
    const report = byType(artifacts, "diagnostico_estrutural_report");
    const estrutural = byType(artifacts, "diagnostico_estrutural");
    if (!report) {
      return {
        id: "diag_gerar_relatorio",
        label: "Gerar o Relatório de Inteligência",
        detalhe:
          "Gerar também preenche o Diagnóstico Estrutural para você revisar.",
        target: { fase, tab: "diagnostico" },
        bloqueia: true,
      };
    }
    if (!signed(estrutural)) {
      return {
        id: "diag_validar_estrutural",
        label: "Revisar e validar o Diagnóstico Estrutural",
        detalhe:
          "É o gate da fase: validar destrava a Priorização para o cliente.",
        target: { fase, tab: "estrutural" },
        bloqueia: true,
      };
    }
    return null;
  }

  if (fase === "priorizacao") {
    const report = byType(artifacts, "mapa_decisao_report");
    const matriz = byType(artifacts, "matriz_priorizacao");
    const mapa = byType(artifacts, "mapa_decisao");
    if (!report) {
      return {
        id: "prio_gerar_relatorio",
        label: "Gerar o Relatório do Mapa de Decisão",
        detalhe:
          "Gerar também preenche a Matriz e a Decisão Estratégica para revisão.",
        target: { fase, tab: "editor" },
        bloqueia: true,
      };
    }
    if (!signed(matriz)) {
      return {
        id: "prio_finalizar_matriz",
        label: "Finalizar a Matriz de Priorização",
        detalhe: "A assinatura do Mapa de Decisão depende dela.",
        target: { fase, tab: "editor", subTab: "matriz" },
        bloqueia: true,
      };
    }
    if (!signed(mapa)) {
      return {
        id: "prio_assinar_mapa",
        label: "Assinar o Mapa de Decisão",
        detalhe: "É o gate da fase: assinar avança o ciclo para a Arquitetura.",
        target: { fase, tab: "editor", subTab: "decisao" },
        bloqueia: true,
      };
    }
    if (!cycle.priorizacao_published_at) {
      return {
        id: "prio_publicar",
        label: "Publicar a Priorização para o cliente",
        detalhe: "Não bloqueia o avanço, só controla o que o dono vê no portal.",
        target: { fase, tab: "documentos" },
        bloqueia: false,
      };
    }
    return null;
  }

  if (fase === "arquitetura") {
    const principal = (cycle.pilar_principal ?? undefined) as Pilar | undefined;
    const okrReport = artifacts.find(
      (a) =>
        a.artifact_type === "okr_report" &&
        (!principal || a.pilar === principal),
    );
    const planoReport = artifacts.find(
      (a) =>
        a.artifact_type === "plano_16_semanas_report" &&
        (!principal || a.pilar === principal),
    );
    const planoAssinado = artifacts.some(
      (a) => a.artifact_type === "plano_16_semanas" && a.status === "signed",
    );
    if (!okrReport) {
      return {
        id: "arq_gerar_okr",
        label: "Gerar o Relatório do OKR",
        detalhe: "Gerar também preenche OKR, KPIs e RACI para revisão.",
        target: { fase, tab: "editor", pilar: principal, subTab: "okr" },
        bloqueia: true,
      };
    }
    if (!planoReport) {
      return {
        id: "arq_gerar_plano",
        label: "Gerar o Relatório do Plano de 16 Semanas",
        detalhe: "Gerar também preenche o Plano editável para revisão.",
        target: { fase, tab: "editor", pilar: principal, subTab: "plano" },
        bloqueia: true,
      };
    }
    if (!planoAssinado) {
      return {
        id: "arq_aprovar_plano",
        label: "Aprovar o Plano de 16 Semanas",
        detalhe:
          "É o gate da fase: aprovar em 1 pilar avança para a Execução Guiada.",
        target: { fase, tab: "editor", pilar: principal, subTab: "plano" },
        bloqueia: true,
      };
    }
    if (!cycle.arquitetura_published_at) {
      return {
        id: "arq_publicar",
        label: "Publicar a Arquitetura para o cliente",
        detalhe: "Não bloqueia o avanço, só controla o que o dono vê no portal.",
        target: { fase, tab: "documentos" },
        bloqueia: false,
      };
    }
    return null;
  }

  if (fase === "execucao_guiada") {
    const ataDraft = artifacts.find(
      (a) => a.artifact_type === "ata_quinzenal" && a.status !== "signed",
    );
    if (ataDraft?.id) {
      return {
        id: "exec_revisar_ata",
        label: "Revisar a ata da reunião quinzenal",
        detalhe: "A ata aprovada fica visível para o cliente.",
        href: `${toolsBase}/atas/${ataDraft.id}`,
        bloqueia: false,
      };
    }
    // O Controle é sub-fase da Execução, na aba "Controle" do painel. O
    // Relatório de Evolução é mensal e não mexe na fase (lembretes); o gate
    // é a conclusão marcada pelo consultor no fim do plano.
    const target: ConsoleNavTarget = { fase, tab: "controle" };
    const evolucao = byType(artifacts, "relatorio_evolucao_report");
    if (!evolucao) {
      return {
        id: "exec_gerar_relatorio_evolucao",
        label: "Gerar o Relatório de Evolução do mês",
        detalhe: "Não mexe na fase: é a prestação de contas mensal.",
        target,
        bloqueia: false,
      };
    }
    if (!signed(evolucao)) {
      return {
        id: "exec_aprovar_relatorio_evolucao",
        label: "Aprovar o Relatório de Evolução",
        detalhe: "Não mexe na fase: libera o PDF do mês para o cliente.",
        target,
        bloqueia: false,
      };
    }
    if (!cycle.execucao_concluida_at) {
      return {
        id: "exec_concluir",
        label: "Concluir a Execução Guiada ao fim do plano",
        detalhe:
          "É o gate da fase: concluir avança o ciclo para a Consolidação.",
        target,
        bloqueia: true,
      };
    }
    return null;
  }

  if (fase === "consolidacao") {
    const target: ConsoleNavTarget = { fase, tab: "ferramentas" };
    const report = byType(artifacts, "relatorio_final_report");
    if (!report) {
      return {
        id: "consolidacao_gerar_relatorio",
        label: "Gerar o Relatório Final",
        target,
        bloqueia: true,
      };
    }
    if (!signed(report)) {
      return {
        id: "consolidacao_aprovar_relatorio",
        label: "Aprovar o Relatório Final",
        detalhe: "É o gate da fase.",
        target,
        bloqueia: true,
      };
    }
    return null;
  }

  return null;
}
