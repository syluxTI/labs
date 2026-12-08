/**
 * Catálogo de ajuda dos cards de trabalho do consultor (ícone "?" → popup).
 *
 * Cada entrada responde três perguntas na linguagem do consultor:
 * o que é · para que serve · bloqueia ou não o avanço de fase (dito
 * explicitamente nos dois casos, com o detalhe da regra).
 *
 * A VERDADE DE GATE vem de `core.fase_complete` (migração 20260903120000):
 * na Priorização o único gate é o Mapa de Decisão assinado. Publicar nunca é
 * gate (controla só a visibilidade do dono). Regras "de tela" (ex.: a matriz
 * precisa estar assinada para habilitar a assinatura do Mapa) são citadas no
 * `detalhe` — são exigência da UI, não do banco.
 *
 * Padrão do repo para copy longa (ver PILAR_DESCRICOES em core-methodology).
 * Primeira leva: só a Priorização, por decisão de produto — o componente e o
 * catálogo já nascem genéricos para as demais fases.
 */

export type AjudaCardId =
  | "hipoteses_gargalo"
  | "decisao_estrategica"
  | "ownership_por_pilar"
  | "ciclo_maturidade"
  | "relatorio_mapa_decisao"
  | "publicar_priorizacao"
  | "documentos_priorizacao"
  | "arvore_problema"
  | "notas_consultor_arvore"
  | "plano_16_semanas"
  | "okr_pilar"
  | "kpis_pilar"
  | "raci_pilar"
  | "relatorio_okr"
  | "relatorio_plano"
  | "publicar_arquitetura"
  | "documentos_arquitetura"
  | "pendencias_arquitetura"
  | "agenda_quinzenal"
  | "atas_quinzenais"
  | "concluir_execucao"
  | "relatorio_evolucao"
  | "relatorio_final"
  | "proximo_passo";

export interface AjudaCard {
  titulo: string;
  oQueE: string;
  paraQueServe: string;
  avanco: {
    /**
     * - "gate": a fase avança quando ESTE documento é assinado;
     * - "pre_requisito": não é o gate, mas a tela o exige antes de assinar o
     *   gate — na prática, sem ele não se avança;
     * - "nao_bloqueia": não interfere no avanço de forma alguma.
     */
    tipo: "gate" | "pre_requisito" | "nao_bloqueia";
    /** De quem depende a ação deste card. Sempre declarado, vira o selo "Depende do…". */
    dependeDe: "consultor" | "cliente" | "consultor_e_cliente";
    detalhe: string;
  };
}

