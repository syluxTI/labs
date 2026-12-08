// Planejamento — standalone capstone module surfaced on the Maestro dashboard.
// Generates a personalized 30-day implementation PDF from the student's
// attendee_profile + every submission + social analyses across Manuais 1-4.
// Not tied to any bloco; stored in activity_submissions with sentinel
// day/bloco values.

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { fetchMaestroBusinessProfile, fetchWorkspaceMemberIds } from "../_shared/profile.ts";
import { fetchMetricsContext, METRICS_PROMPT_RULE } from "../_shared/maestro-metrics-context.ts";
import {
  type AnthropicTool,
  callAnthropicTool as callAnthropicToolStreaming,
} from "../_shared/anthropic-tool.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");

const ACTIVITY_KEY = "maestro-planejamento";
const ACTIVITY_DAY = 0;
const ACTIVITY_BLOCO_ID = 0;
const MODEL = "claude-sonnet-4-6";

// Must match src/lib/maestro/planejamento-sources.ts. Deno can't import from
// src/, so the list is duplicated here.
const SOURCE_KEYS = [
  "bloco-2-audit-10-dimensoes",
  "bloco-2-iceberg-mapping",
  "bloco-3-missao",
  "bloco-3-visao",
  "bloco-3-valores",
  "bloco-3-golden-circle",
  "bloco-4-posicionamento",
  "bloco-4-cinco-formas",
  "bloco-5-brand-story",
  "bloco-5-tom-de-voz",
  "bloco-5-personalidade",
  "bloco-6-touchpoints",
  "bloco-6-jornada-cliente",
  "bloco-7-calendario-conteudo",
  "bloco-8-perfil-pessoal",
  "bloco-8-zmot-reveal",
  "bloco-9-impacto-branding",
  "mkt-bloco-1-diagnostico-empresario",
  "mkt-bloco-2-atrito-jornada",
  "mkt-bloco-3-swot",
  "mkt-bloco-4-canais-midia",
  "mkt-bloco-4-ia-anuncios",
  "mkt-bloco-5-isca-digital",
  "mkt-bloco-5-oferta-irresistivel",
  "mkt-bloco-5-stack-marketing",
  "mkt-bloco-5-email-nutricao",
  "mkt-bloco-7-dashboard",
  "vendas-bloco-1-mapa-consciencia",
  "vendas-bloco-1-organograma",
  "vendas-bloco-3-icp",
  "vendas-bloco-5-eisenhower",
  "vendas-bloco-5-proxima-contratacao",
  "vendas-bloco-5-time-comercial",
  "vendas-bloco-6-mapa-objecoes",
  "vendas-bloco-6-stack-tecnologia",
  "vendas-bloco-9-mql-sql-sla",
  "vendas-bloco-9-playbook-diagnostico",
  "vendas-bloco-10-regua-relacionamento",
];

const SOURCE_LABELS: Record<string, string> = {
  "bloco-2-audit-10-dimensoes": "Auditoria 10 Dimensoes de Marca",
  "bloco-2-iceberg-mapping": "Iceberg da Marca",
  "bloco-3-missao": "Missao",
  "bloco-3-visao": "Visao",
  "bloco-3-valores": "Valores",
  "bloco-3-golden-circle": "Golden Circle",
  "bloco-4-posicionamento": "Posicionamento",
  "bloco-4-cinco-formas": "Cinco Formas de Diferenciacao",
  "bloco-5-brand-story": "Brand Story",
  "bloco-5-tom-de-voz": "Tom de Voz",
  "bloco-5-personalidade": "Personalidade de Marca",
  "bloco-6-touchpoints": "Touchpoints",
  "bloco-6-jornada-cliente": "Jornada do Cliente",
  "bloco-7-calendario-conteudo": "Calendario de Conteudo",
  "bloco-8-perfil-pessoal": "Perfil Pessoal do Empresario",
  "bloco-8-zmot-reveal": "ZMOT - Presenca Digital",
  "bloco-9-impacto-branding": "Impacto do Branding",
  "mkt-bloco-1-diagnostico-empresario": "Diagnostico do Empresario",
  "mkt-bloco-2-atrito-jornada": "Atrito na Jornada",
  "mkt-bloco-3-swot": "SWOT",
  "mkt-bloco-4-canais-midia": "Canais de Midia",
  "mkt-bloco-4-ia-anuncios": "IA para Anuncios",
  "mkt-bloco-5-isca-digital": "Isca Digital",
  "mkt-bloco-5-oferta-irresistivel": "Oferta Irresistivel",
  "mkt-bloco-5-stack-marketing": "Stack de Marketing",
  "mkt-bloco-5-email-nutricao": "E-mail de Nutricao",
  "mkt-bloco-7-dashboard": "Dashboard de Marketing",
  "vendas-bloco-1-mapa-consciencia": "Mapa de Consciencia Comercial",
  "vendas-bloco-1-organograma": "Organograma",
  "vendas-bloco-3-icp": "ICP - Perfil de Cliente Ideal",
  "vendas-bloco-5-eisenhower": "Matriz de Eisenhower",
  "vendas-bloco-5-proxima-contratacao": "Proxima Contratacao",
  "vendas-bloco-5-time-comercial": "Time Comercial",
  "vendas-bloco-6-mapa-objecoes": "Mapa de Objecoes",
  "vendas-bloco-6-stack-tecnologia": "Stack de Tecnologia (Vendas)",
  "vendas-bloco-9-mql-sql-sla": "MQL/SQL/SLA",
  "vendas-bloco-9-playbook-diagnostico": "Playbook Diagnostico",
  "vendas-bloco-10-regua-relacionamento": "Regua de Relacionamento",
};

