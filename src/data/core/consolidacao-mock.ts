/**
 * Demo fallback da tela de Consolidação (Fase 6).
 *
 * Só aparece quando a página não resolve dado real E quem olha pode ver
 * dados de exemplo (staff ou `?demo=1`) — ver `resolveConsolidacaoView`.
 * Vem marcado `source: "mock"` para a UI rotular como exemplo.
 *
 * Os números e textos espelham `docs/core/consolidacao.html` (Palomares
 * Advogados) — a tela construída pode ser comparada lado a lado com a
 * referência de design.
 */

import type { ConsolidacaoViewModel } from "@/lib/core/consolidacao-view";

export const CONSOLIDACAO_MOCK: ConsolidacaoViewModel = {
  source: "mock",
  header: {
    faseLabel: "Fase 6 — Consolidação",
    subtitulo: "Ciclo 1 · Exemplo de como esta tela fica quando o ciclo fecha",
    statusLabel: "Prévia · dados de exemplo",
    statusTone: "neutral",
    chips: ["Ciclo 1", "Fase 6 — Consolidação"],
  },

  evolucao: {
    hero: {
      titulo: "Evolução do Ciclo 1 — Antes, Agora e Projeção",
      texto:
        "Comparativo entre o estado do negócio no início do ciclo (semana 0), o estado atual (semana 9) e a projeção para o fim das 16 semanas com a trajetória atual. Os dados são baseados nos KPIs ativos desde a semana 4.",
    },
    semanaLabel: "Semana 9 de 16",
    indicadores: [
      { nome: "Taxa de retrabalho", pilar: "operacao", pilarLabel: "Operação", antes: "40%", atual: "24%", meta: "≤ 10%", progressoPct: 53, atingiu: false, tone: "orange" },
      { nome: "Prazo de entrega", pilar: "operacao", pilarLabel: "Operação", antes: "62%", atual: "74%", meta: "≥ 90%", progressoPct: 43, atingiu: false, tone: "orange" },
      { nome: "Decisões com critério", pilar: "gestao", pilarLabel: "Gestão", antes: "20%", atual: "55%", meta: "≥ 95%", progressoPct: 47, atingiu: false, tone: "orange" },
      { nome: "Dependência do dono", pilar: "gestao", pilarLabel: "Gestão", antes: "7/12", atual: "5/12", meta: "≤ 3/12", progressoPct: 50, atingiu: false, tone: "orange" },
    ],
    antesDepois: {
      antesTitulo: "Antes — Semana 0",
      depoisTitulo: "Atual — Semana 9",
      depoisChip: { label: "Em andamento", tone: "orange" },
      linhas: [
        { label: "Índice CORE", antes: "2.20 — Instável", antesTone: "red", depois: "Em revisão na sem 16", depoisTone: "neutral", delta: null, deltaTone: "neutral" },
        { label: "Taxa de retrabalho", antes: "~40%", antesTone: "red", depois: "24%", depoisTone: "orange", delta: "↓ 16pp", deltaTone: "green" },
        { label: "Prazo de entrega", antes: "~62%", antesTone: "red", depois: "74%", depoisTone: "orange", delta: "↑ 12pp", deltaTone: "green" },
        { label: "Processos documentados", antes: "0 / 3", antesTone: "red", depois: "2 / 3", depoisTone: "orange", delta: "↑ 2", deltaTone: "green" },
        { label: "KPIs ativos", antes: "0", antesTone: "red", depois: "5 / 5 ✓", depoisTone: "green", delta: null, deltaTone: "green" },
        { label: "Reuniões com pauta e ata", antes: "0 / 4", antesTone: "red", depois: "2 / 4", depoisTone: "orange", delta: "↑ 2", deltaTone: "green" },
        { label: "Decisões com critério", antes: "~20%", antesTone: "red", depois: "~55%", depoisTone: "orange", delta: "↑ 35pp", deltaTone: "green" },
        { label: "Margem bruta", antes: "17.8%", antesTone: "red", depois: "19.2%", depoisTone: "orange", delta: "↑ 1.4pp", deltaTone: "green" },
        { label: "Dependência do dono", antes: "7 / 12 atividades", antesTone: "red", depois: "5 / 12", depoisTone: "orange", delta: "↓ 2", deltaTone: "green" },
        { label: "Tempo médio de ciclo", antes: "~68 dias", antesTone: "red", depois: "~58 dias", depoisTone: "orange", delta: "↓ 10d", deltaTone: "green" },
      ],
    },
    metas:
      "Projeção semana 16 com trajetória atual: retrabalho ≤ 10% · Prazo ≥ 90% · 3/3 processos · 4/4 reuniões · Dependência dono ≤ 3/12 · Margem bruta próxima de 22%",
    pilares: [
      { pilar: "operacao", label: "Operação", papel: "Pilar principal", papelTone: "neutral", tag: "Pilar 1", inicio: 2.2, final: 2.9 },
      { pilar: "gestao", label: "Gestão", papel: "Pilar secundário", papelTone: "neutral", tag: "Pilar 2", inicio: 2.2, final: 2.7 },
      { pilar: "pessoas", label: "Pessoas", papel: "Efeito indireto", papelTone: "yellow", tag: "Efeito", inicio: 2.2, final: 2.3 },
      { pilar: "financeiro", label: "Financeiro", papel: "Validador transversal", papelTone: "yellow", tag: "Validador", inicio: 2.4, final: 2.5 },
    ],
    pilaresLegenda: { inicio: "Início (sem 0)", final: "Atual (sem 9)" },
    impactoCruzado: {
      titulo: "O que a melhora em Operação gera nos outros pilares",
      colunas: [
        {
          pilar: "pessoas",
          label: "Pessoas",
          tone: "green",
          titulo: "Clareza de função sem atacar Pessoas diretamente",
          texto:
            "Com processos documentados e responsabilidades claras no RACI, a ambiguidade de função diminui — mesmo sem atacar Pessoas como pilar, a clareza estrutural melhora. Rotatividade tende a cair porque a equipe sabe o que se espera de cada papel. O problema que parecia ser de motivação era de sistema.",
        },
        {
          pilar: "gestao",
          label: "Financeiro",
          tone: "yellow",
          titulo: "Redução de retrabalho = margem sem mexer em preço",
          texto:
            "Reduzir retrabalho de 40% para 10% significa ~30% das horas técnicas que antes geravam custo sem receita agora são produtivas. Isso impacta diretamente a margem bruta — sem mexer em precificação. A margem já saiu de 17.8% para 19.2% na sem 9, só com a redução do retrabalho.",
        },
        {
          pilar: "receita",
          label: "Receita",
          tone: "blue",
          titulo: "Entrega consistente é o melhor argumento comercial",
          texto:
            "Entrega mais consistente e no prazo é o maior argumento de retenção e indicação. O escritório consegue receber mais demanda sem entrar em caos porque o sistema de entrega está documentado e pode ser escalado. Receita cresce sobre base sólida, não sobre improviso.",
        },
      ],
    },
    direcionamento: {
      titulo: "Direcionamento — Ciclo 2",
      cards: [
        {
          label: "Nova leitura — base para decisão",
          tone: "blue",
          titulo: "Diagnóstico revisado na semana 16",
          texto:
            "O CS realiza novo diagnóstico na sem 16 com base em dado — não em percepção do dono. Score atualizado define prioridade real para o Ciclo 2. A leitura do Ciclo 1 não vale mais: o negócio mudou.",
          itens: [],
        },
        {
          label: "Candidatos ao Ciclo 2",
          tone: "yellow",
          titulo: "Pessoas ou Receita — depende da evolução",
          texto: null,
          itens: [
            "Pessoas — clareza de função e estrutura de RH se Operação estabilizou e rotatividade ainda é problema.",
            "Receita — previsibilidade e conversão se base operacional consolidada e faturamento ainda instável.",
          ],
        },
        {
          label: "Critério de avanço — sem concessão",
          tone: "red",
          titulo: "O que precisa estar feito antes de avançar",
          texto: "Se não atingido: corrige antes de avançar. Ciclo 2 sobre base instável repete o problema.",
          itens: ["3/3 processos documentados", "5 KPIs ativos", "4 reuniões com ata", "Retrabalho ≤ 10%"],
        },
      ],
    },
  },

  pestel: {
    introducao:
      "Mapeamento dos fatores macroambientais que influenciam o setor jurídico e o posicionamento do escritório. Cada dimensão é avaliada por tipo de impacto, grau de relevância, horizonte temporal e nível de controle da empresa sobre o fator.",
    dimensoes: [
      {
        id: "politico",
        letra: "P",
        label: "Política",
        tone: "blue",
        titulo: "Instabilidade institucional, reformas em curso e judicialização crescente da economia brasileira",
        panorama:
          "O Brasil ocupa posição de alta litigiosidade global — mais de 80 milhões de processos ativos no Judiciário (CNJ, 2024). Reformas tributária, trabalhista e administrativa em discussão aumentam a complexidade regulatória e geram demanda contínua por assessoria jurídica preventiva e contenciosa. O ambiente político de incerteza eleva o risco de mudanças abruptas em legislação que afeta diretamente contratos, tributos e relações de trabalho — áreas centrais da atuação de escritórios de médio porte.",
        tipo: { label: "Ameaça e oportunidade", tone: "amber" },
        horizonte: { label: "Médio prazo", tone: "neutral" },
        controle: { label: "Baixo", tone: "red" },
        relevancia: { label: "Alta", tone: "orange", nivel: 4 },
        ameacas: [
          "Volatilidade regulatória exige atualização constante do corpo técnico — custo operacional crescente sem necessariamente gerar receita imediata",
          "Mudanças abruptas em legislação tributária e trabalhista aumentam volume de casos urgentes, pressionando capacidade operacional de escritórios sem processo estruturado",
          "Instabilidade política eleva inadimplência de clientes pessoa jurídica — impacto direto no fluxo de caixa do escritório",
        ],
        oportunidades: [
          "Alta litigiosidade estrutural garante demanda contínua independente do ciclo econômico — o mercado jurídico é anticíclico em parte relevante da sua atuação",
          "Reformas em curso (tributária, trabalhista) geram ciclos de alta demanda preventiva — escritórios posicionados como assessores estratégicos capturam mais valor que os puramente contenciosos",
          "Judicialização crescente amplia o mercado endereçável, especialmente para escritórios com capacidade de entrega escalável",
        ],
        fatores: [],
        fatorCritico: "Reformas tributária e trabalhista aumentam complexidade de casos sem expansão automática de capacidade",
      },
      {
        id: "economico",
        letra: "E",
        label: "Econômica",
        tone: "green",
        titulo: "Pressão inflacionária sobre custos operacionais, inadimplência e acesso a crédito pelas PMEs clientes",
        panorama:
          "A economia brasileira opera com taxa Selic elevada (10.5% a.a. em jul/2025), inflação de serviços pressionada e desaceleração do crescimento das PMEs — principal base de clientes de escritórios como a Palomares Advogados. O custo de pessoal técnico jurídico subiu acima da inflação nos últimos 3 anos, enquanto o preço médio cobrado por hora técnica não acompanhou. O spread entre custo operacional e receita está comprimindo a margem de escritórios de médio porte em todo o país.",
        tipo: { label: "Ameaça", tone: "red" },
        horizonte: { label: "Imediato", tone: "red" },
        controle: { label: "Médio", tone: "orange" },
        relevancia: { label: "Crítica", tone: "red", nivel: 5 },
        ameacas: [
          "Custo de pessoal jurídico cresceu acima da inflação — advogados plenos e sêniores com remuneração 18–35% maior que em 2022, sem reajuste equivalente nas tabelas de honorários (OAB/SP, 2024)",
          "Inadimplência de PMEs atingiu 5.4% em jun/2025 (Serasa) — escritórios com base de clientes PJ expostos a calote de honorários e honorários de sucumbência não recebidos",
          "Selic elevada encarece capital de giro — escritórios sem reserva financeira têm dificuldade de sustentar operação em períodos de baixa captação ou de espera por decisões judiciais",
          "Margem bruta média do setor jurídico de médio porte está entre 28–40% — escritórios abaixo de 25% operam em zona de risco de sustentabilidade (FENACON, 2024)",
        ],
        oportunidades: [
          "Cenário de aperto econômico aumenta demanda por assessoria jurídica em recuperações de crédito, renegociações contratuais e reestruturações — nichos com ticket médio superior ao contencioso tradicional",
          "Escritórios que conseguem precificar com base em custo real por tipo de caso saem de competição por preço e entram em competição por valor — diferencial sustentável em ambiente de margem comprimida",
          "Concentração do mercado favorece escritórios com capacidade de entrega organizada — PMEs migram para fornecedores confiáveis em períodos de crise, reduzindo o número de fornecedores ativos",
        ],
        fatores: [],
        fatorCritico: "Margem comprimida por custo de pessoal e precificação abaixo do custo real — risco de insustentabilidade",
      },
      {
        id: "social",
        letra: "S",
        label: "Social",
        tone: "amber",
        titulo: "Mudança no perfil e expectativa do consumidor jurídico — maior exigência por transparência, prazo e comunicação ativa",
        panorama:
          "O consumidor jurídico — tanto pessoa física quanto PME — passou por uma transformação acelerada de expectativa nos últimos cinco anos. Influenciado pela experiência digital em outros setores (bancário, saúde, varejo), ele passou a exigir visibilidade do status do caso, comunicação proativa sobre andamentos e cumprimento de prazos como requisito mínimo — não como diferencial. Pesquisas do setor indicam que 67% dos clientes que abandonam um escritório jurídico citam comunicação deficiente ou atraso como motivo principal (ABJ, 2023).",
        tipo: { label: "Ameaça e oportunidade", tone: "amber" },
        horizonte: { label: "Imediato", tone: "red" },
        controle: { label: "Alto", tone: "green" },
        relevancia: { label: "Alta", tone: "orange", nivel: 4 },
        ameacas: [
          "Churn por falta de comunicação é o principal motivo de perda de cliente em escritórios de médio porte — e não é percebido pelo escritório como problema até a saída do cliente",
          "Avaliações negativas em plataformas digitais (Google, OAB, redes sociais) têm impacto direto na captação de novos clientes — escritórios com entrega inconsistente são expostos de forma crescente",
          "Expectativa de resposta em até 4 horas úteis virou padrão de mercado em segmento jurídico — escritórios sem triagem estruturada perdem oportunidades de conversão e geram percepção de descaso",
        ],
        oportunidades: [
          "Em mercados de relacionamento como o jurídico, reputação é o principal ativo de aquisição — mais eficiente do que qualquer canal pago. Escritórios com entrega consistente têm NPS alto e capturam indicações recorrentes",
          'Posicionamento como escritório "que cumpre o que promete" é diferencial real em mercado onde a maioria opera com comunicação informal e prazos não monitorados',
          "Crescimento da demanda por assessoria jurídica preventiva em PMEs abre espaço para contratos recorrentes (mensalidades) — modelo mais previsível e rentável que o contencioso por êxito",
        ],
        fatores: [],
        fatorCritico: "67% dos clientes que abandonam um escritório citam comunicação deficiente — churn silencioso e prevenível",
      },
      {
        id: "tecnologico",
        letra: "T",
        label: "Tecnológica",
        tone: "yellow",
        titulo: "Adoção de IA, automação jurídica e processos digitais redefine o custo e a capacidade de entrega do setor",
        panorama:
          "O mercado de legal tech brasileiro cresceu 34% em 2024 (Radar Legal Tech Brasil, 2024). Ferramentas de inteligência artificial para pesquisa jurisprudencial, geração de peças, controle de prazos e análise de contratos estão sendo adotadas por escritórios de todos os portes. Escritórios que integram tecnologia com processo estruturado reduzem custo por caso em 25–40% sem reduzir qualidade. Aqueles que tentam implementar tecnologia sobre processos não documentados relatam baixo aproveitamento e abandono das ferramentas em menos de 6 meses (FGV Direito SP, 2024).",
        tipo: { label: "Oportunidade", tone: "green" },
        horizonte: { label: "Médio prazo", tone: "neutral" },
        controle: { label: "Médio", tone: "orange" },
        relevancia: { label: "Alta", tone: "orange", nivel: 4 },
        ameacas: [
          "Escritórios concorrentes que adotam IA para pesquisa e automação de peças reduzem custo por caso e podem praticar preços menores ou ampliar margem — vantagem competitiva crescente",
          "Plataformas de legal tech focadas em pequenas causas (trabalhista, cível) começam a substituir escritórios de médio porte em casos de menor complexidade — compressão da base de clientes",
          "Ritmo de atualização tecnológica exige investimento contínuo em treinamento — equipes sem cultura de processo têm maior resistência à adoção de ferramentas digitais",
        ],
        oportunidades: [
          "Escritórios com processo documentado e KPIs de tempo de ciclo ativos são os que melhor aproveitam ferramentas de automação — sabem onde implementar e o que medir como resultado",
          "Automação de etapas repetitivas (abertura de processo, comunicação padrão, alerta de prazo) libera horas técnicas para trabalho de maior valor — expansão de capacidade sem contratação proporcional",
          "Adoção de software de gestão processual integrado a dashboard de KPIs permite escalar o modelo de monitoramento sem aumentar carga do Líder Operacional",
        ],
        fatores: [],
        fatorCritico: "IA jurídica reduz custo por caso em 25–40% em escritórios com processo documentado — pré-requisito interno",
      },
      {
        id: "ambiental",
        letra: "E",
        label: "Ecológica",
        tone: "green",
        titulo: "Digitalização do Judiciário e tendência de operação remota reduzem dependência de estrutura física e ampliam alcance geográfico",
        panorama:
          "O processo eletrônico é hoje o padrão dominante no Judiciário brasileiro. O PJe (Processo Judicial Eletrônico) opera em 97% dos tribunais federais e em 89% dos estaduais (CNJ, 2024). Audiências por videoconferência se consolidaram pós-pandemia como modalidade aceita inclusive em varas de família e cível. Isso elimina barreiras geográficas para atuação e reduz custos de deslocamento, mas exige que a operação interna seja 100% digitalizada e documentada para funcionar de forma distribuída.",
        tipo: { label: "Oportunidade", tone: "green" },
        horizonte: { label: "Estrutural", tone: "neutral" },
        controle: { label: "Alto", tone: "green" },
        relevancia: { label: "Média", tone: "amber", nivel: 3 },
        ameacas: [
          "Digitalização elimina vantagem de localidade — escritórios de outras cidades ou de grande porte com estrutura digital podem competir nos mesmos clientes e processos sem presença local",
          "Ambiente totalmente digital reduz margens de informalidade e exige documentação precisa de todas as etapas do processo — falhas ficam registradas e são rastreáveis",
          "Falha em sistemas digitais (PJe instável, problemas de conectividade) pode causar perda de prazo sem possibilidade de alegar justificativa aceita pelo tribunal",
        ],
        oportunidades: [
          "Escritórios com operação 100% digital podem atender clientes em qualquer praça sem custo incremental de deslocamento — expansão de mercado sem expansão de estrutura física",
          "Redução de custo com espaço físico, deslocamento e materiais — escritórios jurídicos digitais têm custo fixo estruturalmente menor do que os tradicionais, melhorando margem sem reajuste de tabela",
          "Possibilidade de modelo híbrido: equipe parcialmente remota sem impacto na qualidade de entrega, desde que o processo esteja documentado e os KPIs monitorados digitalmente",
        ],
        fatores: [],
        fatorCritico: "Processo eletrônico em 97% dos tribunais elimina barreiras geográficas — expansão sem custo incremental de estrutura",
      },
      {
        id: "legal",
        letra: "L",
        label: "Legislação",
        tone: "orange",
        titulo: "LGPD, regulamentação da OAB e responsabilidade civil por erro jurídico — obrigações que exigem rastreabilidade e controle interno",
        panorama:
          "O escritório de advocacia opera sob tripla camada de obrigação legal: o Código de Ética e Disciplina da OAB (Res. 02/2015), a Lei Geral de Proteção de Dados (LGPD — Lei 13.709/2018) e o Código Civil para responsabilidade civil por dano causado a cliente. Além disso, a Resolução CNJ 454/2022 estabelece obrigações de transparência para escritórios que atuam em processos com financiamento de terceiros. Qualquer perda de prazo processual pode ensejar reclamação disciplinar na OAB e ação indenizatória do cliente.",
        tipo: { label: "Ameaça", tone: "red" },
        horizonte: { label: "Imediato", tone: "red" },
        controle: { label: "Alto", tone: "green" },
        relevancia: { label: "Crítica", tone: "red", nivel: 5 },
        ameacas: [
          "Perda de prazo processual configura responsabilidade civil do advogado (art. 186 CC) — o cliente pode requerer indenização equivalente ao benefício perdido, incluindo honorários de sucumbência não recebidos",
          "LGPD exige que o escritório saiba exatamente quais dados de clientes e partes processa, onde estão armazenados, por quanto tempo e quem tem acesso — sem processo de abertura e encerramento padronizado, isso é impossível de auditar",
          "OAB pode aplicar penalidades que vão de censura a suspensão e exclusão dos quadros por negligência, imprudência ou imperícia — reputação e licença de operação em risco",
          "Reclamações disciplinares e ações indenizatórias são públicas e indexadas — impacto reputacional que vai além do caso específico e afeta a captação de novos clientes",
        ],
        oportunidades: [
          "Escritórios com sistema de gestão de prazo auditável e política formal de LGPD se posicionam como mais seguros para clientes corporativos — diferencial crescente em contratos de assessoria continuada",
          "Adequação à LGPD pode ser oferecida como serviço adicional ao cliente PJ — escritórios que dominam a própria adequação têm credibilidade para assessorar clientes no mesmo processo",
          "Conformidade demonstrável (relatórios de auditoria, controle de acesso, registros de encerramento) é fator de confiança em processos de licitação e contratos com grandes empresas e setor público",
        ],
        fatores: [],
        fatorCritico: "Perda de prazo = responsabilidade civil e risco OAB — exposição ativa a cada processo sem controle formal de prazo",
      },
    ],
    sintese: {
      titulo: "Síntese PESTEL — Palomares Advogados · Jul 2025",
      texto: null,
    },
    recomendacoes: [],
    fontes: ["CNJ 2024", "ABJ 2023", "Serasa jun/2025", "FENACON 2024", "FGV Direito SP 2024", "Radar Legal Tech Brasil 2024"],
    geradoEm: null,
  },

  parecer: {
    hero: {
      titulo: "Parecer Executivo — Conclusão do Ciclo 1",
      cliente: "Palomares Advogados · Caroline Palomares",
      meta: [
        { label: "Período", valor: "02 jul – 22 out 2025", tone: "neutral" },
        { label: "Duração", valor: "16 semanas", tone: "neutral" },
        { label: "Pilares", valor: "Operação · Gestão", tone: "neutral" },
        { label: "Índice CORE inicial", valor: "2.20 — Instável", tone: "red" },
        { label: "Índice CORE final", valor: "3.35 — Estruturando", tone: "green" },
        { label: "Recomendação", valor: "Avançar para Ciclo 2", tone: "yellow" },
      ],
    },
    status: [
      { label: "Taxa de retrabalho", valor: "9%", meta: "Meta ≤ 10% ✓", atingiu: true, tone: "green" },
      { label: "Prazo de entrega", valor: "91%", meta: "Meta ≥ 90% ✓", atingiu: true, tone: "green" },
      { label: "Processos documentados", valor: "3/3", meta: "Meta 3/3 ✓", atingiu: true, tone: "green" },
      { label: "Reuniões com ata", valor: "4/4", meta: "Meta 4/4 ✓", atingiu: true, tone: "green" },
      { label: "Dependência do dono", valor: "3/12", meta: "Meta ≤ 3/12 ✓", atingiu: true, tone: "green" },
    ],
    resolvido: [
      "Fluxo de entrega documentado — 3 processos críticos com responsável, checklist e critério de aceite em cada etapa",
      "Retrabalho reduzido de 40% para 9% — causa raiz era ausência de critério de qualidade antes da entrega",
      "Revisão de qualidade transferida para Adv. Sênior — dono saiu do fluxo operacional de aprovação de entregas",
      "5 KPIs ativos com responsável e frequência definida — negócio passou a operar com dado, não com percepção",
      "Prazo de entrega de 62% para 91% — alerta 72h implantado e monitoramento semanal ativo",
      "Dependência do dono de 7/12 para 3/12 atividades — Líder Operacional assumiu triagem, execução e monitoramento",
      "Rotina de gestão implantada — 4 reuniões quinzenais realizadas com pauta, ata e encaminhamentos registrados",
      "Margem bruta de 17.8% para 21.4% — melhora por eliminação de horas improdutivas de retrabalho",
    ],
    pendente: [
      "Precificação baseada em custo real por tipo de caso — margem ainda abaixo do benchmark do setor (28–40%). Requer mapeamento de custo por hora técnica real, hoje inexistente",
      "Estrutura de Pessoas — clareza de função melhorou via RACI, mas liderança do Líder Operacional, política de desempenho e critério de progressão não foram tocados neste ciclo",
      "Adequação formal à LGPD — processo de encerramento e arquivo estruturado, mas política de acesso a dados, termo de consentimento e registro de tratamento ainda não formalizados",
      "Previsibilidade de receita — faturamento ainda 100% dependente de novos casos. Modelo de assessoria preventiva com recorrência não foi estruturado — candidato ao Ciclo 2 ou 3",
    ],
    leitura: [
      "A Palomares Advogados chegou ao Ciclo 1 com um problema estrutural clássico de escritórios em crescimento: a operação cresceu sobre a competência individual da Caroline, não sobre um sistema. Ela era o ponto de aprovação, de controle e de conhecimento de praticamente tudo — o que funcionava porque a equipe era pequena, mas tornava o crescimento impossível sem aumentar a dependência dela proporcionalmente.",
      "O que o ciclo revelou na prática foi que o problema não era falta de comprometimento da equipe. Era ausência de critério. O Adv. Sênior não revisava os casos porque não existia um checklist que dissesse o que \"aprovado\" significava. O retrabalho não era descuido — era consequência natural de quem executa sem saber exatamente o que o aprovador vai exigir. Documentar o processo não foi burocracia: foi transferir o conhecimento que estava na cabeça da Caroline para o sistema.",
      "Dois movimentos merecem destaque como conquistas reais do ciclo. O primeiro foi a aceitação da Caroline em sair do fluxo de revisão. Esse foi o momento mais difícil do ciclo — não tecnicamente, mas emocionalmente. Donos de escritório jurídico têm identidade profunda com a qualidade das entregas, e delegar a revisão pareceu inicialmente um risco. A virada aconteceu quando o critério foi documentado e ela pôde ver que o Sênior estava aprovando com o mesmo padrão que ela usaria. A confiança no sistema substituiu a necessidade de controle direto.",
      "O segundo foi a adoção real dos KPIs. Em muitos escritórios, indicadores são implantados mas não mudam a tomada de decisão — viram planilha que ninguém usa. Aqui foi diferente: nas reuniões quinzenais, a Caroline passou a chegar com perguntas baseadas nos números, não em percepção. \"O tempo de ciclo subiu essa semana — o que aconteceu?\" é uma pergunta que não existia há quatro meses. Esse é o sinal mais confiável de que o sistema de gestão foi internalizado.",
      "O que fica pendente não é falha do ciclo — é consequência da escolha correta de escopo. Precificação, estrutura de Pessoas e previsibilidade de receita são problemas reais, mas não podiam ser atacados com a operação no estado em que estava. Tentar resolver margem sem saber o custo real por caso, ou estruturar Pessoas sem ter processo de entrega documentado, seria construir em areia. O Ciclo 1 construiu o chão. O Ciclo 2 tem onde pisar.",
    ],
    leituraMeta: "Semana 16 · Out 2025",
    recomendacao: {
      pilaresCandidatos: {
        titulo: "Pessoas (principal) + Financeiro — Precificação (secundário)",
        texto:
          "A estrutura de Pessoas está madura o suficiente para receber intervenção direta: há processo documentado, RACI definido e Líder Operacional com autonomia crescente. O próximo passo natural é estruturar liderança, critério de desempenho e política de progressão — sem o que o Líder Op. não tem como crescer de forma sustentável. Financeiro como secundário endereça especificamente precificação — o subcritério mais crítico (1.5) e com maior impacto direto em margem.",
      },
      criteriosEntrada: [
        "Retrabalho ≤ 10% por pelo menos 4 semanas consecutivas",
        "Prazo de entrega ≥ 88% mantido sem intervenção do consultor",
        "Os 3 processos documentados sendo executados sem desvio",
        "Reunião quinzenal mantida de forma autônoma pela Caroline",
        "Dependência do dono ≤ 3/12 atividades estabilizada",
      ],
      foraDoEscopo: [
        "Estrutura de marketing ou captação — Receita só entra quando Operação e Pessoas estiverem estabilizadas",
        "Tecnologia jurídica (IA, automação) — investimento antes de processo consolidado gera retorno baixo",
        "Expansão de equipe — contratar sobre estrutura instável multiplica o problema, não a solução",
        "Adequação completa à LGPD — pode avançar como projeto paralelo, fora do ciclo principal",
      ],
    },
    alerta:
      "O principal risco pós-ciclo não é técnico — é regressão. Sistemas implantados sem internalização cultural voltam ao padrão anterior em 60 a 90 dias. Os sinais de regressão a monitorar no período entre ciclos: Caroline voltando a aprovar casos que o Sênior já deveria aprovar; reuniões quinzenais sendo canceladas ou acontecendo sem ata; KPIs sendo atualizados com atraso ou deixando de ser debatidos. Se qualquer um desses sinais aparecer antes do início do Ciclo 2, o CS deve ser acionado imediatamente — não na próxima reunião agendada.",
    assinatura: {
      posicionamento:
        "O escritório que entrou no Ciclo 1 operava por reputação e por energia da Caroline. O que sai do Ciclo 1 tem as duas coisas — e também tem sistema. A diferença é que agora a qualidade não depende de ela estar disponível: depende de o processo ser seguido. Esse é o único tipo de crescimento que não quebra quando a demanda aumenta.",
      consultor: "Consultor CORE",
      pilares: "Operação · Gestão",
      cliente: "Palomares Advogados",
      responsavelCliente: "Caroline Palomares",
      dataEncerramento: "22 out 2025",
      proximaEtapa: "Diagnóstico Ciclo 2 · nov 2025",
      encerrado: true,
    },
  },
};