export const AJUDA_CARDS: Record<AjudaCardId, AjudaCard> = {
  hipoteses_gargalo: {
    titulo: "Hipóteses de gargalo (Matriz de Priorização)",
    oQueE:
      "A planilha de avaliação dos possíveis gargalos da empresa. Cada hipótese recebe notas de impacto (receita, entrega, dependência do dono, efeito dominó) e de viabilidade (clareza, acesso a dados, capacidade de executar). O produto das duas vira a prioridade real.",
    paraQueServe:
      "Transformar a discussão de \"qual pilar atacar\" em comparação objetiva: o ranking que sai daqui sustenta a Decisão estratégica e a conversa com o dono.",
    avanco: {
      tipo: "pre_requisito",
      dependeDe: "consultor",
      detalhe:
        "Não é o documento que avança a fase, mas é exigida antes dele: o botão \"Assinar Mapa de Decisão\" só habilita com esta matriz finalizada. Na prática, sem ela a fase não anda.",
    },
  },
  decisao_estrategica: {
    titulo: "Decisão estratégica (Mapa de Decisão)",
    oQueE:
      "A escolha formal dos pilares do ciclo: pilar principal, secundário (opcional), a justificativa da escolha, os riscos assumidos e os próximos passos. A IA preenche um rascunho a partir do Relatório do Mapa de Decisão; você revisa e assina.",
    paraQueServe:
      "É o documento que trava o foco do ciclo por escrito: o que entra, o que deliberadamente fica de fora, e por quê. Toda a Arquitetura ( OKRs, Plano) é desenhada a partir desta decisão.",
    avanco: {
      tipo: "gate",
      dependeDe: "consultor",
      detalhe:
        "O cliente só avança para a Arquitetura quando o consultor assina o Mapa de Decisão; o avanço é automático no instante da assinatura. Requisitos da tela: matriz finalizada e pilar principal escolhido.",
    },
  },
  ownership_por_pilar: {
    titulo: "Ownership por pilar",
    oQueE:
      "A designação de quem responde por cada pilar escolhido. O dropdown lista os participantes do engagement, e o dono pode assumir o pilar ele mesmo (opção com a coroa), inclusive todos os pilares.",
    paraQueServe:
      "Quem for designado aqui responde pela área na Execução Guiada: recebe as tarefas do plano, presta contas nas quinzenais e anexa evidências. É o mesmo registro que a fase 5 usa como líder do pilar.",
    avanco: {
      tipo: "nao_bloqueia",
      dependeDe: "consultor",
      detalhe:
        "Não bloqueia o avanço de fase: dá para assinar o Mapa de Decisão sem owner designado. Designar cedo evita retrabalho na Execução Guiada.",
    },
  },
  ciclo_maturidade: {
    titulo: "Ciclo de maturidade",
    oQueE:
      "A classificação do momento do negócio (o \"estágio\" da empresa no método CORE). A matriz calculada sugere; a palavra final é do consultor.",
    paraQueServe:
      "Calibra a régua do ciclo (quantos pilares e KRs cabem) e aparece para o dono no portal quando a Priorização é publicada.",
    avanco: {
      tipo: "nao_bloqueia",
      dependeDe: "consultor",
      detalhe:
        "Não bloqueia o avanço de fase. É requisito da tela para Publicar para o cliente: sem ele definido, a publicação fica incompleta.",
    },
  },
  relatorio_mapa_decisao: {
    titulo: "Relatório do Mapa de Decisão",
    oQueE:
      "O documento executivo da decisão, escrito pela IA a partir do diagnóstico, da matriz e das suas escolhas: contexto, justificativa polida, riscos, compromissos das partes e os próximos 30 dias.",
    paraQueServe:
      "É a versão apresentável da decisão, o PDF que o dono baixa quando você publica a fase. Gerar o relatório também preenche o rascunho da Decisão estratégica para você só revisar.",
    avanco: {
      tipo: "nao_bloqueia",
      dependeDe: "consultor",
      detalhe:
        "Não bloqueia o avanço de fase. Quem avança a fase é a assinatura do Mapa de Decisão; o relatório alimenta a publicação ao cliente.",
    },
  },
  publicar_priorizacao: {
    titulo: "Publicar para o cliente",
    oQueE:
      "O interruptor de visibilidade da Priorização no portal do dono. Publicado, ele passa a ver: ciclo de maturidade, Matriz de Decisão CORE e o Relatório do Mapa de Decisão.",
    paraQueServe:
      "Separa o trabalho interno da entrega: você prepara e assina no seu tempo, e só mostra ao cliente quando estiver pronto. Despublicar esconde de novo, sem apagar nada.",
    avanco: {
      tipo: "nao_bloqueia",
      dependeDe: "consultor",
      detalhe:
        "Não bloqueia o avanço de fase: publicação e avanço são independentes. A fase pode avançar sem publicar (o dono não veria o conteúdo), e despublicar nunca regride a fase. Requer o Mapa de Decisão assinado.",
    },
  },
  documentos_priorizacao: {
    titulo: "Documentos da Priorização",
    oQueE:
      "O painel de status dos quatro itens da fase: Matriz de Priorização, Mapa de Decisão, Relatório e Ciclo de maturidade. Cada linha é clicável e leva direto para onde o item é trabalhado no editor.",
    paraQueServe:
      "Ver de relance o que falta na fase sem abrir o editor, e pular direto para o item pendente.",
    avanco: {
      tipo: "nao_bloqueia",
      dependeDe: "consultor",
      detalhe:
        "O painel em si não bloqueia nada. Da lista, só o Mapa de Decisão assinado é obrigatório para a fase avançar; os demais são apoio ou requisito de publicação.",
    },
  },
  arvore_problema: {
    titulo: "Árvore de Problema",
    oQueE:
      "A decomposição de cada problema priorizado em Sintoma (o que se observa), Estrutura (o mecanismo que produz o sintoma) e Causa raiz (a origem que, removida, dissolve o problema). O botão \"Preencher com IA\" escreve um problema por pilar a partir do Relatório de Inteligência.",
    paraQueServe:
      "Garantir que a Arquitetura ataque a causa raiz, não o sintoma: os OKRs da fase 4 são desenhados contra a coluna da direita. Também alimenta o Diagnóstico Estrutural e a narrativa mostrada ao cliente.",
    avanco: {
      tipo: "nao_bloqueia",
      dependeDe: "consultor",
      detalhe:
        "Não bloqueia o avanço de fase, é ferramenta de análise. Assinar a árvore só congela o documento.",
    },
  },
  notas_consultor_arvore: {
    titulo: "Notas do consultor",
    oQueE:
      "Espaço livre para hipóteses, dúvidas e pontos a validar com o dono durante a análise de causa raiz.",
    paraQueServe:
      "Guardar o raciocínio que ainda não virou conclusão: o que perguntar na próxima conversa, o que confirmar com dados. Nunca aparece para o cliente.",
    avanco: {
      tipo: "nao_bloqueia",
      dependeDe: "consultor",
      detalhe: "Não bloqueia o avanço de fase e não entra em nenhum documento do cliente.",
    },
  },

  // ── Fase 4 — Arquitetura ────────────────────────────────────────────
  plano_16_semanas: {
    titulo: "Plano de 16 Semanas",
    oQueE:
      "O cronograma de execução do pilar: 16 semanas, com 1 a 3 ações por semana, cada uma com dono e entregável. A IA preenche o rascunho a partir do relatório do Plano; você revisa e aprova.",
    paraQueServe:
      "É dele que nasce o Kanban da Execução Guiada: cada ação vira uma tarefa que o cliente executa e evidencia. Sem plano aprovado, a fase 5 não tem conteúdo.",
    avanco: {
      tipo: "gate",
      dependeDe: "consultor",
      detalhe:
        "O cliente só avança para a Execução Guiada quando o consultor aprova o Plano (a aprovação assina o documento e o avanço é automático). Basta o plano de 1 pilar, na prática o principal; o do secundário pode ser aprovado depois.",
    },
  },
  okr_pilar: {
    titulo: "OKR do pilar",
    oQueE:
      "O objetivo do pilar para o ciclo e seus resultados-chave (KRs) mensuráveis, cada KR com baseline, meta e prazo. A IA preenche a partir do relatório de OKR; a regra da tela exige todo KR 'SMART' (número + prazo) para aprovar.",
    paraQueServe:
      "É a régua de sucesso do ciclo: as quinzenais medem execução contra estes KRs, e o Relatório de Evolução compara baseline × meta.",
    avanco: {
      tipo: "nao_bloqueia",
      dependeDe: "consultor",
      detalhe:
        "Não bloqueia o avanço de fase, o gate é só o Plano de 16 Semanas. Mas é a espinha do plano: gere o OKR antes de gerar o Plano.",
    },
  },
  kpis_pilar: {
    titulo: "KPIs do pilar",
    oQueE:
      "A ficha de indicadores do pilar (até 5): definição, fórmula, frequência, responsável, baseline e meta. A IA semeia a partir do Diagnóstico, casando baseline/meta com os KRs do OKR.",
    paraQueServe:
      "Alimenta o dashboard do Controle, na Execução Guiada (medições quinzenais contra a meta) e dá aos KRs um indicador acompanhável.",
    avanco: {
      tipo: "nao_bloqueia",
      dependeDe: "consultor",
      detalhe: "Não bloqueia o avanço de fase. Sem KPIs, o Controle (dentro da Execução Guiada) fica sem o que medir.",
    },
  },
  raci_pilar: {
    titulo: "Matriz RACI do pilar",
    oQueE:
      "Quem executa (R), aprova (A), é consultado (C) e informado (I) em cada atividade do pilar. A IA semeia as atividades a partir dos KRs; as pessoas são atribuição sua, ninguém é escolhido automaticamente.",
    paraQueServe:
      "É o instrumento de tirar o dono do meio do fluxo: a meta do método é o dono como aprovador em cada vez menos linhas. O aviso de 'exatamente 1 A por linha' é orientação visual, não trava nada.",
    avanco: {
      tipo: "nao_bloqueia",
      dependeDe: "consultor",
      detalhe: "Não bloqueia o avanço de fase.",
    },
  },
  relatorio_okr: {
    titulo: "Relatório do OKR",
    oQueE:
      "O relatório executivo do OKR do pilar, escrito pela IA a partir do Diagnóstico, da decisão do ciclo e dos KPIs.",
    paraQueServe:
      "Vira o PDF que o dono baixa quando a Arquitetura é publicada. Gerar também preenche os documentos editáveis OKR, KPIs e RACI para você revisar.",
    avanco: {
      tipo: "nao_bloqueia",
      dependeDe: "consultor",
      detalhe: "Não bloqueia o avanço de fase. Gere-o primeiro: ele semeia os três documentos do pilar.",
    },
  },
  relatorio_plano: {
    titulo: "Relatório do Plano de 16 Semanas",
    oQueE:
      "O relatório do plano de execução (4 fases × 4 semanas, ações com dono e entregável), escrito pela IA a partir do OKR do pilar.",
    paraQueServe:
      "Vira o PDF do dono na publicação. Gerar também preenche o Plano de 16 Semanas editável (o documento-gate) para você revisar e aprovar.",
    avanco: {
      tipo: "nao_bloqueia",
      dependeDe: "consultor",
      detalhe:
        "O relatório em si não bloqueia. Quem avança a fase é a aprovação do Plano editável que ele preenche.",
    },
  },
  publicar_arquitetura: {
    titulo: "Publicar para o cliente (Arquitetura)",
    oQueE:
      "O interruptor de visibilidade da Arquitetura no portal do dono: publicado, ele vê OKRs, KPIs, RACI e baixa os relatórios em PDF.",
    paraQueServe:
      "Separa preparação de entrega: você monta e aprova no seu tempo, e só mostra quando estiver pronto. Despublicar esconde sem apagar.",
    avanco: {
      tipo: "nao_bloqueia",
      dependeDe: "consultor",
      detalhe:
        "Não bloqueia o avanço de fase: publicação e avanço são independentes, e despublicar nunca regride a fase.",
    },
  },
  documentos_arquitetura: {
    titulo: "Documentos da Arquitetura",
    oQueE:
      "O painel de status dos 4 documentos da fase por pilar (OKR, KPIs, RACI, Plano). Cada linha clica para o editor.",
    paraQueServe: "Ver de relance o que falta em cada pilar sem abrir o editor.",
    avanco: {
      tipo: "nao_bloqueia",
      dependeDe: "consultor",
      detalhe: "O painel não bloqueia nada. Da lista, só o Plano de 16 Semanas assinado avança a fase.",
    },
  },
  pendencias_arquitetura: {
    titulo: "O que falta para avançar",
    oQueE:
      "O mapa da fase: os 4 documentos de cada pilar com o status atual, clicáveis para o editor. Mostra explicitamente qual é o gate.",
    paraQueServe:
      "Guiar a ordem de trabalho: gerar OKR (que preenche OKR + KPIs + RACI), gerar Plano, revisar e aprovar. Ao aprovar o Plano, o próprio card confirma o avanço.",
    avanco: {
      tipo: "nao_bloqueia",
      dependeDe: "consultor",
      detalhe: "É leitura do gate, não bloqueia nada por si.",
    },
  },
  agenda_quinzenal: {
    titulo: "Agenda quinzenal",
    oQueE:
      "As reuniões de acompanhamento da Execução Guiada, marcadas de 14 em 14 dias entre a equipe e o cliente. É onde o consultor revisa o andamento do Plano de 16 Semanas, destrava pendências e registra os combinados. A regra é uma reunião aberta por vez: a próxima só pode ser marcada depois que a atual for concluída (a conclusão acontece quando a transcrição da reunião é puxada, ou quando o consultor conclui manualmente).",
    paraQueServe:
      "Manter o ritmo da execução. Sem a cadência quinzenal o plano esfria e a taxa de execução cai. Cada reunião concluída também gera o rascunho de ata correspondente.",
    avanco: {
      tipo: "nao_bloqueia",
      dependeDe: "consultor_e_cliente",
      detalhe:
        "As reuniões em si não travam o avanço da fase. O que avança a Execução Guiada é a conclusão marcada pelo consultor no fim do plano.",
    },
  },
  atas_quinzenais: {
    titulo: "Atas para revisão",
    oQueE:
      "Rascunhos de ata gerados automaticamente a partir da transcrição de cada reunião quinzenal: resumo, decisões e próximos passos. Chegam aqui com status de rascunho, aguardando a revisão do consultor.",
    paraQueServe:
      "Registrar por escrito o que foi combinado, sem depender de memória. Revisar e aprovar a ata é o que a libera para o cliente ver no portal; enquanto for rascunho, só a equipe enxerga.",
    avanco: {
      tipo: "nao_bloqueia",
      dependeDe: "consultor",
      detalhe:
        "Atas não travam o avanço da fase. São registro e comunicação com o cliente, não gate.",
    },
  },
  concluir_execucao: {
    titulo: "Concluir a Execução Guiada",
    oQueE:
      "O fechamento formal da Execução Guiada, que inclui o Controle. O consultor marca a conclusão no console quando o Plano de 16 Semanas termina.",
    paraQueServe:
      "Encerrar a fase no momento certo, por decisão do consultor, e não por efeito colateral de um documento: o Relatório de Evolução é mensal e pode ser aprovado quantas vezes for preciso sem mexer na fase.",
    avanco: {
      tipo: "gate",
      dependeDe: "consultor",
      detalhe:
        "O cliente só avança para a Consolidação quando o consultor conclui a fase; o avanço é automático no instante da conclusão e não dá para desfazer pelo sistema.",
    },
  },
  relatorio_evolucao: {
    titulo: "Relatório de Evolução Mensal",
    oQueE:
      "O resumo mensal do ciclo para o dono: o momento (semana X de 16), a tabela de KPIs por pilar com medições e tendência, os contadores de execução do plano, pontos de atenção, decisões do período e a agenda das próximas semanas. A IA escreve a prosa a partir das medições e atas; os números vêm direto do banco.",
    paraQueServe:
      "Transformar o mês em prestação de contas: gerar, revisar o texto e aprovar. Aprovar assina o relatório; o cliente passa a baixar o PDF na tela de Controle depois da aprovação.",
    avanco: {
      tipo: "nao_bloqueia",
      dependeDe: "consultor",
      detalhe:
        "Não mexe na fase: o relatório é mensal e pode ser atualizado e aprovado quantas vezes for preciso. Quem leva o ciclo para a Consolidação é a conclusão da Execução Guiada pelo consultor.",
    },
  },
  relatorio_final: {
    titulo: "Relatório Final e Parecer Executivo",
    oQueE:
      "O grande entregável do ciclo: antes e depois por pilar (scores impressos do banco), resultados dos KRs, aprendizados, pendências, a leitura do consultor e a recomendação de próximo ciclo. É o documento que fecha as 16 semanas.",
    paraQueServe:
      "Fechar o ciclo com registro formal. Gerar, revisar o texto e aprovar: a aprovação assina o relatório, completa a Consolidação e libera o Parecer Executivo para o cliente ver no portal (antes da aprovação o cliente não vê o rascunho). Com a fase completa, o botão Encerrar ciclo finaliza o engagement.",
    avanco: {
      tipo: "gate",
      dependeDe: "consultor",
      detalhe:
        "A Consolidação só se completa quando o consultor aprova (assina) o Relatório Final. A aprovação também é o que libera o Parecer ao cliente. Reabrir para edição esconde o Parecer do cliente novamente, mas não regride a fase.",
    },
  },
  proximo_passo: {
    titulo: "Próximo passo",
    oQueE:
      "O guia do console: a próxima ação humana que faz o ciclo deste cliente andar, calculada a partir do estado real dos documentos da fase atual (gerado, revisado, assinado).",
    paraQueServe:
      "Elimina a caça ao documento pendente: o botão Abrir leva direto à tela da ação, aqui mesmo dentro de Empresas. Quando aparece 'Fase em dia', não há nada seu na fila: o avanço acontece sozinho quando o gate é assinado.",
    avanco: {
      tipo: "nao_bloqueia",
      dependeDe: "consultor",
      detalhe:
        "O card é só orientação: quem trava ou avança a fase são os documentos que ele aponta. Passos marcados 'Não bloqueia o avanço' (ex.: publicar para o cliente) são lembretes.",
    },
  },
};