// Scope per source key — must match src/lib/maestro/activity-scopes.ts and
// the matching SOURCE_SCOPES table in supabase/functions/maestro-playbook.
// Used to filter activity_submissions when the caller passes `_product_id`:
// product-scope sources must match product_id, business-scope must match
// the parent company_id (BRL-295), user-scope is unfiltered.
type SourceScope = "user" | "business" | "product";
const SOURCE_SCOPES: Record<string, SourceScope> = {
  "bloco-2-audit-10-dimensoes": "product",
  "bloco-2-iceberg-mapping": "product",
  "bloco-3-missao": "business",
  "bloco-3-visao": "business",
  "bloco-3-valores": "business",
  "bloco-3-golden-circle": "product",
  "bloco-4-posicionamento": "product",
  "bloco-4-cinco-formas": "product",
  "bloco-5-brand-story": "product",
  "bloco-5-tom-de-voz": "product",
  "bloco-5-personalidade": "product",
  "bloco-6-touchpoints": "product",
  "bloco-6-jornada-cliente": "product",
  "bloco-7-calendario-conteudo": "product",
  "bloco-8-perfil-pessoal": "user",
  "bloco-8-zmot-reveal": "user",
  "bloco-9-impacto-branding": "product",
  "mkt-bloco-1-diagnostico-empresario": "product",
  "mkt-bloco-2-atrito-jornada": "product",
  "mkt-bloco-3-swot": "product",
  "mkt-bloco-4-canais-midia": "product",
  "mkt-bloco-4-ia-anuncios": "product",
  "mkt-bloco-5-isca-digital": "product",
  "mkt-bloco-5-oferta-irresistivel": "product",
  "mkt-bloco-5-stack-marketing": "business",
  "mkt-bloco-5-email-nutricao": "product",
  "mkt-bloco-7-dashboard": "business",
  "vendas-bloco-1-mapa-consciencia": "business",
  "vendas-bloco-1-organograma": "business",
  "vendas-bloco-3-icp": "product",
  "vendas-bloco-5-eisenhower": "business",
  "vendas-bloco-5-proxima-contratacao": "business",
  "vendas-bloco-5-time-comercial": "business",
  "vendas-bloco-6-mapa-objecoes": "product",
  "vendas-bloco-6-stack-tecnologia": "business",
  "vendas-bloco-9-mql-sql-sla": "product",
  "vendas-bloco-9-playbook-diagnostico": "product",
  "vendas-bloco-10-regua-relacionamento": "product",
};

// Three tool definitions for parallel structured output. The full Planejamento
// is sliced into three sections — frame (identity/diagnostico/marca/prioridades),
// plan (4 weeks + KPIs), ops (people/stack/comms/risks/etc.). Each tool runs
// in its own Anthropic call via Promise.all, so wall time = max of three short
// calls rather than sum of one big one. This is the same pattern Playbook uses
// to fit comfortably inside the Supabase gateway's ~150s window.
//
// Frame: identity, diagnostico, marca, prioridades, ativos_status, apendice, coverage_note.
const SUBMIT_FRAME_TOOL = {
  name: "submit_frame",
  description:
    "Submete o esqueleto estrategico do Planejamento: identidade da empresa, diagnostico, marca em uma pagina, prioridades, status dos ativos, glossario e nota de cobertura.",
  input_schema: {
    type: "object",
    required: [
      "empresa",
      "diagnostico",
      "marca_uma_pagina",
      "prioridades",
      "ativos_status",
      "apendice",
      "coverage_note",
    ],
    properties: {
      empresa: {
        type: "object",
        required: ["nome", "segmento", "empresario"],
        properties: {
          nome: { type: "string" },
          segmento: { type: "string" },
          empresario: { type: "string" },
        },
      },
      diagnostico: {
        type: "object",
        required: ["paragrafos", "grande_aposta", "como_usar"],
        properties: {
          paragrafos: {
            type: "array",
            items: { type: "string" },
            minItems: 3,
            maxItems: 3,
          },
          grande_aposta: { type: "string" },
          como_usar: {
            type: "array",
            items: { type: "string" },
            minItems: 3,
            maxItems: 3,
          },
        },
      },
      marca_uma_pagina: {
        type: "object",
        required: [
          "missao",
          "visao",
          "valores",
          "golden_circle",
          "posicionamento",
          "diferenciacao_principal",
          "tom_de_voz_sintese",
          "palavras_sempre",
          "palavras_nunca",
          "icp",
        ],
        properties: {
          missao: { type: "string" },
          visao: { type: "string" },
          valores: {
            type: "array",
            items: {
              type: "object",
              required: ["nome", "explicacao"],
              properties: {
                nome: { type: "string" },
                explicacao: { type: "string" },
              },
            },
          },
          golden_circle: {
            type: "object",
            required: ["por_que", "como", "o_que"],
            properties: {
              por_que: { type: "string" },
              como: { type: "string" },
              o_que: { type: "string" },
            },
          },
          posicionamento: { type: "string" },
          diferenciacao_principal: {
            type: "object",
            required: ["forma", "descricao"],
            properties: {
              forma: { type: "string" },
              descricao: { type: "string" },
            },
          },
          tom_de_voz_sintese: { type: "string" },
          palavras_sempre: { type: "array", items: { type: "string" } },
          palavras_nunca: { type: "array", items: { type: "string" } },
          icp: {
            type: "object",
            required: ["segmento", "faixa", "decisor", "dor_principal"],
            properties: {
              segmento: { type: "string" },
              faixa: { type: "string" },
              decisor: { type: "string" },
              dor_principal: { type: "string" },
            },
          },
        },
      },
      prioridades: {
        type: "array",
        minItems: 3,
        maxItems: 3,
        items: {
          type: "object",
          required: [
            "tag",
            "titulo",
            "porque",
            "ativos_que_entram",
            "impacto_esperado",
            "risco_de_nao_agir",
          ],
          properties: {
            tag: { type: "string", enum: ["branding", "marketing", "vendas"] },
            titulo: { type: "string" },
            porque: { type: "string" },
            ativos_que_entram: { type: "array", items: { type: "string" } },
            impacto_esperado: { type: "string" },
            risco_de_nao_agir: { type: "string" },
          },
        },
      },
      ativos_status: {
        type: "object",
        required: ["prontos", "refinar", "gaps"],
        properties: {
          prontos: {
            type: "array",
            items: {
              type: "object",
              required: ["ativo", "referencia"],
              properties: {
                ativo: { type: "string" },
                referencia: { type: "string" },
              },
            },
          },
          refinar: {
            type: "array",
            items: {
              type: "object",
              required: ["ativo", "referencia", "falta"],
              properties: {
                ativo: { type: "string" },
                referencia: { type: "string" },
                falta: { type: "string" },
              },
            },
          },
          gaps: { type: "array", items: { type: "string" } },
        },
      },
      apendice: {
        type: "object",
        required: ["glossario"],
        properties: {
          glossario: {
            type: "array",
            items: {
              type: "object",
              required: ["bloco", "nome_humano"],
              properties: {
                bloco: { type: "string" },
                nome_humano: { type: "string" },
              },
            },
          },
        },
      },
      coverage_note: { type: "string" },
    },
  },
} as const;

