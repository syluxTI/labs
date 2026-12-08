/**
 * Sample devolutiva report for Tech Distribuidora (test client).
 * Use as dummy data in tests and development.
 *
 * Company: Tech Distribuidora (c0000000-0000-0000-0000-000000000001)
 * Session: 8b3cea54-eb0b-4002-a2c0-7a81f047aacb
 * Generated: 2026-03-12 by claude-opus-4-6
 */
import type { AiInsightsReport } from "@/types/devolutiva";

export const SAMPLE_DEVOLUTIVA: AiInsightsReport = {
  version: 1,
  generated_at: "2026-03-12T18:30:00.000Z",
  model: "claude-opus-4-6",
  report: {
    capa: {
      empresa: "Tech Distribuidora",
      subtitulo: "Insight 360° Estratégico — Diagnóstico de Maturidade Empresarial",
      marca: "BRL Vanguard",
      data: "2026-03-12",
    },
    perfil_empresa: {
      descricao:
        "Tech Distribuidora é uma empresa com 1 ano de atuação no segmento de distribuição, com faturamento declarado de R$ 1/mês e 1 colaborador registrado. Apesar da estrutura enxuta informada no cadastro, as respostas do diagnóstico indicam operação com processos formalizados, equipe comercial estruturada e estrutura organizacional com múltiplos níveis, o que sugere desatualização dos dados cadastrais em relação à operação real. A meta de faturamento anual para 2026 foi reduzida para R$ 1/ano, representando queda de 91,7% em relação ao faturamento anual atual de R$ 12, o que indica momento de revisão de expectativas ou reestruturação. O score geral de 51% posiciona a empresa no estágio Em Desenvolvimento, com polarização significativa entre áreas comerciais mais maduras e gestão financeira ainda sem controles básicos.",
      proprietario: "Não informado",
      faturamento_medio: "R$ 1/mês (R$ 12/ano)",
      segmento: "Distribuição",
      momento_estrategico:
        "Consolidação e estruturação de controles financeiros internos",
      localizacao: "Não informado",
      classificacao_geral: "Em Desenvolvimento (3.05)",
      classificacao_nivel: "em_desenvolvimento",
      citacao:
        "Uma operação que já pensa como empresa estruturada, mas precisa alinhar seus controles financeiros à ambição comercial que demonstra.",
    },
    resumo_executivo: {
      titulo: "Resumo Executivo",
      descricao:
        "Tech Distribuidora apresenta score geral de 51%, classificada como Em Desenvolvimento, com polarização acentuada entre áreas que já funcionam com alguma estrutura e uma gestão financeira que opera sem controles básicos. A área Financeira é o gargalo principal com índice de prioridade 7.0, quase o dobro do terceiro colocado. Vendas e Marketing apresentam bases sólidas que permitem evolução rápida assim que a visibilidade financeira estiver estabelecida.",
      pontos_chave: [
        "A gestão financeira opera sem DRE, sem conhecimento de custos fixos e variáveis, e com demonstrações desatualizadas — a empresa não tem visibilidade sobre a rentabilidade real do negócio. A prioridade imediata é implantar controles financeiros básicos antes de qualquer iniciativa de crescimento.",
        "Vendas e Marketing possuem estruturas operacionais sólidas — funil de vendas definido e acompanhado, canais de aquisição mapeados, processo de qualificação de leads implementado. O desafio dessas áreas é conectar a atividade comercial com dados financeiros confiáveis para garantir que cada venda seja rentável.",
        "Processos apresentam uma dualidade: atividades principais estão padronizadas e os gargalos são conhecidos, mas a operação ainda depende de improviso e não suporta crescimento sem perda de controle. A oportunidade é transformar a documentação existente em rotina efetivamente praticada.",
      ],
      nota_media_geral: 3.05,
    },
    priorizacao_matematica: {
      titulo: "Onde Investir Primeiro? A Matemática Responde",
      tabela: [
        {
          area: "Financeiro",
          maturidade: 2.66,
          status: "maior_gap",
          peso: 3,
          gap: 2.34,
          indice: 7.0,
          ranking: 1,
        },
        {
          area: "Vendas/Comercial",
          maturidade: 3.25,
          status: "em_desenvolvimento",
          peso: 3,
          gap: 1.75,
          indice: 5.2,
          ranking: 2,
        },
        {
          area: "Processos",
          maturidade: 2.92,
          status: "alerta",
          peso: 2,
          gap: 2.08,
          indice: 4.2,
          ranking: 3,
        },
        {
          area: "Marketing",
          maturidade: 3.21,
          status: "em_desenvolvimento",
          peso: 2,
          gap: 1.79,
          indice: 3.6,
          ranking: 4,
        },
        {
          area: "Gestão de Pessoas",
          maturidade: 3.21,
          status: "em_desenvolvimento",
          peso: 2,
          gap: 1.79,
          indice: 3.6,
          ranking: 5,
        },
      ],
      foco_estrategico: "Financeiro",
      foco_estrategico_indice: 7.0,
    },
    ranking_urgencia: {
      titulo: "Ranking de Urgência de Intervenção",
      descricao:
        "O Financeiro lidera com índice 7.0, quase o dobro do terceiro colocado, o que indica concentração de risco em uma única área. Vendas/Comercial aparece em segundo porque, apesar de ter score moderado, seu peso alto amplifica qualquer deficiência. Processos ocupa a terceira posição com peso médio mas gap significativo de 2.08, indicando fragilidade na execução operacional que limita a capacidade de crescer.",
      ranking: [
        { area: "Financeiro", indice: 7.0 },
        { area: "Vendas/Comercial", indice: 5.2 },
        { area: "Processos", indice: 4.2 },
        { area: "Marketing", indice: 3.6 },
        { area: "Gestão de Pessoas", indice: 3.6 },
      ],
      insight_estrategico:
        "A sequência Financeiro → Vendas → Processos revela um efeito dominó: sem controles financeiros, a área comercial não consegue avaliar se as vendas são rentáveis, e a operação cresce sem saber se está gerando ou consumindo caixa. Resolver o Financeiro primeiro não é apenas a prioridade matemática — é o que desbloqueia a evolução das duas áreas seguintes. Vendas já possui estrutura de funil e canais, mas precisa de dados financeiros para transformar volume em resultado. Processos precisa de visibilidade de custos para priorizar onde padronizar primeiro.",
    },
    visao_360: {
      titulo: "Visão 360° — Integração entre Áreas",
      diagnostico_geral:
        "Tech Distribuidora opera com uma inversão de maturidade: áreas comerciais e de pessoas apresentam estruturas que indicam ambição de crescimento, enquanto a gestão financeira permanece em estágio de Fragilidade Relevante. O funil de vendas está definido e é acompanhado com frequência, mas a empresa desconhece custos fixos e variáveis e não possui DRE — o que significa que cada venda fecha sem visibilidade sobre a margem real. Processos padronizados coexistem com operação dependente de improviso, indicando que a documentação existe mas não foi integrada à rotina. A conexão mais crítica é entre Vendas e Financeiro: a área comercial sabe quais canais convertem e acompanha o funil, mas não consegue prever faturamento nem avaliar rentabilidade porque faltam dados financeiros básicos.",
      maior_gap: {
        area: "Financeiro",
        nota: 2.66,
        descricao:
          "O gap de 2.34 no Financeiro é o maior do diagnóstico e impacta diretamente todas as demais áreas. Sem controle de custos, precificação e DRE, as decisões comerciais, de processos e de pessoas operam sem base financeira confiável. A empresa faz vendas sem saber se são rentáveis, padroniza processos sem saber quais geram mais custo, e contrata sem visibilidade do impacto no caixa.",
      },
      media_geral: 3.05,
      meta_minima: 3.2,
      radar: [
        { area: "Financeiro", nota: 2.66 },
        { area: "Vendas/Comercial", nota: 3.25 },
        { area: "Processos", nota: 2.92 },
        { area: "Marketing", nota: 3.21 },
        { area: "Gestão de Pessoas", nota: 3.21 },
      ],
    },
    analise_gap: {
      titulo: "Análise de GAP por Área",
      tabela: [
        {
          area: "Financeiro",
          maturidade: 2.66,
          gap: 2.34,
          observacao:
            "O gap é concentrado na ausência de controles fundamentais: custos fixos e variáveis desconhecidos, precificação sem critérios financeiros, demonstrações desatualizadas e decisões financeiras reativas. A empresa conta com faturamento previsível e recorrente e tem um responsável financeiro definido, mas esses pontos fortes não se traduzem em gestão estruturada — o controle é feito por planilha sem organização de custos por produto ou centro de custo. Nenhum documento financeiro foi enviado, o que confirma a ausência de instrumentos formais de acompanhamento.",
        },
        {
          area: "Vendas/Comercial",
          maturidade: 3.25,
          gap: 1.75,
          observacao:
            "O gap se concentra na ponta final do funil e na mensuração de resultados. A estrutura comercial é sólida — funil definido, canais mapeados, padrão de comunicação estabelecido. Porém, a empresa não consegue prever faturamento, não qualifica leads adequadamente, não tem pós-venda estruturado e desconhece o valor do cliente ao longo do tempo. A jornada de compra é percebida como complexa e clientes não indicam novos clientes.",
        },
        {
          area: "Processos",
          maturidade: 2.92,
          gap: 2.08,
          observacao:
            "O gap revela uma cisão entre documentação e execução. Atividades principais seguem padrão definido e os gargalos são conhecidos, mas o crescimento gera confusão operacional, a saída de alguém compromete a operação, e o time não entende o impacto do seu trabalho no todo. As ferramentas atuais não ajudam a operação e o processo depende de improviso, indicando que a padronização existe no papel mas não na rotina diária.",
        },
        {
          area: "Marketing",
          maturidade: 3.21,
          gap: 1.79,
          observacao:
            "O gap está concentrado em diversificação e consistência de posicionamento. Marketing já gera leads de forma consistente, define o que é lead qualificado, decide com base em dados e mantém alinhamento frequente com vendas. Porém, depende exclusivamente de anúncios para gerar demanda, opera com canal único de aquisição e apresenta posicionamento inconsistente entre canais — o que fragiliza a marca e limita o alcance.",
        },
        {
          area: "Gestão de Pessoas",
          maturidade: 3.21,
          gap: 1.79,
          observacao:
            "O gap se concentra no engajamento e reconhecimento efetivo. A empresa possui PDI estruturado, processo seletivo padronizado, avaliação de desempenho periódica e acompanha engajamento e turnover. No entanto, feedbacks são raros, resultados não são reconhecidos, a empresa não consegue reter talentos-chave e ruídos de comunicação não são tratados. A estrutura de gestão de pessoas existe formalmente, mas não gera o resultado esperado na experiência dos colaboradores.",
        },
      ],
    },
    pontos_criticos: {
      titulo: "Pontos Críticos",
      pontos: [
        {
          titulo: "Operação comercial sem visibilidade de margem",
          descricao:
            "A empresa vende sem conhecer custos fixos e variáveis, sem DRE e com precificação que não se baseia em critérios financeiros. A ação imediata é mapear custos por produto e estabelecer preço mínimo com margem de segurança.",
          risco: 9,
          nivel: "CRÍTICO",
        },
        {
          titulo:
            "Dependência de empréstimos com dívidas comprometendo o caixa",
          descricao:
            "A empresa depende de empréstimos bancários para manter o caixa e as dívidas comprometem o caixa mensal, enquanto obrigações financeiras são pagas com atraso. O primeiro passo é criar fluxo de caixa semanal e renegociar prazos de pagamento.",
          risco: 8,
          nivel: "CRÍTICO",
        },
        {
          titulo: "Processos documentados mas não praticados sob pressão",
          descricao:
            "A padronização de atividades coexiste com dependência de improviso — quando o volume cresce ou alguém sai, a operação perde controle. A oportunidade é converter a documentação existente em checklists diários obrigatórios e criar backup para funções críticas.",
          risco: 7,
          nivel: "ALTO",
        },
        {
          titulo: "Marketing concentrado em canal único de aquisição",
          descricao:
            "Toda a geração de demanda depende de anúncios em um único canal. Se esse canal sofrer aumento de custo ou saturação, o pipeline comercial inteiro é comprometido. A ação é testar dois canais alternativos com orçamento limitado nos próximos 60 dias.",
          risco: 7,
          nivel: "ALTO",
        },
        {
          titulo:
            "Retenção de talentos comprometida apesar de estrutura formal de GP",
          descricao:
            "A empresa possui PDI, avaliação de desempenho e estratégia de GP, mas não retém talentos-chave, feedbacks são raros e resultados não são reconhecidos. O próximo passo é implementar rotina quinzenal de feedback e programa simples de reconhecimento.",
          risco: 6,
          nivel: "ALTO",
        },
      ],
    },
    contradicoes: {
      titulo: "Contradições que Travam o Crescimento",
      internas: [
        {
          area: "Financeiro",
          evidencia:
            "Faturamento previsível e recorrente (nota máxima) coexiste com decisões financeiras reativas (nota mínima), demonstrações desatualizadas (nota mínima) e ausência de planejamento financeiro.",
          interpretacao:
            "A receita chega de forma previsível, mas a empresa não aproveita essa previsibilidade para estruturar controles. O responsável financeiro está definido, mas opera sem ferramentas ou processos que transformem informação disponível em gestão efetiva.",
        },
        {
          area: "Vendas/Comercial",
          evidencia:
            "Funil de vendas definido e acompanhado com frequência (notas máximas) mas a empresa não consegue prever faturamento (nota mínima) e não conhece suas taxas de conversão.",
          interpretacao:
            "A estrutura comercial existe e é monitorada, mas sem métricas de conversão e sem conexão com dados financeiros, o funil opera como ferramenta de organização e não como instrumento de previsão. A empresa acompanha as etapas sem medir os resultados.",
        },
        {
          area: "Processos",
          evidencia:
            "Atividades principais seguem padrão definido e a operação funciona sem depender de memória (notas máximas), mas crescimento gera confusão operacional, a saída de alguém compromete a operação e o processo depende de improviso (todas notas mínimas).",
          interpretacao:
            "A empresa possui padrões documentados para a operação normal, mas esses padrões não resistem a variações de volume ou de equipe. A padronização é superficial — funciona na rotina mas não sustenta exceções, picos de demanda ou transições de pessoal.",
        },
      ],
      cruzadas: [
        {
          area_a: "Vendas/Comercial",
          area_b: "Financeiro",
          evidencia:
            "Vendas declara que a margem é protegida com consciência e que entende o impacto de descontos, mas Financeiro revela que a empresa desconhece custos fixos e variáveis, não tem DRE e precifica sem critérios financeiros.",
          risco: "A equipe comercial acredita proteger margem sem ter dados reais de custo — os descontos podem estar sendo concedidos sobre uma margem que já é insuficiente sem que ninguém perceba.",
        },
        {
          area_a: "Marketing",
          area_b: "Vendas/Comercial",
          evidencia:
            "Marketing declara que o volume e a qualidade dos leads sustentam o crescimento esperado e que gera leads de forma consistente, mas Vendas indica que os leads chegam desqualificados (nota mínima) e clientes não indicam novos clientes.",
          risco: "A geração de demanda funciona em volume mas não em qualidade — Marketing entrega quantidade enquanto Vendas precisa de qualificação, gerando desperdício de esforço comercial e frustração do time.",
        },
      ],
      percepcao_inflada: [
        {
          area: "Gestão de Pessoas",
          pontos_criticos:
            "A empresa avalia como nota máxima itens como PDI estruturado, processo seletivo padronizado, avaliação de desempenho periódica, estratégia de GP alinhada ao negócio e acompanhamento de engajamento — mas simultaneamente atribui nota mínima à frequência de feedbacks, ao reconhecimento de resultados e à capacidade de reter talentos-chave.",
          impacto:
            "As estruturas formais de gestão de pessoas existem no papel e nos sistemas, mas não estão gerando resultado no dia a dia. A empresa pode estar investindo em processos de GP que não entregam engajamento real, o que explica a dificuldade de retenção apesar da sofisticação declarada.",
        },
        {
          area: "Processos",
          pontos_criticos:
            "Gargalos são declarados como conhecidos (nota máxima), o time não vive em modo reativo (nota máxima) e erros não são recorrentes (nota máxima), mas o time não sabe o que é esperado dele (nota mínima), as áreas não sabem o que entregam e recebem (nota mínima) e as ferramentas não ajudam a operação (nota mínima).",
          impacto:
            "A percepção de que a operação está sob controle mascara fragilidades na comunicação interna e na integração entre áreas. A operação atual pode funcionar por esforço individual das pessoas-chave, não por estrutura — o que ficará evidente quando houver crescimento ou rotatividade.",
        },
      ],
    },
    diagnostico_completo: {
      titulo: "Diagnóstico Completo: Risco → Causa → Solução",
      tabela: [
        {
          ponto_critico: "Ausência de controles financeiros básicos",
          risco_principal:
            "Vendas sem visibilidade de rentabilidade — a empresa pode estar operando com prejuízo não detectado",
          causa_raiz:
            "Gestão financeira concentrada em planilha sem estrutura de custos, sem DRE e sem categorização de despesas por produto ou centro de custo",
          solucao_imediata:
            "Criar DRE mensal simplificado em planilha com três categorias: receitas, custos variáveis por produto/serviço e custos fixos. Levantar todas as saídas dos últimos 3 meses e categorizar uma a uma para ter a primeira foto financeira confiável.",
        },
        {
          ponto_critico: "Precificação desconectada de custos reais",
          risco_principal:
            "Cada venda pode estar gerando prejuízo sem que a empresa perceba",
          causa_raiz:
            "Custos fixos e variáveis desconhecidos e preços definidos sem base financeira",
          solucao_imediata:
            "Listar todos os produtos/serviços e mapear o custo direto de cada um. Calcular margem de contribuição e ajustar a tabela de preços imediatamente para qualquer item com margem abaixo de 30% sobre custos variáveis.",
        },
        {
          ponto_critico:
            "Dependência de canal único de aquisição em Marketing",
          risco_principal:
            "Perda ou encarecimento do canal principal compromete toda a geração de demanda",
          causa_raiz:
            "Marketing opera taticamente bem no canal atual mas não diversificou a estratégia de aquisição",
          solucao_imediata:
            "Identificar dois canais alternativos com base nos dados existentes de origem de leads. Alocar 20% do orçamento de marketing para testes nesses canais por 60 dias e medir custo por lead qualificado em cada um.",
        },
        {
          ponto_critico: "Processos documentados mas não operacionalizados",
          risco_principal:
            "Crescimento ou saída de pessoas desestabiliza a operação imediatamente",
          causa_raiz:
            "Padronização criada como documentação sem rotina diária de checklist e acompanhamento",
          solucao_imediata:
            "Selecionar as 5 atividades mais críticas do negócio e criar checklist diário obrigatório para cada uma. Designar um responsável substituto para cada função crítica e documentar as perguntas mais frequentes como base de conhecimento.",
        },
        {
          ponto_critico: "Estrutura de GP formal sem engajamento real",
          risco_principal:
            "Investimento em processos de RH que não retêm talentos e não geram desempenho",
          causa_raiz:
            "Ferramentas formais implementadas sem rotina de feedback e reconhecimento que as conecte ao dia a dia",
          solucao_imediata:
            "Implementar rotina quinzenal de one-on-one entre líder e cada membro da equipe com pauta mínima estruturada. Criar programa simples de reconhecimento mensal vinculado a resultados concretos em reunião de equipe.",
        },
      ],
      acao_imediata_30_dias:
        "Implementar DRE mensal simplificado em planilha. Levantar e categorizar todas as receitas e despesas dos últimos 3 meses. Mapear custo direto de cada produto/serviço e calcular margem de contribuição. Qualquer produto com margem abaixo de 30% deve ter o preço revisado imediatamente. Esta ação única desbloqueia as decisões de todas as demais áreas.",
    },
    objetivos_anuais: {
      titulo: "Construir Base Financeira e Integrar Operação",
      objetivo_anual:
        "Estabelecer controles financeiros que garantam visibilidade de rentabilidade e integrar a operação comercial e de processos com dados financeiros confiáveis, permitindo crescimento sustentável com decisões baseadas em fatos",
      key_results: [
        {
          id: "KR1",
          descricao:
            "Implementar DRE mensal com margem por produto mapeada para 100% do portfólio",
          meta: "DRE atualizado até dia 10 de cada mês com margem calculada para cada produto/serviço",
          prazo: "M3",
        },
        {
          id: "KR2",
          descricao:
            "Reduzir concentração de receita em canal único de aquisição",
          meta: "Máximo 60% das vendas originadas no canal principal, com pelo menos 2 canais ativos",
          prazo: "M6",
        },
        {
          id: "KR3",
          descricao:
            "Conectar pipeline comercial com projeção financeira mensal",
          meta: "Variação máxima de 20% entre faturamento previsto e realizado por 3 meses consecutivos",
          prazo: "M9",
        },
        {
          id: "KR4",
          descricao:
            "Operacionalizar processos críticos com checklist e backup de pessoas",
          meta: "5 processos críticos com checklist diário e responsável substituto designado",
          prazo: "M6",
        },
      ],
      kpis: [
        {
          nome: "DRE Mensal Atualizado",
          meta: "100% dos meses com DRE fechado até dia 10",
        },
        {
          nome: "Margem de Contribuição Média",
          meta: "Mínimo 30% sobre custos variáveis",
        },
        {
          nome: "Diversificação de Canais",
          meta: "Máximo 60% de receita no canal principal",
        },
        {
          nome: "Precisão de Forecast",
          meta: "Variação máxima de 20% entre previsto e realizado",
        },
      ],
    },
    cronograma: {
      titulo: "Plano de Ação em 5 Fases Sequenciais",
      fases: [
        {
          fase: 1,
          nome: "Montar DRE e mapear custos por produto",
          periodo: "M1-M2",
          foco: "Levantar todas as receitas e despesas dos últimos 3 meses e organizar em DRE simplificado. Mapear custo direto de cada produto/serviço e calcular margem de contribuição. Criar fluxo de caixa semanal para os próximos 90 dias.",
        },
        {
          fase: 2,
          nome: "Revisar precificação e criar rotina financeira mensal",
          periodo: "M2-M3",
          foco: "Ajustar preços de produtos com margem abaixo de 30%. Estabelecer rotina de fechamento financeiro mensal até dia 10. Definir meta qualitativa de reserva de emergência equivalente a 3 meses de custos fixos.",
        },
        {
          fase: 3,
          nome: "Diversificar canais de aquisição e qualificar leads",
          periodo: "M3-M5",
          foco: "Testar dois canais alternativos de aquisição com orçamento controlado. Medir custo por lead qualificado em cada canal. Alinhar critérios de qualificação entre Marketing e Vendas para reduzir desperdício comercial.",
        },
        {
          fase: 4,
          nome: "Operacionalizar processos e criar backups",
          periodo: "M5-M7",
          foco: "Converter os 5 processos mais críticos em checklists diários obrigatórios. Designar responsável substituto para cada função crítica. Criar base de conhecimento com procedimentos e respostas a problemas frequentes.",
        },
        {
          fase: 5,
          nome: "Integrar forecast comercial com projeção financeira",
          periodo: "M7-M9",
          foco: "Conectar o funil de vendas com projeções financeiras mensais usando dados reais acumulados nas fases anteriores. Estabelecer rotina de forecast mensal e avaliar variação entre previsto e realizado. Implementar one-on-ones quinzenais e programa de reconhecimento para endereçar engajamento.",
        },
      ],
    },
    conclusao: {
      titulo: "Conclusão e Próximos Passos",
      descricao:
        "Tech Distribuidora está num momento em que a estrutura comercial e de processos já existe, mas falta a base financeira que dá sustentação a tudo isso. A prioridade dos próximos 9 meses é clara: construir visibilidade financeira primeiro, depois conectar essa visibilidade com as decisões comerciais e operacionais. A empresa tem vantagem competitiva ao já possuir funil de vendas, canais mapeados e processos documentados — o que falta é a camada de dados financeiros que transforma atividade em resultado mensurável. O trabalho de consultoria vai se concentrar em transformar estruturas que existem no papel em rotinas praticadas no dia a dia, com foco em rentabilidade e sustentabilidade antes de qualquer iniciativa de expansão.",
      diretrizes: [
        {
          titulo: "Financeiro Primeiro: Visibilidade Antes de Crescimento",
          descricao:
            "Toda decisão de investimento, contratação ou expansão deve ser precedida por dados financeiros confiáveis. DRE mensal, margem por produto e fluxo de caixa são pré-requisitos para qualquer próximo passo.",
        },
        {
          titulo:
            "Da Documentação à Rotina: Processos que Funcionam sob Pressão",
          descricao:
            "A empresa já possui documentação de processos — o desafio é transformá-la em rotina diária que resista a crescimento, rotatividade e exceções. Checklists, backups e base de conhecimento são os instrumentos desta transição.",
        },
        {
          titulo:
            "Diversificação Controlada: Reduzir Dependência sem Dispersar Foco",
          descricao:
            "Canais de aquisição, fontes de receita e funções operacionais dependem hoje de poucos pontos. A diversificação deve ser gradual e medida — testar, medir retorno, decidir com dados.",
        },
      ],
      resultado_esperado:
        "Em 9 meses, Tech Distribuidora terá DRE mensal atualizado, margem por produto calculada e precificação baseada em custos reais. O funil comercial estará conectado com projeções financeiras, permitindo prever faturamento com margem de erro aceitável. A operação funcionará com checklists e backups que sustentam crescimento sem dependência de improviso.",
    },
  },
};
