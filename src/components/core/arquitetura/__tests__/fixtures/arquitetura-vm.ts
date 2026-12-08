/**
 * FIXTURE DE TESTE — view-model completo da Arquitetura (ex-mock de produto).
 * A prévia com dados de exemplo foi removida do produto (set/2026); este
 * objeto sobrevive só aqui, como base dos testes da view e do view-model.
 */

import type { ArquiteturaViewModel } from "@/lib/core/arquitetura-view";

export const ARQUITETURA_FIXTURE: ArquiteturaViewModel = {
  source: "mock",
  header: {
    faseLabel: "Fase 4 — Arquitetura",
    subtitulo: "Ciclo 1 · Exemplo de como esta tela fica quando a arquitetura é publicada",
    statusLabel: "Prévia · dados de exemplo",
    statusTone: "neutral",
    chips: ["Ciclo 1 · Semana 9", "Fase 4 — Arquitetura"],
  },
  hero: {
    eyebrow: "Arquitetura do Ciclo 1",
    titulo: "Sistema de Entrega e Gestão — Palomares Advogados",
    empresa: "Palomares Advogados",
    texto:
      "Estrutura construída a partir do Diagnóstico Estrutural CORE. OKRs, KPIs e RACI definem como a área vai funcionar, o que vai ser medido e quem responde por quê — para que a operação deixe de depender do dono e passe a funcionar por sistema.",
    pilares: [
      { pilar: "operacao", label: "Operação", role: "principal", tone: "red", impactoLabel: "Score 17 · Crítico" },
      { pilar: "gestao", label: "Gestão", role: "secundario", tone: "amber", impactoLabel: "Score 15 · Alto" },
    ],
    nota: "Validado com Caroline em 02 jul · 3 entregáveis · 16 semanas de execução",
  },
  entregaveis: [
    {
      key: "blueprint",
      titulo: "Blueprint da Área",
      descricao:
        "Desenho estrutural de como a operação jurídica deve funcionar — do recebimento da demanda à entrega formal ao cliente, com responsável e critério de aceite em cada etapa.",
      fatos: [
        "9 nós mapeados em 3 camadas: Entrada, Execução e Controle, Saída e Feedback",
        "Cada nó com responsável fixo (R), aprovador (A) e critério documentado",
        "Gargalo central identificado: revisão centralizada no dono — eliminado via Adv. Sênior a partir da semana 8",
        "Fluxo resumido em 7 etapas sequenciais com critério de passagem entre elas",
      ],
      statusLabel: "Validado",
      statusTone: "green",
      meta: "02 jul · Caroline + equipe",
    },
    {
      key: "okr",
      titulo: "OKRs + KPIs",
      descricao:
        "2 objetivos estruturais — um por pilar — com 7 resultados-chave mensuráveis e 7 KPIs ativos com fórmula, meta, baseline, frequência de revisão e responsável por cada indicador.",
      fatos: [
        "OKR 1 (Operação): entregar com padrão sem depender do dono — 4 KRs com metas definidas",
        "OKR 2 (Gestão): implantar sistema de indicadores que elimine decisão por percepção — 3 KRs",
        "7 KPIs ativos desde a semana 4 com responsável e frequência de revisão definidos",
        "Financeiro monitorado como validador: margem bruta com meta de ≥ 28%",
      ],
      statusLabel: "Ativo",
      statusTone: "green",
      meta: "Desde sem 4 · Revisão quinzenal",
    },
    {
      key: "raci",
      titulo: "Matriz RACI",
      descricao:
        "12 atividades críticas mapeadas com responsável, aprovador, consultados e informados definidos para cada uma. Meta: Caroline como Aprovadora em no máximo 3 atividades ao fim do ciclo.",
      fatos: [
        "Caroline era Aprovadora em 7 de 12 atividades no início do ciclo — reduziu para 5 na semana 9",
        "Triagem e abertura de processo já saíram do controle do dono — Líder Op. aprova",
        "Revisão de qualidade em transição para Adv. Sênior — conclusão prevista para semana 10",
        "Meta semana 16: dono aprova apenas comunicação com cliente, entrega e decisões excepcionais",
      ],
      statusLabel: "Em execução",
      statusTone: "yellow",
      meta: "5 → 3 aprovações · meta sem 16",
    },
  ],
  blueprints: [
    {
      pilar: "operacao",
      label: "Operação",
      role: "principal",
      statusLabel: "Validado 02 jul",
      statusTone: "green",
      resumo: "3 camadas · 9 nós · 7 etapas sequenciais",
      camadas: [
        {
          nome: "Entrada do sistema",
          tone: "blue",
          nos: [
            {
              titulo: "Triagem de Demanda",
              quem: "R: Adv. Jr. · A: Líder Op.",
              itens: [
                "Canal único: WhatsApp jurídico + email oficial",
                "Triagem em até 4h úteis — tipo, urgência, cliente ativo?",
                "Casos urgentes escalam ao Líder Op. imediatamente",
                "Adv. Jr. registra — Líder Op. aprova classificação",
              ],
            },
            {
              titulo: "Abertura de Processo",
              quem: "R: Adv. Jr. · A: Adv. Resp.",
              itens: [
                "Ficha padronizada via formulário → planilha de gestão",
                "Campos: partes, tipo, docs recebidos, prazo estimado",
                "Código único gerado na abertura",
                "Adv. Responsável confirma dados em até 24h",
              ],
            },
            {
              titulo: "Atribuição",
              quem: "R: Líder Op. · C: Dono",
              itens: [
                "Critério: tipo de caso + carga atual do advogado",
                "Líder Op. aprova — dono consultado apenas em exceções",
                "Cliente confirma: responsável + prazo + SLA acordado",
                "SLA registrado no sistema na abertura",
              ],
            },
          ],
        },
        {
          nome: "Execução e controle",
          tone: "yellow",
          nos: [
            {
              titulo: "Execução do Caso",
              quem: "R: Adv. Resp. · A: Líder Op.",
              itens: [
                "Executa conforme POP do tipo de caso",
                "Checklist de etapas obrigatórias — preenchido a cada etapa",
                "Status atualizado no painel a cada etapa concluída",
                "Alerta automático 72h antes do prazo",
              ],
            },
            {
              titulo: "Revisão de Qualidade",
              quem: "R: Adv. Sênior · A: Líder Op.",
              itens: [
                "Adv. Sênior revisa — não o dono (a partir sem 8)",
                "Checklist: conteúdo + prazo + conformidade jurídica",
                "Reprovar = devolução com comentário escrito obrigatório",
                "Aprovação = liberado para entrega ao cliente",
              ],
            },
            {
              titulo: "Monitoramento",
              quem: "R: Líder Op. · A: Dono",
              itens: [
                "Painel de casos atualizado pelo Líder toda segunda-feira",
                "Reunião quinzenal: revisão de todos os casos abertos",
                "Casos em risco: escalonados imediatamente ao dono",
                "KPI semanal: % entregas no prazo monitorado em painel",
              ],
            },
          ],
        },
        {
          nome: "Saída e feedback",
          tone: "green",
          nos: [
            {
              titulo: "Entrega ao Cliente",
              quem: "R: Líder Op. · A: Dono",
              itens: [
                "Email padrão enviado pelo Líder Op. — modelo fixo",
                "Conteúdo: resultado + próximos passos + prazo de retorno",
                "Confirmação de recebimento registrada no painel",
                "Cliente tem até 5 dias úteis para retorno ou questionamento",
              ],
            },
            {
              titulo: "Encerramento",
              quem: "R: Adv. Resp. · A: Líder Op.",
              itens: [
                "Registro: data de conclusão + responsável + resultado final",
                "Dados alimentam KPIs: prazo, retrabalho, tempo de ciclo",
                "Arquivo na pasta padrão do cliente (estrutura padronizada)",
                "Retenção obrigatória: 5 anos — norma OAB",
              ],
            },
            {
              titulo: "Aprendizado",
              quem: "R: Líder Op. · A: Dono",
              itens: [
                'Casos com retrabalho documentados como "Lição" no painel',
                "Revisão mensal: quais POPs precisam de atualização",
                "Dono recebe relatório de evolução quinzenalmente",
                "Lições alimentam atualização do playbook da área",
              ],
            },
          ],
        },
      ],
      etapas: ["Triagem", "Abertura", "Atribuição", "Execução", "Revisão", "Entrega", "Encerramento"],
      gim: [
        {
          key: "gargalo",
          label: "Gargalo original",
          tone: "red",
          titulo: "Revisão 100% centralizada no dono",
          texto:
            "Caroline aprovava triagem, execução, revisão e entrega. A capacidade de entrega da área dependia da disponibilidade dela — não de um sistema.",
        },
        {
          key: "intervencao",
          label: "Intervenção CORE",
          tone: "yellow",
          titulo: "Adv. Sênior assume revisão (sem 8)",
          texto:
            "Critério de qualidade documentado no checklist permite que o Sênior aprove sem perder padrão. Dono só em decisões excepcionais e estratégicas.",
        },
        {
          key: "meta",
          label: "Meta — semana 16",
          tone: "green",
          titulo: "Dono fora do fluxo operacional diário",
          texto:
            "Caroline aprova apenas 3 atividades: comunicação com cliente, entrega formal e decisões excepcionais. Operação funciona por sistema.",
        },
      ],
      origem: "report",
    },
  ],
  okrs: [
    {
      pilar: "operacao",
      label: "Operação",
      role: "principal",
      meta: "OKR 1 — Operação · Pilar principal",
      objetivo: "Estruturar o sistema de entrega para operar com padrão, sem depender do dono",
      progressoPct: 52,
      progressoTone: "yellow",
      krs: [
        {
          numero: 1,
          texto: "Documentar 100% dos processos críticos de entrega com responsável, checklist e critério de qualidade",
          alvoLabel: "Meta: 3/3 até sem 10",
          atualLabel: "Atual: 2 / 3 processos",
          progressoPct: 66,
          tone: "yellow",
        },
        {
          numero: 2,
          texto: "Reduzir taxa de retrabalho de ~40% para no máximo 10% até a semana 12 do ciclo",
          alvoLabel: "Meta: ≤ 10% · Prazo: sem 12",
          atualLabel: "Atual: 24%",
          progressoPct: 53,
          tone: "yellow",
        },
        {
          numero: 3,
          texto: "Adv. Sênior assumindo revisão de qualidade de forma autônoma, sem intervenção do dono",
          alvoLabel: "Meta: concluído sem 10",
          atualLabel: "Em transição",
          progressoPct: 80,
          tone: "yellow",
        },
        {
          numero: 4,
          texto: "90% das entregas dentro do prazo acordado com o cliente (KPI revisado semanalmente)",
          alvoLabel: "Meta: ≥ 90% · Prazo: sem 16",
          atualLabel: "Atual: 74%",
          progressoPct: 44,
          tone: "orange",
        },
      ],
      origem: "report",
    },
    {
      pilar: "gestao",
      label: "Gestão",
      role: "secundario",
      meta: "OKR 2 — Gestão · Pilar secundário",
      objetivo: "Implantar sistema de gestão com indicadores reais que elimine tomada de decisão por percepção",
      progressoPct: 67,
      progressoTone: "yellow",
      krs: [
        {
          numero: 1,
          texto: "Definir e ativar 5 KPIs operacionais com frequência de revisão semanal e responsável por cada um",
          alvoLabel: "Meta atingida — sem 4",
          atualLabel: "Atual: 5 / 5",
          progressoPct: 100,
          tone: "green",
        },
        {
          numero: 2,
          texto: "Realizar 100% das 4 reuniões quinzenais com pauta estruturada, ata registrada e desvios corrigidos",
          alvoLabel: "Meta: 4/4 · Próxima: 26 jul",
          atualLabel: "Atual: 2 / 4 reuniões",
          progressoPct: 50,
          tone: "yellow",
        },
        {
          numero: 3,
          texto: "Dono tomando 100% das decisões operacionais recorrentes com base em dado — eliminando decisão por urgência",
          alvoLabel: "Meta: ≥ 95% · Prazo: sem 16",
          atualLabel: "Atual: ~55%",
          progressoPct: 37,
          tone: "orange",
        },
      ],
      origem: "report",
    },
  ],
  kpis: {
    rows: [
      { nome: "Taxa de retrabalho", pilar: "operacao", pilarLabel: "Operação", pilarTone: "red", formula: "Casos reabertos ÷ Total concluídos", meta: "≤ 10%", baseline: "~40%", atual: "24%", atualTone: "orange", frequencia: "Semanal", responsavel: "Líder Op." },
      { nome: "Prazo de entrega", pilar: "operacao", pilarLabel: "Operação", pilarTone: "red", formula: "Entregas no prazo ÷ Total de entregas", meta: "≥ 90%", baseline: "~62%", atual: "74%", atualTone: "orange", frequencia: "Semanal", responsavel: "Líder Op." },
      { nome: "Tempo médio de ciclo", pilar: "operacao", pilarLabel: "Operação", pilarTone: "red", formula: "Média dias: abertura → conclusão do caso", meta: "≤ 45 dias", baseline: "~68 dias", atual: "~58 dias", atualTone: "orange", frequencia: "Mensal", responsavel: "Líder Op." },
      { nome: "Processos documentados", pilar: "operacao", pilarLabel: "Operação", pilarTone: "red", formula: "POPs com responsável e checklist ÷ Total mapeado", meta: "3 / 3", baseline: "0 / 3", atual: "2 / 3", atualTone: "orange", frequencia: "Por sprint", responsavel: "Consultor" },
      { nome: "Reuniões com ata", pilar: "gestao", pilarLabel: "Gestão", pilarTone: "amber", formula: "Reuniões realizadas com ata aprovada ÷ Total previsto", meta: "4 / 4", baseline: "0%", atual: "2 / 4", atualTone: "orange", frequencia: "Quinzenal", responsavel: "Dono" },
      { nome: "Decisões com critério", pilar: "gestao", pilarLabel: "Gestão", pilarTone: "amber", formula: "Decisões com base em dado ÷ Total de decisões operacionais", meta: "≥ 95%", baseline: "~20%", atual: "~55%", atualTone: "orange", frequencia: "Mensal", responsavel: "Dono" },
      { nome: "Margem bruta", pilar: "gestao", pilarLabel: "Financeiro", pilarTone: "yellow", formula: "(Receita − Custo direto) ÷ Receita × 100", meta: "≥ 28%", baseline: "17.8%", atual: "19.2%", atualTone: "orange", frequencia: "Mensal", responsavel: "Financeiro" },
    ],
    resumo: "7 indicadores · Atualização semanal ou mensal conforme frequência",
    chipLabel: "Ativos desde sem 4",
    chipTone: "yellow",
  },
  raci: {
    colunas: [
      { key: "jr", label: "Adv. Jr.", sub: null, isDono: false },
      { key: "resp", label: "Adv. Resp.", sub: null, isDono: false },
      { key: "senior", label: "Adv. Sênior", sub: null, isDono: false },
      { key: "lider", label: "Líder Op.", sub: null, isDono: false },
      { key: "dono", label: "Dono / Caroline", sub: null, isDono: true },
      { key: "cliente", label: "Cliente", sub: null, isDono: false },
    ],
    linhas: [
      { atividade: "Triagem de demanda", pilar: "operacao", pilarLabel: "Operação", celulas: { jr: "R", resp: "I", senior: "I", lider: "A", dono: "I", cliente: "I" }, valida: true },
      { atividade: "Abertura e registro do processo", pilar: "operacao", pilarLabel: "Operação", celulas: { jr: "R", resp: "A", senior: "I", lider: "I", dono: "I", cliente: "I" }, valida: true },
      { atividade: "Atribuição de responsável", pilar: "operacao", pilarLabel: "Operação", celulas: { jr: "I", resp: "I", senior: "I", lider: "A", dono: "C", cliente: "I" }, valida: true },
      { atividade: "Execução do caso", pilar: "operacao", pilarLabel: "Operação", celulas: { jr: "I", resp: "R", senior: "C", lider: "A", dono: "I", cliente: "I" }, valida: true },
      { atividade: "Revisão de qualidade antes da entrega", pilar: "operacao", pilarLabel: "Operação", celulas: { jr: "I", resp: "C", senior: "R", lider: "A", dono: "I", cliente: "I" }, valida: true },
      { atividade: "Comunicação formal com cliente", pilar: "operacao", pilarLabel: "Operação", celulas: { jr: "I", resp: "C", senior: "I", lider: "R", dono: "A", cliente: "I" }, valida: true },
      { atividade: "Entrega formal ao cliente", pilar: "operacao", pilarLabel: "Operação", celulas: { jr: "I", resp: "C", senior: "I", lider: "R", dono: "A", cliente: "I" }, valida: true },
      { atividade: "Registro de encerramento + KPIs", pilar: "operacao", pilarLabel: "Operação", celulas: { jr: "I", resp: "R", senior: "I", lider: "A", dono: "I", cliente: "I" }, valida: true },
      { atividade: "Reunião quinzenal de gestão", pilar: "gestao", pilarLabel: "Gestão", celulas: { jr: "I", resp: "I", senior: "I", lider: "C", dono: "R", cliente: "I" }, valida: false },
      { atividade: "Revisão e atualização de processos", pilar: "gestao", pilarLabel: "Gestão", celulas: { jr: "I", resp: "C", senior: "C", lider: "R", dono: "A", cliente: "I" }, valida: true },
      { atividade: "Monitoramento semanal de KPIs", pilar: "gestao", pilarLabel: "Gestão", celulas: { jr: "I", resp: "I", senior: "I", lider: "R", dono: "A", cliente: "I" }, valida: true },
      { atividade: "Decisões operacionais excepcionais", pilar: "gestao", pilarLabel: "Gestão", celulas: { jr: "I", resp: "C", senior: "C", lider: "C", dono: "A", cliente: "I" }, valida: true },
    ],
    alerta: "Caroline como A em 5/12 atividades (início: 7) · Meta sem 16: ≤ 3",
    alertaTone: "orange",
    regras:
      "Regras inegociáveis: toda atividade tem exatamente 1 R e 1 A. Dono como A em todas as linhas é sinal de centralização — corrija antes de avançar. A transferência de aprovação só ocorre quando o processo está documentado e o responsável treinado no critério.",
  },
  decisao: {
    titulo: "Por que Blueprint, OKR e RACI — e não outros instrumentos",
    colunas: [
     
      {
        label: "OKR define o que vai ser medido",
        tone: "yellow",
        texto:
          "KPIs sem objetivo perdem ancoragem — viram planilha que ninguém usa. Os OKRs garantem que cada indicador existe porque ataca uma perda real identificada no diagnóstico.",
        destaque:
          "Retrabalho de 40% gerou KR de redução a 10%. Zero KPIs geraram KR de ativar 5. A ligação é direta e auditável.",
      },
      {
        label: "RACI elimina a ambiguidade",
        tone: "red",
        texto:
          "Centralização não acontece porque o dono quer controlar — acontece porque ninguém sabe quem decide o quê. O RACI torna explícito quem aprova cada atividade, removendo a necessidade de escalar ao dono por default.",
        destaque:
          "",
      },
    ],
  },
};