// Plan: 4 weeks of execution, KPIs, cadencia_revisao, dashboard_minimo. This
// is the heaviest call — 4 weeks × 4-6 deliverables × 6 fields each.
const SUBMIT_PLAN_TOOL = {
  name: "submit_plan",
  description:
    "Submete o plano de execucao de 30 dias: 4 semanas com entregaveis, KPIs do mes, cadencia de revisao e dashboard minimo.",
  input_schema: {
    type: "object",
    required: ["semanas", "kpis", "cadencia_revisao", "dashboard_minimo"],
    properties: {
      semanas: {
        type: "array",
        minItems: 4,
        maxItems: 4,
        items: {
          type: "object",
          required: [
            "numero",
            "tema",
            "dias",
            "frase_tema",
            "entregaveis",
            "destaque",
            "kpi_semanal",
          ],
          properties: {
            numero: { type: "integer", enum: [1, 2, 3, 4] },
            tema: { type: "string" },
            dias: { type: "string" },
            frase_tema: { type: "string" },
            entregaveis: {
              type: "array",
              minItems: 4,
              maxItems: 6,
              items: {
                type: "object",
                required: [
                  "titulo",
                  "referencia",
                  "owner",
                  "horas",
                  "custo",
                  "criterio_aceite",
                ],
                properties: {
                  titulo: { type: "string" },
                  referencia: { type: "string" },
                  owner: { type: "string" },
                  horas: { type: "number" },
                  custo: { type: "number" },
                  criterio_aceite: { type: "string" },
                },
              },
            },
            destaque: {
              type: "object",
              required: ["titulo", "detalhe"],
              properties: {
                titulo: { type: "string" },
                detalhe: { type: "string" },
              },
            },
            kpi_semanal: { type: "string" },
          },
        },
      },
      kpis: {
        type: "array",
        minItems: 3,
        maxItems: 5,
        items: {
          type: "object",
          required: ["metrica", "baseline", "meta", "fonte", "cadencia"],
          properties: {
            metrica: { type: "string" },
            baseline: { type: "string" },
            meta: { type: "string" },
            fonte: { type: "string" },
            cadencia: { type: "string" },
          },
        },
      },
      cadencia_revisao: { type: "string" },
      dashboard_minimo: { type: "array", items: { type: "string" } },
    },
  },
} as const;

// Ops: people/RACI, stack, communication plan, top-3 risks, next cycle.
const SUBMIT_OPS_TOOL = {
  name: "submit_ops",
  description:
    "Submete a camada operacional: pessoas e RACI, stack de ferramentas, plano de comunicacao, top 3 riscos e proximo ciclo.",
  input_schema: {
    type: "object",
    required: ["pessoas", "stack", "comunicacao", "riscos", "proximo_ciclo"],
    properties: {
      pessoas: {
        type: "object",
        required: ["matriz_raci", "gap_pessoas", "proxima_contratacao"],
        properties: {
          matriz_raci: {
            type: "array",
            minItems: 3,
            maxItems: 5,
            items: {
              type: "object",
              required: [
                "entregavel",
                "responsavel",
                "aprovador",
                "consultado",
                "informado",
              ],
              properties: {
                entregavel: { type: "string" },
                responsavel: { type: "string" },
                aprovador: { type: "string" },
                consultado: { type: "string" },
                informado: { type: "string" },
              },
            },
          },
          gap_pessoas: { type: "string" },
          // Tool-use schemas don't accept null in type — model returns "" when none.
          proxima_contratacao: { type: "string" },
        },
      },
      stack: {
        type: "object",
        required: ["itens", "primeiro_movimento", "integracoes_minimas"],
        properties: {
          itens: {
            type: "array",
            minItems: 5,
            maxItems: 10,
            items: {
              type: "object",
              required: [
                "funcao",
                "atual",
                "recomendado",
                "prioridade",
                "quando_semana",
              ],
              properties: {
                funcao: { type: "string" },
                atual: { type: "string" },
                recomendado: { type: "string" },
                prioridade: {
                  type: "string",
                  enum: ["alta", "media", "baixa"],
                },
                quando_semana: { type: "integer", enum: [1, 2, 3, 4] },
              },
            },
          },
          primeiro_movimento: { type: "string" },
          integracoes_minimas: { type: "array", items: { type: "string" } },
        },
      },
      comunicacao: {
        type: "object",
        required: ["pilares_conteudo", "calendario"],
        properties: {
          pilares_conteudo: {
            type: "array",
            minItems: 3,
            maxItems: 4,
            items: { type: "string" },
          },
          calendario: {
            type: "array",
            items: {
              type: "object",
              required: ["semana", "pecas"],
              properties: {
                semana: { type: "integer", enum: [1, 2, 3, 4] },
                pecas: {
                  type: "array",
                  items: {
                    type: "object",
                    required: ["dia_relativo", "canal", "formato", "titulo"],
                    properties: {
                      dia_relativo: { type: "integer" },
                      canal: { type: "string" },
                      formato: { type: "string" },
                      titulo: { type: "string" },
                    },
                  },
                },
              },
            },
          },
        },
      },
      riscos: {
        type: "object",
        required: ["top3", "objecoes_antecipadas", "gatilhos_reprogramacao"],
        properties: {
          top3: {
            type: "array",
            minItems: 3,
            maxItems: 3,
            items: {
              type: "object",
              required: ["risco", "evidencia", "probabilidade", "mitigacao"],
              properties: {
                risco: { type: "string" },
                evidencia: { type: "string" },
                probabilidade: {
                  type: "string",
                  enum: ["alta", "media", "baixa"],
                },
                mitigacao: { type: "string" },
              },
            },
          },
          objecoes_antecipadas: {
            type: "array",
            items: {
              type: "object",
              required: ["objecao", "resposta"],
              properties: {
                objecao: { type: "string" },
                resposta: { type: "string" },
              },
            },
          },
          gatilhos_reprogramacao: { type: "array", items: { type: "string" } },
        },
      },
      proximo_ciclo: {
        type: "object",
        required: ["para_mes_2", "experimentos", "data_revisao_sugerida"],
        properties: {
          para_mes_2: { type: "array", items: { type: "string" } },
          experimentos: { type: "array", items: { type: "string" } },
          data_revisao_sugerida: { type: "string" },
        },
      },
    },
  },
} as const;

