import { Diagnostico } from "./diagnosticos";

export const diagnosticoMarketingCompleto: Diagnostico = {
  id: "marketing",
  titulo: "Diagnóstico de Marketing",
  subtitulo: "Maturidade, Posicionamento & Geração de Demanda",
  descricao: "Avalia clareza estratégica, capacidade de gerar demanda qualificada, posicionamento de marca, integração com vendas e eficiência na transformação de atenção em crescimento sustentável.",
  instrucoes: "Use a escala de 1-5 para responder cada afirmação. Este diagnóstico não mede esforço, mede estrutura.",
  cor: "from-pink-500 to-rose-600",
  blocos: [
    // =============================================
    // BLOCO 1: DIREÇÃO ESTRATÉGICA
    // =============================================
    {
      id: "mkt_direcao",
      titulo: "Direção Estratégica de Marketing",
      descricao: "Clareza de objetivos e alinhamento ao crescimento",
      perguntas: [
        {
          id: "mkt_direcao_1",
          texto: "Existe um objetivo claro de marketing alinhado ao crescimento do negócio.",
          tipo: "escala",
          obrigatoria: true
        },
        {
          id: "mkt_direcao_2",
          texto: "O marketing sabe exatamente qual resultado precisa gerar.",
          tipo: "escala",
          obrigatoria: true
        },
        {
          id: "mkt_direcao_3",
          texto: "Existe clareza entre branding, performance e geração de receita.",
          tipo: "escala",
          obrigatoria: true
        },
        {
          id: "mkt_direcao_4",
          texto: "As ações de marketing seguem uma estratégia — não apenas ideias pontuais.",
          tipo: "escala",
          obrigatoria: true
        },
        {
          id: "mkt_direcao_5",
          texto: "Sabemos o papel do marketing nos próximos 12 meses.",
          tipo: "escala",
          obrigatoria: true
        },
        // Dados objetivos
        {
          id: "mkt_objetivo_principal",
          texto: "Qual é o objetivo principal do marketing hoje?",
          tipo: "texto",
          placeholder: "Ex: Gerar leads qualificados, fortalecer marca, lançar produto...",
          obrigatoria: true
        },
        {
          id: "mkt_meta_principal",
          texto: "Qual é a meta principal do marketing?",
          tipo: "escolha_unica",
          opcoes: ["Leads", "MQLs", "Vendas diretas", "Redução de CAC", "Awareness/Marca", "Outro"],
          obrigatoria: true
        },
        {
          id: "mkt_horizonte",
          texto: "Qual horizonte estratégico é analisado atualmente?",
          tipo: "escolha_unica",
          opcoes: ["3 meses", "6 meses", "12 meses", "Sem horizonte definido"],
          obrigatoria: true
        }
      ]
    },

    // =============================================
    // BLOCO 2: POSICIONAMENTO & MARCA
    // =============================================
    {
      id: "mkt_posicionamento",
      titulo: "Posicionamento, Marca & Proposta de Valor",
      descricao: "Clareza de diferenciação e percepção de mercado",
      perguntas: [
        {
          id: "mkt_pos_1",
          texto: "Nossa proposta de valor é clara e diferenciada.",
          tipo: "escala",
          obrigatoria: true
        },
        {
          id: "mkt_pos_2",
          texto: "O público entende rapidamente o que fazemos.",
          tipo: "escala",
          obrigatoria: true
        },
        {
          id: "mkt_pos_3",
          texto: "A marca transmite autoridade e confiança.",
          tipo: "escala",
          obrigatoria: true
        },
        {
          id: "mkt_pos_4",
          texto: "Existe coerência entre discurso, identidade visual e entrega.",
          tipo: "escala",
          obrigatoria: true
        },
        {
          id: "mkt_pos_5",
          texto: "O marketing fortalece o valor percebido — não apenas gera leads.",
          tipo: "escala",
          obrigatoria: true
        },
        {
          id: "mkt_pos_6",
          texto: "Sabemos para quem não queremos vender.",
          tipo: "escala",
          obrigatoria: true
        },
        {
          id: "mkt_pos_7",
          texto: "O posicionamento é consistente em todos os canais.",
          tipo: "escala",
          obrigatoria: true
        },
        // Dados objetivos
        {
          id: "mkt_publico_alvo",
          texto: "Qual é o público-alvo principal?",
          tipo: "texto",
          placeholder: "Descreva seu público principal...",
          obrigatoria: true
        },
        {
          id: "mkt_icp_definido",
          texto: "O ICP (Ideal Customer Profile) está definido?",
          tipo: "sim_nao",
          obrigatoria: true
        },
        {
          id: "mkt_diferencial",
          texto: "Qual é o diferencial competitivo percebido pelo cliente?",
          tipo: "texto",
          placeholder: "O que o cliente vê como seu diferencial...",
          obrigatoria: true
        }
      ]
    },

    // =============================================
    // BLOCO 3: AQUISIÇÃO & CANAIS
    // =============================================
    {
      id: "mkt_canais",
      titulo: "Estratégia de Aquisição & Canais",
      descricao: "Diversificação, priorização e eficiência de canais",
      perguntas: [
        {
          id: "mkt_canais_1",
          texto: "Sabemos exatamente quais canais usamos.",
          tipo: "escala",
          obrigatoria: true
        },
        {
          id: "mkt_canais_2",
          texto: "Conhecemos o papel de cada canal no funil.",
          tipo: "escala",
          obrigatoria: true
        },
        {
          id: "mkt_canais_3",
          texto: "Não dependemos de um único canal.",
          tipo: "escala",
          obrigatoria: true
        },
        {
          id: "mkt_canais_4",
          texto: "Os canais são escolhidos por retorno, não por tendência.",
          tipo: "escala",
          obrigatoria: true
        },
        {
          id: "mkt_canais_5",
          texto: "Existe priorização clara de canais.",
          tipo: "escala",
          obrigatoria: true
        },
        {
          id: "mkt_canais_6",
          texto: "Testes e otimizações fazem parte da rotina.",
          tipo: "escala",
          obrigatoria: true
        },
        {
          id: "mkt_canais_7",
          texto: "Sabemos quais canais escalam e quais não.",
          tipo: "escala",
          obrigatoria: true
        },
        // Dados objetivos - Top 3 canais
        {
          id: "mkt_top3_canais",
          texto: "Quais são os Top 3 canais de aquisição e suas % aproximadas?",
          tipo: "lista",
          placeholder: "Ex: Google Ads (40%)",
          ajuda: "Informe cada canal com seu percentual aproximado",
          obrigatoria: true
        },
        {
          id: "mkt_canal_principal_vendas",
          texto: "Qual é o canal principal de geração de vendas?",
          tipo: "texto",
          placeholder: "Ex: Indicação, Google Ads, Instagram...",
          obrigatoria: true
        }
      ]
    },

    // =============================================
    // BLOCO 4: GERAÇÃO DE DEMANDA
    // =============================================
    {
      id: "mkt_demanda",
      titulo: "Geração de Demanda & Qualificação",
      descricao: "Volume, qualidade e alinhamento com vendas",
      perguntas: [
        {
          id: "mkt_demanda_1",
          texto: "O marketing gera leads de forma consistente.",
          tipo: "escala",
          obrigatoria: true
        },
        {
          id: "mkt_demanda_2",
          texto: "Existe definição clara do que é um lead qualificado.",
          tipo: "escala",
          obrigatoria: true
        },
        {
          id: "mkt_demanda_3",
          texto: "O marketing entende o impacto da qualidade do lead em vendas.",
          tipo: "escala",
          obrigatoria: true
        },
        {
          id: "mkt_demanda_4",
          texto: "Leads chegam com expectativa correta.",
          tipo: "escala",
          obrigatoria: true
        },
        {
          id: "mkt_demanda_5",
          texto: "O volume de leads sustenta o crescimento esperado.",
          tipo: "escala",
          obrigatoria: true
        },
        {
          id: "mkt_demanda_6",
          texto: "Existe alinhamento entre marketing e vendas sobre qualidade.",
          tipo: "escala",
          obrigatoria: true
        },
        {
          id: "mkt_demanda_7",
          texto: "O marketing responde por parte do resultado comercial.",
          tipo: "escala",
          obrigatoria: true
        },
        // Dados objetivos
        {
          id: "mkt_leads_mes",
          texto: "Quantos leads são gerados por mês?",
          tipo: "numero",
          placeholder: "0",
          sufixo: "leads/mês",
          obrigatoria: true
        },
        {
          id: "mkt_leads_qualificados_pct",
          texto: "Qual % dos leads são qualificados?",
          tipo: "percentual",
          placeholder: "0%",
          obrigatoria: true
        },
        {
          id: "mkt_meta_leads",
          texto: "Qual é a meta de leads por mês?",
          tipo: "numero",
          placeholder: "0",
          sufixo: "leads/mês",
          obrigatoria: false
        },
        {
          id: "mkt_conversao_lead_venda",
          texto: "Qual é a taxa de conversão Lead → Venda?",
          tipo: "percentual",
          placeholder: "0%",
          obrigatoria: true
        }
      ]
    },

    // =============================================
    // BLOCO 5: CONTEÚDO & AUTORIDADE
    // =============================================
    {
      id: "mkt_conteudo",
      titulo: "Conteúdo, Comunicação & Autoridade",
      descricao: "Linha editorial, consistência e impacto",
      perguntas: [
        {
          id: "mkt_conteudo_1",
          texto: "Existe uma linha editorial definida.",
          tipo: "escala",
          obrigatoria: true
        },
        {
          id: "mkt_conteudo_2",
          texto: "O conteúdo reforça posicionamento e autoridade.",
          tipo: "escala",
          obrigatoria: true
        },
        {
          id: "mkt_conteudo_3",
          texto: "Sabemos por que produzimos cada tipo de conteúdo.",
          tipo: "escala",
          obrigatoria: true
        },
        {
          id: "mkt_conteudo_4",
          texto: "Existe consistência de publicação.",
          tipo: "escala",
          obrigatoria: true
        },
        {
          id: "mkt_conteudo_5",
          texto: "Conteúdo gera conversas, não apenas alcance.",
          tipo: "escala",
          obrigatoria: true
        },
        {
          id: "mkt_conteudo_6",
          texto: "A comunicação educa o mercado.",
          tipo: "escala",
          obrigatoria: true
        },
        {
          id: "mkt_conteudo_7",
          texto: "O marketing não depende apenas de anúncios.",
          tipo: "escala",
          obrigatoria: true
        },
        // Dados objetivos
        {
          id: "mkt_formatos",
          texto: "Quais são os principais formatos de conteúdo utilizados?",
          tipo: "escolha_multipla",
          opcoes: [
            "Posts em redes sociais",
            "Blog/Artigos",
            "Vídeos (YouTube/Reels)",
            "Podcasts",
            "E-books/Whitepapers",
            "Webinars/Lives",
            "Newsletter",
            "Cases de sucesso",
            "Outro"
          ],
          obrigatoria: true
        },
        {
          id: "mkt_frequencia_pub",
          texto: "Qual é a frequência média de publicação?",
          tipo: "escolha_unica",
          opcoes: [
            "Diária",
            "3-5x por semana",
            "1-2x por semana",
            "Quinzenal",
            "Mensal",
            "Esporádica/Sem padrão"
          ],
          obrigatoria: true
        }
      ]
    },

    // =============================================
    // BLOCO 6: PERFORMANCE & MÉTRICAS
    // =============================================
    {
      id: "mkt_performance",
      titulo: "Performance, Dados & Métricas",
      descricao: "Clareza de métricas e tomada de decisão baseada em dados",
      perguntas: [
        {
          id: "mkt_perf_1",
          texto: "Métricas relevantes estão claras.",
          tipo: "escala",
          obrigatoria: true
        },
        {
          id: "mkt_perf_2",
          texto: "O marketing é acompanhado por dados.",
          tipo: "escala",
          obrigatoria: true
        },
        {
          id: "mkt_perf_3",
          texto: "Sabemos o custo real de gerar um cliente.",
          tipo: "escala",
          obrigatoria: true
        },
        {
          id: "mkt_perf_4",
          texto: "Decisões são tomadas com base em números.",
          tipo: "escala",
          obrigatoria: true
        },
        {
          id: "mkt_perf_5",
          texto: "Resultados são analisados com regularidade.",
          tipo: "escala",
          obrigatoria: true
        },
        {
          id: "mkt_perf_6",
          texto: "Métricas de vaidade não guiam decisões.",
          tipo: "escala",
          obrigatoria: true
        },
        // Dados objetivos
        {
          id: "mkt_cac",
          texto: "Qual é o CAC médio (Custo de Aquisição de Cliente)?",
          tipo: "moeda",
          placeholder: "R$ 0",
          ajuda: "Se não souber, deixe em branco",
          obrigatoria: false
        },
        {
          id: "mkt_investimento_mensal",
          texto: "Qual é o investimento mensal em marketing?",
          tipo: "moeda",
          placeholder: "R$ 0",
          obrigatoria: true
        },
        {
          id: "mkt_roi",
          texto: "Qual é o ROI estimado do marketing?",
          tipo: "texto",
          placeholder: "Ex: 3x, 5x, não mensuramos...",
          ajuda: "Retorno sobre o investimento em marketing",
          obrigatoria: false
        }
      ]
    },

    // =============================================
    // BLOCO 7: INTEGRAÇÃO MARKETING & VENDAS
    // =============================================
    {
      id: "mkt_integracao",
      titulo: "Integração Marketing & Vendas",
      descricao: "Alinhamento, SLA e feedback entre áreas",
      perguntas: [
        {
          id: "mkt_integ_1",
          texto: "Marketing e vendas possuem metas conectadas.",
          tipo: "escala",
          obrigatoria: true
        },
        {
          id: "mkt_integ_2",
          texto: "Existe SLA entre marketing e vendas.",
          tipo: "escala",
          obrigatoria: true
        },
        {
          id: "mkt_integ_3",
          texto: "O feedback de vendas retorna ao marketing.",
          tipo: "escala",
          obrigatoria: true
        },
        {
          id: "mkt_integ_4",
          texto: "Ajustes são feitos com base no desempenho comercial.",
          tipo: "escala",
          obrigatoria: true
        },
        {
          id: "mkt_integ_5",
          texto: "Existe clareza de responsabilidade entre as áreas.",
          tipo: "escala",
          obrigatoria: true
        },
        // Dados objetivos
        {
          id: "mkt_sla_formal",
          texto: "Existe SLA formal entre marketing e vendas?",
          tipo: "sim_nao",
          obrigatoria: true
        },
        {
          id: "mkt_freq_alinhamento",
          texto: "Qual é a frequência de alinhamento entre marketing e vendas?",
          tipo: "escolha_unica",
          opcoes: [
            "Diária",
            "Semanal",
            "Quinzenal",
            "Mensal",
            "Esporádica",
            "Não existe"
          ],
          obrigatoria: true
        }
      ]
    },

    // =============================================
    // BLOCO 8: TIME & EXECUÇÃO
    // =============================================
    {
      id: "mkt_time",
      titulo: "Time, Processos & Execução",
      descricao: "Estrutura, papéis e capacidade operacional",
      perguntas: [
        {
          id: "mkt_time_1",
          texto: "Existe um time de marketing definido.",
          tipo: "escala",
          obrigatoria: true
        },
        {
          id: "mkt_time_2",
          texto: "Papéis e responsabilidades são claros.",
          tipo: "escala",
          obrigatoria: true
        },
        {
          id: "mkt_time_3",
          texto: "Processos estão documentados.",
          tipo: "escala",
          obrigatoria: true
        },
        {
          id: "mkt_time_4",
          texto: "A operação não depende de pessoas-chave.",
          tipo: "escala",
          obrigatoria: true
        },
        {
          id: "mkt_time_5",
          texto: "O time consegue sustentar crescimento.",
          tipo: "escala",
          obrigatoria: true
        },
        {
          id: "mkt_time_6",
          texto: "Existe liderança clara no marketing.",
          tipo: "escala",
          obrigatoria: true
        },
        // Dados objetivos - Estrutura do time
        {
          id: "mkt_estrutura_estrategia",
          texto: "Quantas pessoas atuam em Estratégia de Marketing?",
          tipo: "numero",
          placeholder: "0",
          sufixo: "pessoa(s)",
          obrigatoria: true
        },
        {
          id: "mkt_estrutura_conteudo",
          texto: "Quantas pessoas atuam em Conteúdo?",
          tipo: "numero",
          placeholder: "0",
          sufixo: "pessoa(s)",
          obrigatoria: true
        },
        {
          id: "mkt_estrutura_trafego",
          texto: "Quantas pessoas atuam em Tráfego/Performance?",
          tipo: "numero",
          placeholder: "0",
          sufixo: "pessoa(s)",
          obrigatoria: true
        },
        {
          id: "mkt_estrutura_design",
          texto: "Quantas pessoas atuam em Design?",
          tipo: "numero",
          placeholder: "0",
          sufixo: "pessoa(s)",
          obrigatoria: true
        },
        {
          id: "mkt_estrutura_gestao",
          texto: "Quantas pessoas atuam em Gestão de Marketing?",
          tipo: "numero",
          placeholder: "0",
          sufixo: "pessoa(s)",
          obrigatoria: true
        }
      ]
    },

    // =============================================
    // BLOCO 9: EFICIÊNCIA & ESCALA
    // =============================================
    {
      id: "mkt_escala",
      titulo: "Eficiência, Escala & Sustentabilidade",
      descricao: "Capacidade de crescer sem aumentar o caos",
      perguntas: [
        {
          id: "mkt_escala_1",
          texto: "O marketing é escalável.",
          tipo: "escala",
          obrigatoria: true
        },
        {
          id: "mkt_escala_2",
          texto: "Crescer não aumenta o caos operacional.",
          tipo: "escala",
          obrigatoria: true
        },
        {
          id: "mkt_escala_3",
          texto: "Sabemos onde estão os gargalos.",
          tipo: "escala",
          obrigatoria: true
        },
        {
          id: "mkt_escala_4",
          texto: "O marketing suporta o crescimento do negócio.",
          tipo: "escala",
          obrigatoria: true
        },
        {
          id: "mkt_escala_5",
          texto: "Existe clareza do próximo nível.",
          tipo: "escala",
          obrigatoria: true
        }
      ]
    },

    // =============================================
    // BLOCO 10: MATURIDADE & FUTURO
    // =============================================
    {
      id: "mkt_maturidade",
      titulo: "Maturidade & Futuro do Marketing",
      descricao: "Visão de evolução e urgência estratégica",
      perguntas: [
        {
          id: "mkt_mat_1",
          texto: "Temos visão clara do marketing que precisamos construir.",
          tipo: "escala",
          obrigatoria: true
        },
        {
          id: "mkt_mat_2",
          texto: "Sabemos o que precisa mudar agora.",
          tipo: "escala",
          obrigatoria: true
        },
        {
          id: "mkt_mat_3",
          texto: "Conhecemos nossas alavancas de crescimento.",
          tipo: "escala",
          obrigatoria: true
        },
        {
          id: "mkt_mat_4",
          texto: "O marketing está no nível exigido pelo negócio.",
          tipo: "escala",
          obrigatoria: true
        },
        {
          id: "mkt_mat_5",
          texto: "Existe urgência estratégica.",
          tipo: "escala",
          obrigatoria: true
        }
      ]
    }
  ],

  // =============================================
  // MATERIAIS SOLICITADOS
  // =============================================
  materiais: [
    { id: "mat_mkt_plano", categoria: "Estratégia", nome: "Plano de Marketing", descricao: "Documento com estratégias, metas e cronograma de marketing", obrigatorio: false },
    { id: "mat_mkt_icp", categoria: "Estratégia", nome: "ICP / Persona", descricao: "Definição do cliente ideal e personas de compra", obrigatorio: false },
    { id: "mat_mkt_brandbook", categoria: "Posicionamento", nome: "Brandbook / Manual de Marca", descricao: "Identidade visual, tom de voz e diretrizes de comunicação", obrigatorio: false },
    { id: "mat_mkt_metricas", categoria: "Performance", nome: "Dashboard de Métricas", descricao: "Relatórios ou prints dos indicadores acompanhados", obrigatorio: false },
    { id: "mat_mkt_calendario", categoria: "Conteúdo", nome: "Calendário Editorial", descricao: "Planejamento de conteúdo e publicações", obrigatorio: false },
    { id: "mat_mkt_funil", categoria: "Funil", nome: "Funil de Marketing/Vendas", descricao: "Representação visual do funil e taxas de conversão", obrigatorio: false }
  ]
};