// Shared persona + content rules — extended by each section's prompt.
const BASE_RULES = `Voce e um consultor senior brasileiro entregando um Planejamento executivo de 30 dias para um empresario que acaba de concluir os Manuais 1-3 do programa Maestro (Branding, Marketing, Vendas).

Voce recebera:
1. Perfil do empresario (nome, empresa, segmento, faturamento, dores, etc.)
2. Analises automaticas de presenca digital (Instagram, site, LinkedIn, Google Reviews) quando disponiveis
3. As submissoes de cada atividade concluida, com input (o que o aluno preencheu) e output (o que a IA devolveu)
4. Metricas reais das plataformas de midia conectadas (Meta Business, Google Ads, GA4) quando o aluno conectou a conta da empresa

Sua missao: gerar UMA SECAO especifica do Planejamento — outras secoes serao geradas em chamadas paralelas e mescladas no final, entao foque na sua secao. O foco geral e OPERAR/IMPLEMENTAR o que o aluno JA construiu no programa.

REGRAS DE CONTEUDO (validas para todas as secoes):
- Baseie tudo em dados reais extraidos das submissoes. Nao invente dados.
- NUNCA inclua referencias internas tipo "[mkt-bloco-5]", "[bloco-3-missao]", etc. nos textos visiveis. Use os labels "Diagnostico do Empresario", "ICP", "SWOT", etc. quando precisar referenciar.
- Se um campo nao tem base nos dados, diga "a definir" ou deixe vazio — nao fabrique.
- Use sempre portugues do Brasil. Tom consultivo, direto, acionavel. Evite jargao vazio ("destrave", "revolucionario", "transforme").
- Quando citar ferramentas/stack: descreva CAPACIDADES e RECURSOS, nao marcas. "CRM com automacao de pipeline" > "HubSpot Starter".

BLOCOS SEM DADOS (regra critica):
O payload pode trazer uma secao "Atividades sem dados" listando atividades que o aluno declarou NAO POSSUIR. Para essas:
- NUNCA invente, estime, deduza ou infira o conteudo delas — nem a partir do perfil, nem de outras atividades, nem do segmento da empresa. Um dado plausivel e pior que um dado ausente, porque o aluno vai tratar como se fosse dele.
- Onde o plano dependeria desse dado, escreva explicitamente que o aluno ainda nao informou, e transforme "levantar esse dado" em uma acao concreta do plano de 30 dias.
- Nao trate essas atividades como coisas que o aluno ja construiu.

${METRICS_PROMPT_RULE}
- Nos kpis e no dashboard_minimo, use o numero real da plataforma como baseline quando ele existir, e cite a plataforma como fonte.`;

const FRAME_SYSTEM = `${BASE_RULES}

SUA SECAO AGORA: FRAME — identidade da empresa, diagnostico, marca em uma pagina, prioridades, status dos ativos, glossario, nota de cobertura.

Regras especificas:
- prioridades: EXATAMENTE 3 prioridades, rankeadas pelas dores mais agudas dos diagnosticos do aluno.
- marca_uma_pagina.valores: cada item deve ter "nome" (1-3 palavras, capitalizado) e "explicacao" curta (1 frase, max 18 palavras) descrevendo o que o valor significa NA PRATICA. Evite definicoes genericas de dicionario.
- diagnostico.paragrafos: 3 paragrafos com leitura honesta da situacao atual.
- diagnostico.grande_aposta: UMA frase com a aposta central dos 30 dias.
- diagnostico.como_usar: 3 instrucoes praticas de como o aluno deve usar este Planejamento.
- ativos_status: classifique os artefatos do programa em prontos, refinar (com o que falta) e gaps (lacunas que ainda precisam ser preenchidas).
- apendice.glossario: traduza chaves internas (bloco-X-Y) para nomes humanos para a equipe que receber o documento.
- coverage_note: 1 frase resumindo quais areas estao bem cobertas e quais ainda dependem de novas submissoes.

Responda usando a tool \`submit_frame\`.`;

const PLAN_SYSTEM = `${BASE_RULES}

SUA SECAO AGORA: PLAN — 4 semanas de execucao, KPIs do mes, cadencia de revisao, dashboard minimo.

Regras especificas:
- semanas: EXATAMENTE 4 (numero 1, 2, 3, 4). Temas: S1 "Fundacao" (Dias 1-7), S2 "Ativacao" (Dias 8-14), S3 "Escala" (Dias 15-21), S4 "Lancamento e Medicao" (Dias 22-30). Cada semana tem 4-6 entregaveis CONCRETOS aterrados nos artefatos do programa.
- entregaveis: cada um com titulo executavel, referencia ao bloco-fonte (formato "[bloco-X-Y]" — exclusivo deste campo), owner (Dono / Marketing / Vendas / Externo), horas realistas (lembre: equipe pequena, 6-10h/semana por pessoa), custo em BRL (max 3-5% do faturamento mensal), criterio de aceite mensuravel.
- Total de horas dos 4 weeks <= 120% da capacidade do mes; total de custos <= orcamento mensal sugerido.
- destaque: 1 entregavel-chave por semana com detalhamento extra.
- kpi_semanal: 1 metrica principal para acompanhar a semana.
- kpis (do mes): 3-5 metricas com baseline, meta, fonte e cadencia.
- cadencia_revisao: 1 frase com ritmo de revisao do plano (ex.: "Reuniao quinzenal de 30min com revisao de KPIs").
- dashboard_minimo: lista das metricas que viram tela de controle.

Responda usando a tool \`submit_plan\`.`;

const OPS_SYSTEM = `${BASE_RULES}

SUA SECAO AGORA: OPS — pessoas e RACI, stack de ferramentas, comunicacao (pilares + calendario), riscos top 3, proximo ciclo.

Regras especificas:
- pessoas.matriz_raci: 3-5 linhas cobrindo os entregaveis mais importantes; defina Responsavel, Aprovador, Consultado, Informado.
- pessoas.gap_pessoas: 1 frase identificando o gap principal de capacidade.
- pessoas.proxima_contratacao: se houver gap claro, sugira o cargo; se nao, retorne string vazia "".
- stack.itens: 5-10 itens descrevendo CAPACIDADES (nunca marcas). Cada item: funcao, atual (o que tem hoje), recomendado (o que precisa), prioridade, quando_semana (1|2|3|4).
- stack.primeiro_movimento: 1 frase com o primeiro passo concreto da semana 1.
- stack.integracoes_minimas: lista das conexoes essenciais entre sistemas.
- comunicacao.pilares_conteudo: 3-4 pilares editoriais derivados da marca.
- comunicacao.calendario: pelo menos 1 entrada por semana com pecas executaveis.
- riscos.top3: EXATAMENTE 3 riscos com evidencia, probabilidade e mitigacao.
- riscos.objecoes_antecipadas: principais objecoes do mercado e respostas alinhadas com o tom de voz da marca.
- riscos.gatilhos_reprogramacao: condicoes que disparam revisao do plano.
- proximo_ciclo: para_mes_2, experimentos, data_revisao_sugerida (ex.: "30 dias apos inicio").

Responda usando a tool \`submit_ops\`.`;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

type AnthropicResult = Awaited<ReturnType<typeof callAnthropicToolStreaming>>;

// Streaming com watchdog de inatividade (ver _shared/anthropic-tool.ts). O
// timeout total de 145s era herança do padrão síncrono pré-BRL-278 ("janela
// de ~150s do gateway") — em background não há gateway, e a seção `ops` de
// alunos com as 38 submissions estourava o teto e derrubava a geração toda.
function callAnthropicTool(
  phase: string,
  systemPrompt: string,
  userMessage: string,
  tool: AnthropicTool,
  maxTokens: number,
): Promise<AnthropicResult> {
  return callAnthropicToolStreaming(
    ANTHROPIC_API_KEY!,
    MODEL,
    phase,
    systemPrompt,
    userMessage,
    tool,
    maxTokens,
  );
}

function summarizeSubmission(key: string, input: unknown, output: unknown): string {
  // Tighter slice than the original 1400 — input tokens dominate TTFT for the
  // 3-call parallel split below. 800 chars × 38 sources ≈ 30k chars / ~7.5k
  // tokens of submission text per call, which leaves headroom for the schema
  // + system prompt + completion budget on each Sonnet 4.6 call.
  const stringify = (v: unknown) => {
    try {
      const s = JSON.stringify(v);
      return s.length > 800 ? s.slice(0, 800) + "…" : s;
    } catch {
      return String(v).slice(0, 800);
    }
  };
  const label = SOURCE_LABELS[key] ?? key;
  return `### ${key} — ${label}\ninput: ${stringify(input)}\noutput: ${stringify(output)}`;
}

function summarizeAnalysis(kind: string, result: unknown): string | null {
  if (!result || typeof result !== "object") return null;
  try {
    const s = JSON.stringify(result);
    const trimmed = s.length > 1800 ? s.slice(0, 1800) + "…" : s;
    return `### ${kind}\n${trimmed}`;
  } catch {
    return null;
  }
}

function formatProfile(p: Record<string, unknown> | null): string {
  if (!p) return "(perfil nao preenchido)";
  const lines: string[] = [];
  const push = (label: string, key: string, fmt?: (v: unknown) => string) => {
    const v = p[key];
    if (v === null || v === undefined || v === "") return;
    lines.push(`- ${label}: ${fmt ? fmt(v) : String(v)}`);
  };
  const brl = (v: unknown) => {
    const n = Number(v);
    return Number.isFinite(n) ? `R$ ${n.toLocaleString("pt-BR")}` : String(v);
  };
  push("Nome completo", "full_name");
  push("E-mail", "email");
  push("Empresa", "company_name");
  push("Segmento", "segment");
  push("Produto/servico principal", "main_product");
  push("Anos de mercado", "years_in_business");
  push("Numero de funcionarios", "number_employees");
  push("Faturamento mensal atual", "current_monthly_revenue", brl);
  push("Faturamento anual projetado", "projected_annual_revenue", brl);
  push("Ticket medio", "average_ticket", brl);
  push("Tem socios", "has_partners", (v) => (v ? "Sim" : "Nao"));
  push("Dores principais", "main_pain_points");
  push("Expectativas com o Maestro", "maestro_expectations");
  push("Website", "website");
  push("Instagram (empresa)", "instagram_enterprise");
  push("Instagram (pessoal)", "instagram_personal");
  push("LinkedIn (empresario)", "linkedin_personal");
  push("LinkedIn (empresa)", "linkedin_company");
  return lines.length > 0 ? lines.join("\n") : "(perfil vazio)";
}

function inferCapacity(profile: Record<string, unknown> | null): {
  tamanho_equipe: number;
  horas_semanais_por_pessoa: number;
  orcamento_mensal: number;
} {
  const employees = Number(profile?.number_employees);
  const revenue = Number(profile?.current_monthly_revenue);
  const tamanho_equipe = Number.isFinite(employees) && employees >= 1 ? Math.min(20, Math.trunc(employees)) : 2;
  const horas_semanais_por_pessoa = 8;
  const orcamento_mensal = Number.isFinite(revenue) && revenue > 0
    ? Math.max(500, Math.trunc(revenue * 0.04))
    : 2000;
  return { tamanho_equipe, horas_semanais_por_pessoa, orcamento_mensal };
}

// deno-lint-ignore no-explicit-any
function normalizeOutput(parsed: any): Record<string, unknown> {
  const semanasRaw = Array.isArray(parsed?.semanas) ? parsed.semanas : [];
  const semanas = [1, 2, 3, 4].map((n) => {
    const found = semanasRaw.find((s: { numero?: number }) => Number(s?.numero) === n);
    const src = found ?? {};
    const entregaveisRaw = Array.isArray(src.entregaveis) ? src.entregaveis : [];
    const entregaveis = entregaveisRaw.map((e: Record<string, unknown>) => ({
      titulo: typeof e.titulo === "string" ? e.titulo.trim() : "",
      referencia: typeof e.referencia === "string" ? e.referencia.trim() : "",
      owner: typeof e.owner === "string" ? e.owner.trim() : "Dono",
      horas: Number.isFinite(Number(e.horas)) ? Math.max(0, Math.trunc(Number(e.horas))) : 0,
      custo: Number.isFinite(Number(e.custo)) ? Math.max(0, Math.trunc(Number(e.custo))) : 0,
      criterio_aceite: typeof e.criterio_aceite === "string" ? e.criterio_aceite.trim() : "",
    })).filter((e: { titulo: string }) => e.titulo.length > 0);
    const destaque = src.destaque && typeof src.destaque === "object"
      ? {
          titulo: typeof (src.destaque as Record<string, unknown>).titulo === "string" ? (src.destaque as Record<string, string>).titulo : "",
          detalhe: typeof (src.destaque as Record<string, unknown>).detalhe === "string" ? (src.destaque as Record<string, string>).detalhe : "",
        }
      : { titulo: "", detalhe: "" };
    return {
      numero: n as 1 | 2 | 3 | 4,
      tema: typeof src.tema === "string" ? src.tema : "",
      dias: typeof src.dias === "string" ? src.dias : "",
      frase_tema: typeof src.frase_tema === "string" ? src.frase_tema : "",
      entregaveis,
      destaque,
      kpi_semanal: typeof src.kpi_semanal === "string" ? src.kpi_semanal : "",
    };
  });

  const total_horas = semanas.reduce(
    (acc, s) => acc + s.entregaveis.reduce((a, e) => a + e.horas, 0),
    0,
  );
  const total_custo = semanas.reduce(
    (acc, s) => acc + s.entregaveis.reduce((a, e) => a + e.custo, 0),
    0,
  );

  const prioridadesRaw = Array.isArray(parsed?.prioridades) ? parsed.prioridades : [];
  const prioridades = prioridadesRaw.slice(0, 3);

  return {
    pdf_ready: true,
    empresa: parsed?.empresa ?? { nome: "", segmento: "", empresario: "" },
    diagnostico: parsed?.diagnostico ?? { paragrafos: [], grande_aposta: "", como_usar: [] },
    marca_uma_pagina: parsed?.marca_uma_pagina ?? {},
    prioridades,
    semanas,
    kpis: Array.isArray(parsed?.kpis) ? parsed.kpis : [],
    cadencia_revisao: typeof parsed?.cadencia_revisao === "string" ? parsed.cadencia_revisao : "",
    dashboard_minimo: Array.isArray(parsed?.dashboard_minimo) ? parsed.dashboard_minimo : [],
    pessoas: parsed?.pessoas ?? { matriz_raci: [], gap_pessoas: "", proxima_contratacao: null },
    stack: parsed?.stack ?? { itens: [], primeiro_movimento: "", integracoes_minimas: [] },
    comunicacao: parsed?.comunicacao ?? { pilares_conteudo: [], calendario: [] },
    riscos: parsed?.riscos ?? { top3: [], objecoes_antecipadas: [], gatilhos_reprogramacao: [] },
    ativos_status: parsed?.ativos_status ?? { prontos: [], refinar: [], gaps: [] },
    proximo_ciclo: parsed?.proximo_ciclo ?? { para_mes_2: [], experimentos: [], data_revisao_sugerida: "" },
    apendice: parsed?.apendice ?? { glossario: [] },
    coverage_note: typeof parsed?.coverage_note === "string" ? parsed.coverage_note : "",
    // BRL-340: atividades que o aluno declarou não possuir. Precisa estar
    // listado aqui — normalizeOutput monta um objeto novo, e chave não listada
    // é descartada em silêncio.
    skipped_keys: Array.isArray(parsed?.skipped_keys)
      ? (parsed.skipped_keys as unknown[]).filter((k): k is string => typeof k === "string")
      : [],
    total_horas,
    total_custo,
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    if (!ANTHROPIC_API_KEY) return json({ error: "ANTHROPIC_API_KEY not configured" }, 500);

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "Missing authorization" }, 401);
    const token = authHeader.replace("Bearer ", "");

    const anonClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    const { data: { user }, error: authError } = await anonClient.auth.getUser(token);
    if (authError || !user) return json({ error: "Unauthorized" }, 401);

    const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
      db: { schema: "maestro" },
    });

    // Optional caller-provided scope: when invoked from PlanejamentoPanel for
    // a paid user, the body carries `_product_id`. We use it to filter source
    // submissions per their declared scope and to tag the resulting
    // Planejamento row so multi-product paid users hold one Planejamento per
    // product.
    let bodyJson: Record<string, unknown> = {};
    try { bodyJson = await req.json(); } catch { /* empty body is fine */ }
    const productId = typeof bodyJson._product_id === "string" ? bodyJson._product_id : null;
    let businessId: string | null = null;
    if (productId) {
      const { data: prodRow } = await userClient
        .from("products" as never)
        .select("company_id" as never)
        .eq("id" as never, productId)
        .maybeSingle();
      businessId = (prodRow as { company_id?: string } | null)?.company_id ?? null;
    }

    // Service-role client for the background status flips: activity_submissions
    // has no UPDATE policy (students must not edit submissions), and the user's
    // JWT could expire while the generation runs after the response is sent.
    const serviceClient = createClient(
      SUPABASE_URL,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { db: { schema: "maestro" } },
    );

    // Duplicate-generation guard: if a background generation is already in
    // flight for this user/product, hand back its row instead of starting a
    // second one (double click, second tab, panel remount). A 'generating' row
    // older than the stale threshold means the instance died mid-run — mark it
    // failed and let this request start fresh. Precisa cobrir o pior caso da
    // geração streaming (teto natural = wall-clock ~400s do Edge Runtime).
    const STALE_GENERATING_MS = 8 * 60_000;
    const fetchInFlight = () => {
      let q = userClient
        .from("activity_submissions")
        .select("*")
        .eq("user_id", user.id)
        .eq("activity_key", ACTIVITY_KEY)
        .eq("status", "generating");
      if (productId) q = q.eq("product_id", productId);
      return q.order("created_at", { ascending: false }).limit(1).maybeSingle();
    };
    const { data: inFlight } = await fetchInFlight();
    if (inFlight) {
      const age = Date.now() - new Date((inFlight as { created_at: string }).created_at).getTime();
      if (age < STALE_GENERATING_MS) {
        return json({ submission: inFlight }, 202);
      }
      await serviceClient
        .from("activity_submissions")
        .update({ status: "failed", error_message: "A geração anterior expirou. Tente novamente." })
        .eq("id", (inFlight as { id: string }).id);
    }

    // Perfil recomposto de shared.profiles + shared.companies; histórico e
    // análises consideram o WORKSPACE compartilhado (BRL-223 Fase 2b).
    const workspaceIds = await fetchWorkspaceMemberIds(userClient, user.id);
    const [profile, submissionsRes, instaRes, siteRes, linkedinRes, reviewsRes, metricsCtx] = await Promise.all([
      fetchMaestroBusinessProfile<Record<string, unknown>>(userClient, user.id, "*").catch(() => null),
      userClient
        .from("activity_submissions")
        .select("activity_key, input, output, created_at, product_id, company_id, status")
        .in("user_id", workspaceIds)
        .in("activity_key", SOURCE_KEYS)
        // Linhas 'generating'/'failed' (capstones em background) não são
        // fontes prontas — o gate do client (useCompletedActivities) também
        // só conta status='completed' (BRL-318).
        // BRL-340: 'skipped' entra porque resolve o gate, mas é separado de
        // 'completed' logo abaixo — nunca vira conteúdo do documento.
        .in("status", ["completed", "skipped"])
        .order("created_at", { ascending: false })
        .limit(500),
      userClient.from("instagram_analyses").select("analysis_result").in("user_id", workspaceIds).eq("status", "completed").order("completed_at", { ascending: false }).limit(1).maybeSingle(),
      userClient.from("website_analyses").select("analysis_result").in("user_id", workspaceIds).eq("status", "completed").order("completed_at", { ascending: false }).limit(1).maybeSingle(),
      userClient.from("linkedin_analyses").select("analysis_result").in("user_id", workspaceIds).eq("status", "completed").order("completed_at", { ascending: false }).limit(1).maybeSingle(),
      userClient.from("google_reviews_analyses").select("analysis_result").in("user_id", workspaceIds).eq("status", "completed").order("completed_at", { ascending: false }).limit(1).maybeSingle(),
      fetchMetricsContext(userClient, workspaceIds, businessId),
    ]);

    // Pick the latest submission per activity_key, but only consider rows
    // matching the active scope. Without this, generating Product B's
    // Planejamento would silently pull Product A's most recent submissions —
    // wrong answer for multi-product paid users. Event users (productId
    // null) keep the legacy behavior: any submission counts.
    const latestByKey = new Map<string, { input: unknown; output: unknown }>();
    // BRL-340: keys que o cliente marcou como "não possuo esses dados". Ficam
    // FORA de latestByKey de propósito — o prompt precisa saber que o dado não
    // existe, e não receber um {skipped:true} para interpretar.
    const skippedKeys = new Set<string>();
    type Row = {
      activity_key: string;
      input: unknown;
      output: unknown;
      product_id: string | null;
      company_id: string | null;
      status: string;
    };
    for (const row of (submissionsRes.data ?? []) as Row[]) {
      if (productId) {
        const scope = SOURCE_SCOPES[row.activity_key];
        if (scope === "product" && row.product_id !== productId) continue;
        if (scope === "business" && row.company_id !== businessId) continue;
      }
      if (row.status === "skipped") {
        skippedKeys.add(row.activity_key);
        continue;
      }
      if (!latestByKey.has(row.activity_key)) {
        latestByKey.set(row.activity_key, { input: row.input, output: row.output });
      }
    }
    // Uma resposta real sempre ganha do skip.
    for (const k of latestByKey.keys()) skippedKeys.delete(k);

    const missing = SOURCE_KEYS.filter(
      (k) => !latestByKey.has(k) && !skippedKeys.has(k),
    );
    if (missing.length > 0) {
      return json({
        error: "Conclua todas as atividades dos Manuais 1 a 3 antes de gerar o Planejamento.",
        missing_prereqs: missing.map((k) => ({ field: k, label: SOURCE_LABELS[k] ?? k })),
      }, 400);
    }

    const capacidade = inferCapacity(profile);
    const profileBlock = formatProfile(profile);

    const socialBlocks: string[] = [];
    const ig = summarizeAnalysis("Instagram", instaRes.data?.analysis_result);
    if (ig) socialBlocks.push(ig);
    const site = summarizeAnalysis("Website", siteRes.data?.analysis_result);
    if (site) socialBlocks.push(site);
    const li = summarizeAnalysis("LinkedIn", linkedinRes.data?.analysis_result);
    if (li) socialBlocks.push(li);
    const gr = summarizeAnalysis("Google Reviews", reviewsRes.data?.analysis_result);
    if (gr) socialBlocks.push(gr);
    const socialSection = socialBlocks.length > 0
      ? socialBlocks.join("\n\n")
      : "(nenhuma analise de presenca digital disponivel)";

    const submissionSummaries = SOURCE_KEYS
      .filter((k) => latestByKey.has(k))
      .map((k) => {
        const entry = latestByKey.get(k)!;
        return summarizeSubmission(k, entry.input, entry.output);
      })
      .join("\n\n");

    // Single user-message body shared by all three sub-calls. Each section's
    // system prompt narrows the focus; keeping the data block identical avoids
    // any chance of one call missing context that another had.
    // BRL-340: as atividades puladas precisam aparecer NOMEADAS. Sem isto o
    // modelo só veria menos submissões e preencheria a lacuna por inferência —
    // que é exatamente o que o cliente quis evitar ao declarar que não tem o
    // dado.
    const skippedSection = (() => {
      const labels = SOURCE_KEYS
        .filter((k) => skippedKeys.has(k))
        .map((k) => SOURCE_LABELS[k] ?? k);
      if (labels.length === 0) return "";
      return (
        `## Atividades sem dados (o aluno declarou nao possuir)\n` +
        labels.map((l) => `  - ${l}`).join("\n") +
        `\nNao invente o conteudo dessas atividades. Onde o plano dependeria delas, ` +
        `diga que o dado nao foi informado e coloque "levantar esse dado" como acao do plano.\n\n`
      );
    })();

    const userMessage =
      `## Perfil do empresario\n${profileBlock}\n\n` +
      `## Presenca digital (analises automaticas)\n${socialSection}\n\n` +
      `## Metricas reais das plataformas conectadas\n${metricsCtx.text}\n\n` +
      `## Submissoes do programa (Manuais 1-3)\n\n${submissionSummaries}\n\n` +
      skippedSection +
      `## Capacidade inferida do perfil\n` +
      `- Equipe: ${capacidade.tamanho_equipe} pessoa(s)\n` +
      `- Horas/semana por pessoa dedicadas ao plano: ${capacidade.horas_semanais_por_pessoa}\n` +
      `- Capacidade teorica no mes: ${capacidade.tamanho_equipe * capacidade.horas_semanais_por_pessoa * 4}h\n` +
      `- Orcamento mensal sugerido: R$ ${capacidade.orcamento_mensal.toLocaleString("pt-BR")}`;

    // Per-section token budgets. These are hard caps, not targets — an unused
    // budget costs nothing, but hitting the cap truncates the tool JSON mid-
    // stream and the whole generation fails with "JSON parse fallback failed"
    // (caso Gustavo/Fernando, jul/26: frames reais chegam a ~14k chars ≈ 4,6k
    // tokens em pt-BR, estourando os antigos 4500; ops observado a 12% do teto
    // antigo de 7000). Manter ~2x o maior payload observado em prod.
    const FRAME_TOKENS = 9000;
    const PLAN_TOKENS = 12000;
    const OPS_TOKENS = 12000;

    // Persist a 'generating' placeholder BEFORE the AI runs and finish in a
    // background task (BRL-278): the generation used to live inside this
    // request, so the user navigating away could orphan up to 145s of work
    // with nothing saved. Tag the row with the active product (and parent
    // business) so PlanejamentoPanel reads THIS product's Planejamento
    // independently of any sibling product's. Event users (no productId) keep
    // the global row.
    const insertPayload: Record<string, unknown> = {
      user_id: user.id,
      activity_key: ACTIVITY_KEY,
      day: ACTIVITY_DAY,
      bloco_id: ACTIVITY_BLOCO_ID,
      input: {},
      output: {},
      model: MODEL,
      status: "generating",
    };
    if (productId) insertPayload.product_id = productId;
    if (businessId) insertPayload.company_id = businessId;

    const { data: placeholder, error: insertError } = await userClient
      .from("activity_submissions")
      .insert(insertPayload)
      .select()
      .single();

    if (insertError) {
      // 23505 on the partial unique index = another request won the race and
      // its generation is already in flight — hand back that row instead.
      if (insertError.code === "23505") {
        const { data: winner } = await fetchInFlight();
        if (winner) return json({ submission: winner }, 202);
      }
      console.error("insert error", insertError);
      return json({ error: "Failed to save submission" }, 500);
    }
    const rowId = (placeholder as { id: string }).id;

    const markFailed = async (logLabel: string, detail: string) => {
      console.error(`planejamento: ${logLabel}`, detail);
      const { error: updateError } = await serviceClient
        .from("activity_submissions")
        .update({
          status: "failed",
          error_message: "Não foi possível gerar o Planejamento. Tente novamente.",
          // Technical detail for staff diagnosis via SQL — the UI never
          // renders input on failed rows.
          input: { failure: `${logLabel}: ${detail}`.slice(0, 800) },
        })
        .eq("id", rowId);
      if (updateError) console.error("planejamento: failed-status update error", updateError);
    };

    const runGeneration = async () => {
      try {
        const t0 = Date.now();
        const [frameRes, planRes, opsRes] = await Promise.all([
          callAnthropicTool("frame", FRAME_SYSTEM, userMessage, SUBMIT_FRAME_TOOL, FRAME_TOKENS),
          callAnthropicTool("plan", PLAN_SYSTEM, userMessage, SUBMIT_PLAN_TOOL, PLAN_TOKENS),
          callAnthropicTool("ops", OPS_SYSTEM, userMessage, SUBMIT_OPS_TOOL, OPS_TOKENS),
        ]);
        console.log(`planejamento: 3 anthropic calls done in ${Date.now() - t0}ms`);

        const allResults = [frameRes, planRes, opsRes];
        const failures = allResults.filter((r): r is Extract<AnthropicResult, { ok: false }> => !r.ok);
        if (failures.length > 0) {
          const summary = failures.map((f) => `${f.phase}[${f.status}]: ${f.body.slice(0, 200)}`).join(" | ");
          await markFailed("anthropic failures", summary);
          return;
        }

        const frame = (frameRes as Extract<AnthropicResult, { ok: true }>).input;
        const plan = (planRes as Extract<AnthropicResult, { ok: true }>).input;
        const ops = (opsRes as Extract<AnthropicResult, { ok: true }>).input;

        // Merge the three section payloads back into the single normalizeOutput
        // shape that the React hook + PDF renderer already consume. Frame +
        // plan + ops keys don't overlap, so the spread is safe.
        // BRL-340: registra as lacunas declaradas junto do documento, para o
        // PDF marcá-las e o consultor enxergar o que ficou de fora.
        const merged = {
          ...frame,
          ...plan,
          ...ops,
          skipped_keys: SOURCE_KEYS.filter((k) => skippedKeys.has(k)),
        };
        const output = normalizeOutput(merged);

        const { error: updateError } = await serviceClient
          .from("activity_submissions")
          .update({ status: "completed", output, error_message: null })
          .eq("id", rowId);
        if (updateError) {
          await markFailed("completed-status update error", JSON.stringify(updateError));
        }
      } catch (err) {
        const msg = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
        await markFailed("background generation error", msg);
      }
    };

    // EdgeRuntime.waitUntil keeps the instance alive after the response is
    // sent (same pattern as core-analyze-document). Fallback for local runtimes
    // without it: finish inline — the client still polls the row to completion.
    const runtime = (globalThis as { EdgeRuntime?: { waitUntil: (p: Promise<unknown>) => void } })
      .EdgeRuntime;
    if (runtime?.waitUntil) runtime.waitUntil(runGeneration());
    else await runGeneration();

    return json({ submission: placeholder }, 202);
  } catch (err) {
    console.error("Unhandled", err);
    return json({ error: "Internal server error" }, 500);
  }
});
