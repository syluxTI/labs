// atlas-planejamento
//
// Capstone "Plano de 30 Dias dos 3 Dias Focus". Mirrors the maestro-
// planejamento structure (3 parallel Claude tool calls merged into one
// consolidated output), but reads from BOTH schemas:
//   - D1 + D3 keys from atlas.activity_submissions
//   - D2 keys from maestro.activity_submissions
// and persists a sentinel row in atlas.activity_submissions with
// activity_key='atlas-planejamento', day=0, bloco_id=0.
//
// Contract:
//   - Requires Authorization: Bearer <jwt>.
//   - Body: {} (Atlas has no product/business scope).
//   - All 33 source submissions must exist (D1=11, D2=13, D3=9); otherwise
//     returns 400 { error: 'incomplete', missing }.
//   - Returns { submission: <row> } on success (matches useAtlasActivitySubmission).

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { fetchAtlasBusinessProfile } from "../_shared/profile.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");

const ACTIVITY_KEY = "atlas-planejamento";
const ACTIVITY_DAY = 0;
const ACTIVITY_BLOCO_ID = 0;
// Sonnet 4.6 for quality. To fit each call inside the 135s gateway budget,
// the work is split into 5 smaller parallel calls (frame + plan-A + plan-B
// + ops-A + ops-B) instead of 3 big ones. Each call now caps at ~4500
// output tokens → ~75s wall time, well under the timeout.
const MODEL = "claude-sonnet-4-6";

// Source registry per day. Kept in sync with:
//   - src/lib/atlas/dia-output-sources.ts (frontend per-day registry)
//   - supabase/functions/atlas-dia-output/index.ts (per-day doc generator)
// Paridade com o Pulso: 5 Porquês, 5 Forças de Porter, exercício OKR, Bloco 4 (JTBD/Blueprint),
// Plano de Sucessão e Bloco 6 (Síntese/Pacto/Carta) removidos do /atlas.
const D1_KEYS = [
  "d1-b1-triade-168h", "d1-b1-pareto-20-80", "d1-b1-eisenhower",
  "d1-b1-quadrante-dono", "d1-b1-matriz-delegacao", "d1-b1-time-blocking",
  "d1-b2-fase-empresa", "d1-b2-raio-x-360", "d1-b2-swot-area-critica",
  "d1-b3-bmc",
  "d1-b4-matriz-maturidade",
];

// Paridade com o Pulso: Cinco Formas, Golden Circle, Persona, Touchpoints, CAC/LTV,
// SLA Mkt→Vendas e Churn removidos do /atlas.
const D2_KEYS = [
  "bloco-2-iceberg-mapping", "bloco-4-posicionamento",
  "bloco-3-missao", "bloco-3-visao", "bloco-3-valores",
  "bloco-5-brand-story",
  "vendas-bloco-3-icp",
  "bloco-6-jornada-cliente",
  "bloco-7-calendario-conteudo",
  "vendas-bloco-1-mapa-consciencia", "vendas-bloco-1-organograma",
  "vendas-bloco-6-stack-tecnologia", "vendas-bloco-6-mapa-objecoes",
];

// Finanças (Bloco 1) e Precificação (Bloco 2) são conteúdo editorial, sem
// atividades: as definitions d3-b1-*/d3-b2-* foram hard-deletadas, então esses
// blocos não contribuem com nenhuma chave aqui. Saúde/Cultura/Pessoas seguem
// nos blocos 3/4/5.
// Mantém-se em sincronia com ATLAS_DIA_APLIQUE_KEYS[3] em
// src/lib/atlas/dia-output-sources.ts — derivado do atlasProgram.
const D3_KEYS = [
  // Bloco 3 — Saúde do Empresário
  "d3-b3-sindrome", "d3-b3-mapa-familia-empresa", "d3-b3-sucessao", "d3-b3-acordo-saude",
  // Bloco 4 — Cultura Organizacional
  "d3-b4-diagnostico-cultura", "d3-b4-quatro-elementos", "d3-b4-rituais",
  // Bloco 5 — Pessoas, Conversa + Feedback MARCA
  "d3-b5-mito", "d3-b5-marca-pratica",
];

const ALL_KEYS = [...D1_KEYS, ...D2_KEYS, ...D3_KEYS];

// Day 2 friendly titles (maestro.activity_definitions has no title column).
// MIRRORS src/lib/atlas/day2-activity-titles.ts — keep both in sync.
const DAY2_ACTIVITY_TITLES: Record<string, string> = {
  "bloco-2-iceberg-mapping": "Iceberg da Marca",
  "bloco-4-posicionamento": "Posicionamento",
  "bloco-3-missao": "Missão",
  "bloco-3-visao": "Visão",
  "bloco-3-valores": "Valores",
  "bloco-5-brand-story": "Brand Story",
  "vendas-bloco-3-icp": "ICP — Perfil de Cliente Ideal",
  "bloco-6-jornada-cliente": "Jornada do Cliente",
  "bloco-7-calendario-conteudo": "Calendário de Conteúdo",
  "vendas-bloco-1-mapa-consciencia": "Mapa de Consciência Comercial",
  "vendas-bloco-1-organograma": "Organograma Comercial",
  "vendas-bloco-6-stack-tecnologia": "Stack de Tecnologia (Vendas)",
  "vendas-bloco-6-mapa-objecoes": "Mapa de Objeções",
};

// ─────────────────────────────────────────────────────────────────────────
// Tool definitions for the 3 parallel Claude calls
// ─────────────────────────────────────────────────────────────────────────

const SUBMIT_FRAME_TOOL = {
  name: "submit_frame",
  description: "Identidade da empresa, diagnostico dos 3 dias, marca em uma pagina, prioridades, status dos ativos, glossario, nota de cobertura.",
  input_schema: {
    type: "object",
    required: ["empresa", "diagnostico", "marca_uma_pagina", "prioridades", "ativos_status", "apendice", "coverage_note"],
    properties: {
      empresa: {
        type: "object",
        required: ["nome", "segmento", "empresario", "produto", "anos_mercado", "funcionarios", "dores"],
        properties: {
          nome: { type: "string" },
          segmento: { type: "string" },
          empresario: { type: "string" },
          produto: { type: "string" },
          anos_mercado: { type: "string" },
          funcionarios: { type: "string" },
          dores: { type: "string" },
        },
      },
      diagnostico: {
        type: "object",
        required: ["paragrafos", "grande_aposta", "como_usar"],
        properties: {
          paragrafos: {
            type: "array", minItems: 3, maxItems: 3, items: { type: "string" },
            description: "Exatamente 3 paragrafos: (1) Tempo + Lideranca + Sucessao (D1), (2) Marca + Posicionamento + Comercial (D2), (3) Financas + Cultura + Saude do empresario (D3).",
          },
          grande_aposta: { type: "string" },
          como_usar: { type: "array", minItems: 3, maxItems: 3, items: { type: "string" } },
        },
      },
      marca_uma_pagina: {
        type: "object",
        required: ["missao", "visao", "valores", "golden_circle", "posicionamento", "diferenciacao_principal", "tom_de_voz_sintese", "palavras_sempre", "palavras_nunca", "icp"],
        properties: {
          missao: { type: "string" },
          visao: { type: "string" },
          valores: {
            type: "array",
            items: {
              type: "object",
              required: ["nome", "explicacao"],
              properties: { nome: { type: "string" }, explicacao: { type: "string" } },
            },
          },
          golden_circle: {
            type: "object",
            required: ["por_que", "como", "o_que"],
            properties: { por_que: { type: "string" }, como: { type: "string" }, o_que: { type: "string" } },
          },
          posicionamento: { type: "string" },
          diferenciacao_principal: {
            type: "object",
            required: ["forma", "descricao"],
            properties: { forma: { type: "string" }, descricao: { type: "string" } },
          },
          tom_de_voz_sintese: { type: "string" },
          palavras_sempre: { type: "array", items: { type: "string" } },
          palavras_nunca: { type: "array", items: { type: "string" } },
          icp: {
            type: "object",
            required: ["segmento", "faixa", "decisor", "dor_principal"],
            properties: {
              segmento: { type: "string" }, faixa: { type: "string" },
              decisor: { type: "string" }, dor_principal: { type: "string" },
            },
          },
        },
      },
      prioridades: {
        type: "array", minItems: 3, maxItems: 3,
        items: {
          type: "object",
          required: ["tag", "titulo", "porque", "impacto_esperado", "risco_de_nao_agir"],
          properties: {
            tag: {
              type: "string",
              enum: ["estrategia", "execucao", "pessoas", "financeiro", "cultura", "comercial"],
            },
            titulo: { type: "string" },
            porque: { type: "string" },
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
              properties: { ativo: { type: "string" }, referencia: { type: "string" } },
            },
          },
          refinar: {
            type: "array",
            items: {
              type: "object",
              required: ["ativo", "referencia", "falta"],
              properties: { ativo: { type: "string" }, referencia: { type: "string" }, falta: { type: "string" } },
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
              properties: { bloco: { type: "string" }, nome_humano: { type: "string" } },
            },
          },
        },
      },
      coverage_note: { type: "string" },
    },
  },
} as const;

const SUBMIT_PLAN_TOOL = {
  name: "submit_plan",
  description: "Plano executivo de 30 dias: 4 semanas com entregaveis, destaque e KPI semanal.",
  input_schema: {
    type: "object",
    required: ["semanas"],
    properties: {
      semanas: {
        type: "array", minItems: 4, maxItems: 4,
        items: {
          type: "object",
          required: ["numero", "tema", "dias", "frase_tema", "entregaveis", "destaque", "kpi_semanal"],
          properties: {
            numero: { type: "integer", enum: [1, 2, 3, 4] },
            tema: { type: "string" },
            dias: { type: "string" },
            frase_tema: { type: "string" },
            entregaveis: {
              type: "array", minItems: 3, maxItems: 5,
              items: {
                type: "object",
                required: ["titulo", "referencia", "owner", "horas", "criterio_aceite"],
                properties: {
                  titulo: { type: "string" },
                  referencia: { type: "string", description: "Bloco de origem em formato '[D1-B3] BMC' ou '[D3-B1] DRE'." },
                  owner: { type: "string" },
                  horas: { type: "number" },
                  criterio_aceite: { type: "string" },
                },
              },
            },
            destaque: {
              type: "object",
              required: ["titulo", "detalhe"],
              properties: { titulo: { type: "string" }, detalhe: { type: "string" } },
            },
            kpi_semanal: { type: "string" },
          },
        },
      },
    },
  },
} as const;


// Paridade com o Pulso: campo `kpis` removido (dependia de d3-b6-dashboard-kpis,
// retirado do /atlas). Mantém cadencia de revisao + dashboard minimo.
const SUBMIT_KPI_TOOL = {
  name: "submit_kpi",
  description: "Cadencia de revisao + dashboard minimo do mes.",
  input_schema: {
    type: "object",
    required: ["cadencia_revisao", "dashboard_minimo"],
    properties: {
      cadencia_revisao: { type: "string" },
      dashboard_minimo: { type: "array", items: { type: "string" } },
    },
  },
} as const;

const SUBMIT_OPS_A_TOOL = {
  name: "submit_ops_a",
  description: "Camadas Atlas-especificas (parte A): lideranca, cultura/rituais, saude do empresario.",
  input_schema: {
    type: "object",
    required: ["lideranca_sucessao", "cultura_rituais", "saude_empresario"],
    properties: {
      lideranca_sucessao: {
        type: "object",
        required: ["leitura_time", "matriz", "proximo_movimento"],
        properties: {
          leitura_time: { type: "string" },
          matriz: {
            type: "object",
            required: ["estrelas", "promessas", "problemas", "riscos"],
            properties: {
              estrelas: { type: "array", items: { type: "string" } },
              promessas: { type: "array", items: { type: "string" } },
              problemas: { type: "array", items: { type: "string" } },
              riscos: { type: "array", items: { type: "string" } },
            },
          },
          proximo_movimento: { type: "string" },
        },
      },
      cultura_rituais: {
        type: "object",
        required: ["diagnostico", "quatro_elementos", "rituais", "proxima_acao"],
        properties: {
          diagnostico: { type: "string" },
          quatro_elementos: {
            type: "array", minItems: 4, maxItems: 4,
            items: {
              type: "object",
              required: ["elemento", "nota", "observacao"],
              properties: {
                elemento: { type: "string" },
                nota: { type: "number" },
                observacao: { type: "string" },
              },
            },
          },
          rituais: {
            type: "array",
            items: {
              type: "object",
              required: ["ritual", "estado", "nota"],
              properties: {
                ritual: { type: "string" },
                estado: { type: "string", enum: ["existe", "funciona", "falta"] },
                nota: { type: "string" },
              },
            },
          },
          proxima_acao: { type: "string" },
        },
      },
      saude_empresario: {
        type: "object",
        required: ["sindrome_score", "diagnostico", "acordo", "accountability", "gatilho_recaida"],
        properties: {
          sindrome_score: { type: "integer" },
          diagnostico: { type: "string" },
          acordo: {
            type: "array", minItems: 3, maxItems: 5,
            items: {
              type: "object",
              required: ["meta", "metrica", "horizonte"],
              properties: { meta: { type: "string" }, metrica: { type: "string" }, horizonte: { type: "string" } },
            },
          },
          accountability: { type: "string" },
          gatilho_recaida: { type: "string" },
        },
      },
    },
  },
} as const;

// Paridade com o Pulso: campo `financas_30d` removido (dependia das atividades
// bloco Finanças). O bloco voltou ao /atlas como conteúdo editorial, mas as
// definitions seguem hard-deletadas — sem submissão, não há o que derivar.
// OPS-B continua cobrindo riscos, pessoas/RACI e proximo ciclo.
const SUBMIT_OPS_B_TOOL = {
  name: "submit_ops_b",
  description: "Camadas Atlas-especificas (parte B): riscos, pessoas/RACI, proximo ciclo.",
  input_schema: {
    type: "object",
    required: ["riscos", "pessoas_raci", "proximo_ciclo"],
    properties: {
      riscos: {
        type: "object",
        required: ["top3", "gatilhos_reprogramacao"],
        properties: {
          top3: {
            type: "array", minItems: 3, maxItems: 3,
            items: {
              type: "object",
              required: ["risco", "evidencia", "probabilidade", "mitigacao"],
              properties: {
                risco: { type: "string" },
                evidencia: { type: "string" },
                probabilidade: { type: "string", enum: ["alta", "media", "baixa"] },
                mitigacao: { type: "string" },
              },
            },
          },
          gatilhos_reprogramacao: { type: "array", items: { type: "string" } },
        },
      },
      pessoas_raci: {
        type: "object",
        required: ["matriz_raci", "gap_pessoas"],
        properties: {
          matriz_raci: {
            type: "array", minItems: 3, maxItems: 5,
            items: {
              type: "object",
              required: ["entregavel", "responsavel", "aprovador", "consultado", "informado"],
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

// ─────────────────────────────────────────────────────────────────────────
// Prompts
// ─────────────────────────────────────────────────────────────────────────

const BASE_RULES = `Voce e um consultor senior brasileiro entregando o Planejamento dos 30 Dias de um empresario que acabou de concluir a Formacao Focus 2026 da BRL (3 dias intensivos: Dia 1 = Tempo + Diagnostico 360 + Estrategia + Processos + Lideranca; Dia 2 = Marca + Posicionamento + ICP + Sistema Comercial; Dia 3 = Financas + Cultura + Saude do Empresario + Plano de 30 Dias).

Voce recebera:
1. Perfil do empresario.
2. Submissoes de cada atividade dos 3 dias (titulo + input do aluno), agrupadas por dia.

Sua missao: gerar UMA SECAO especifica do Planejamento — outras secoes vao em chamadas paralelas e serao mescladas. O foco eh OPERAR/IMPLEMENTAR o que o aluno JA construiu na formacao.

REGRAS DE CONTEUDO (todas as secoes):
- Baseie tudo nos dados das submissoes. Nao invente.
- NUNCA inclua activity_keys tipo "[d1-b3-bmc]" no texto visivel ao aluno. Use rotulos humanos ("BMC", "Mapa de Consciencia", "Acordo de Saude") quando precisar referenciar. A unica excecao eh o campo "referencia" dos entregaveis no PLAN, onde "[D1-B3] BMC" eh esperado.
- Quando um dado nao existe, escreva "a definir" — nao fabrique.
- Portugues do Brasil, tom de mentor senior, direto e acionavel. Sem jargao consultivo vazio ("alavanca", "destrave", "potencializar").
- Numeros sempre com contexto e unidade.`;

const FRAME_SYSTEM = `${BASE_RULES}

SUA SECAO AGORA: FRAME — identidade da empresa, diagnostico dos 3 dias, marca em uma pagina, 3 prioridades, status dos ativos, glossario, nota de cobertura.

Regras especificas:
- diagnostico.paragrafos: EXATAMENTE 3 paragrafos, nesta ordem fixa: (1) Tempo + Lideranca + Sucessao baseado no Dia 1, (2) Marca + Posicionamento + Comercial baseado no Dia 2, (3) Financas + Cultura + Saude baseado no Dia 3. Cada paragrafo cita 2-3 dados concretos do aluno.
- diagnostico.grande_aposta: UMA frase com a aposta central dos proximos 30 dias.
- diagnostico.como_usar: 3 instrucoes praticas (ex.: "Revise toda segunda 10h junto ao seu socio", "Marque o KPI semanal numa planilha visivel", "Reporte progresso na 1a sexta de cada mes na comunidade").
- prioridades: EXATAMENTE 3, com tag entre estrategia | execucao | pessoas | financeiro | cultura | comercial. Cada prioridade ataca uma dor diferente vinda dos 3 dias (nao concentre tudo em vendas).
- marca_uma_pagina: derive de Missao/Visao/Valores/Golden Circle/Posicionamento/Brand Story do Dia 2. ICP: use o ICP comercial + Persona do Dia 2.
- ativos_status: classifique em prontos (artefato fechado, pronto pra uso), refinar (existe mas falta X), gaps (lacuna real).
- apendice.glossario: 8-15 entradas traduzindo blocos-fonte para nomes humanos.
- coverage_note: 1 frase de honestidade ("Cobertura forte em Marca/Comercial e Cultura/Saude; lideranca depende da Matriz de Maturidade preenchida").

Responda usando a tool \`submit_frame\`.`;

const PLAN_SYSTEM = `${BASE_RULES}

SUA SECAO AGORA: PLAN — 4 semanas de execucao com entregaveis, destaque e KPI semanal. (KPIs do mes e cadencia vao em uma chamada separada — nao gere aqui.)

Regras especificas:
- semanas: EXATAMENTE 4 (numero 1..4). Temas: S1 "Fundacao" (Dias 1-7), S2 "Ativacao" (Dias 8-14), S3 "Escala" (Dias 15-21), S4 "Lancamento e Medicao" (Dias 22-30). Cada semana com 3-5 entregaveis CONCRETOS aterrados em artefatos da formacao (fique mais perto de 3-4 para que o aluno consiga executar).
- entregaveis: titulo executavel, referencia no formato "[D1-B3] BMC" ou "[D3-B3] Sindrome" (exclusivo deste campo), owner (Dono / Socio / Gerente Comercial / Time Externo), horas realistas (equipe pequena → 6-10h/sem por pessoa), criterio_aceite mensuravel.
- distribua os entregaveis em 2 trilhas — Comercial (Dia 2) e Pessoas/Cultura/Saude (Dia 1 B4 + Dia 3 B3+B4+B5). Pelo menos 1 entregavel de SAUDE em alguma semana (regra dura: o plano sem saude nao se sustenta).
- destaque: 1 entregavel-chave por semana com detalhe extra (por que ele eh o turning-point da semana).
- kpi_semanal: 1 metrica principal para acompanhar a semana.

Responda usando a tool \`submit_plan\`.`;

const KPI_SYSTEM = `${BASE_RULES}

SUA SECAO AGORA: cadencia de revisao + dashboard minimo.

Regras especificas:
- cadencia_revisao: 1 frase com ritual de revisao (ex.: "Reuniao seg 10h de 30min com socio + dono, revisando KR semanal e progresso da trilha saude").
- dashboard_minimo: lista das metricas que viram tela de controle (3-6 itens), derivadas das metas do plano (KRs, trilha saude, comercial).

Responda usando a tool \`submit_kpi\`.`;

const OPS_A_SYSTEM = `${BASE_RULES}

SUA SECAO AGORA: OPS-A — lideranca, cultura/rituais, saude do empresario.

Regras especificas:
- lideranca_sucessao: derive da Matriz de Maturidade (d1-b4-matriz-maturidade). leitura_time: sintese do time. matriz: liste pessoas em estrelas/promessas/problemas/riscos com Nome (Cargo). proximo_movimento: o movimento de gestao mais urgente. NAO gere o campo sucessao — o Plano de Sucessao Operacional saiu do programa.
- cultura_rituais: derive de d3-b4-* (diagnostico, 4 elementos, 7 rituais). quatro_elementos: notas 1-10 declaradas pelo aluno (Valores, Rituais, Simbolos, Comportamentos). rituais: lista 7 rituais com estado existe/funciona/falta.
- saude_empresario: derive de d3-b3-sindrome + d3-b3-acordo-saude + d3-b3-mapa-familia-empresa. sindrome_score: numero de sinais (0-7). acordo: 3-5 metas SMART. accountability: pessoa nomeada.

Responda usando a tool \`submit_ops_a\`.`;

const OPS_B_SYSTEM = `${BASE_RULES}

SUA SECAO AGORA: OPS-B — riscos top 3, pessoas/RACI, proximo ciclo.

Regras especificas:
- riscos.top3: EXATAMENTE 3 riscos cruzando dados de varios dias (ex.: "queda de receita + reserva curta + dono sem sucessao", "burnout do dono + acordo de saude fragil + cultura ainda declarada").
- riscos.gatilhos_reprogramacao: condicoes objetivas que disparam revisao do plano (ex.: "Reserva cai abaixo de 1 mes de CF", "Mais de 2 SLAs de resposta quebrados na semana").
- pessoas_raci: 3-5 entregaveis-chave da Semana 1 com R/A/C/I nomeados.
- proximo_ciclo: para_mes_2 (3-5 itens), experimentos (3-5 itens), data_revisao_sugerida (formato "30 dias apos inicio").

Responda usando a tool \`submit_ops_b\`.`;

// ─────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function extractJson(raw: string): string | null {
  let s = raw.trim();
  const fence = s.match(/^```(?:json)?\s*([\s\S]*?)```\s*$/i);
  if (fence) s = fence[1].trim();
  if (s.startsWith("{") && s.endsWith("}")) return s;
  const m = s.match(/\{[\s\S]*\}/);
  return m ? m[0] : null;
}

type AnthropicTool = { name: string; description: string; input_schema: unknown };
type AnthropicResult =
  | { ok: true; phase: string; input: Record<string, unknown> }
  | { ok: false; phase: string; status: number; body: string };

async function callAnthropicTool(
  phase: string,
  systemPrompt: string,
  userMessage: string,
  tool: AnthropicTool,
  maxTokens: number,
): Promise<AnthropicResult> {
  let res: Response;
  try {
    res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      // Gateway hard-caps at ~150s. We leave a 15s buffer for response
      // serialization + the post-call insert. 135s is the practical max.
      signal: AbortSignal.timeout(135_000),
      headers: {
        "Content-Type": "application/json",
        "x-api-key": ANTHROPIC_API_KEY!,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: maxTokens,
        system: comRegrasDeEstilo(systemPrompt),
        messages: [{ role: "user", content: userMessage }],
        tools: [tool],
        tool_choice: { type: "tool", name: tool.name },
      }),
    });
  } catch (e) {
    const isTimeout = e instanceof DOMException && e.name === "TimeoutError";
    return { ok: false, phase, status: isTimeout ? 504 : 0, body: `fetch error: ${String(e)}` };
  }
  if (!res.ok) {
    const body = await res.text();
    return { ok: false, phase, status: res.status, body: body.slice(0, 600) };
  }
  // deno-lint-ignore no-explicit-any
  const data: any = await res.json();
  // deno-lint-ignore no-explicit-any
  const block = data?.content?.find?.((b: any) => b?.type === "tool_use" && b?.name === tool.name);
  if (block?.input && typeof block.input === "object") {
    return { ok: true, phase, input: block.input as Record<string, unknown> };
  }
  // deno-lint-ignore no-explicit-any
  const rawText: string = data?.content?.find?.((b: any) => b?.type === "text")?.text ?? "";
  const jsonStr = extractJson(rawText);
  if (!jsonStr) {
    return { ok: false, phase, status: 502, body: `no tool_use; stop=${data?.stop_reason}; text=${rawText.slice(0, 200)}` };
  }
  try {
    return { ok: true, phase, input: JSON.parse(jsonStr) as Record<string, unknown> };
  } catch (e) {
    return { ok: false, phase, status: 502, body: `JSON parse fallback failed: ${String(e)}` };
  }
}

function summarizeSubmission(key: string, title: string, input: unknown): string {
  // 67 sources × ~500 chars ≈ 33KB / ~8K input tokens per call. Tighter than
  // 700 because input tokens add to TTFT and the previous 47KB payload was
  // pushing the slowest call past the 110s timeout.
  const stringify = (v: unknown) => {
    try {
      const s = JSON.stringify(v);
      return s.length > 500 ? s.slice(0, 500) + "…" : s;
    } catch {
      return String(v).slice(0, 500);
    }
  };
  return `### ${key} — ${title}\ninput: ${stringify(input)}`;
}

function formatProfile(p: Record<string, unknown> | null): string {
  if (!p) return "(perfil nao preenchido)";
  const lines: string[] = [];
  const push = (label: string, key: string) => {
    const v = p[key];
    if (v === null || v === undefined || v === "") return;
    lines.push(`- ${label}: ${String(v)}`);
  };
  push("Nome completo", "full_name");
  push("Empresa", "company_name");
  push("Segmento", "segment");
  push("Produto/servico principal", "main_product");
  push("Anos de mercado", "years_in_business");
  push("Numero de funcionarios", "number_employees");
  push("Faturamento mensal atual", "current_monthly_revenue");
  push("Ticket medio", "average_ticket");
  push("Tem socios", "has_partners");
  push("Dores principais", "main_pain_points");
  push("Expectativas com o Atlas", "atlas_expectations");
  return lines.length > 0 ? lines.join("\n") : "(perfil vazio)";
}

function buildEmpresaSnapshot(p: Record<string, unknown> | null) {
  if (!p) {
    return {
      nome: "(empresa)", segmento: "", empresario: "", produto: "",
      anos_mercado: "", funcionarios: "", dores: "",
    };
  }
  return {
    nome: String(p.company_name ?? "(empresa)"),
    segmento: String(p.segment ?? ""),
    empresario: String(p.full_name ?? ""),
    produto: String(p.main_product ?? ""),
    anos_mercado: p.years_in_business != null ? String(p.years_in_business) : "",
    funcionarios: p.number_employees != null ? String(p.number_employees) : "",
    dores: String(p.main_pain_points ?? ""),
  };
}

// deno-lint-ignore no-explicit-any
function normalizeOutput(parsed: any, empresaFallback: Record<string, string>): Record<string, unknown> {
  // Normalize the 4 weeks → enforce numero 1..4, integer hours.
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
      criterio_aceite: typeof e.criterio_aceite === "string" ? e.criterio_aceite.trim() : "",
    })).filter((e: { titulo: string }) => e.titulo.length > 0);
    const destaque = src.destaque && typeof src.destaque === "object"
      ? {
          titulo: String((src.destaque as Record<string, unknown>).titulo ?? ""),
          detalhe: String((src.destaque as Record<string, unknown>).detalhe ?? ""),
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

  const prioridadesRaw = Array.isArray(parsed?.prioridades) ? parsed.prioridades : [];
  const prioridades = prioridadesRaw.slice(0, 3);

  // Use the parsed empresa block; fall back to profile snapshot for missing fields.
  const empresaParsed = (parsed?.empresa && typeof parsed.empresa === "object")
    ? parsed.empresa as Record<string, unknown>
    : {};
  const empresa = {
    nome: String(empresaParsed.nome ?? empresaFallback.nome ?? ""),
    segmento: String(empresaParsed.segmento ?? empresaFallback.segmento ?? "") || null,
    empresario: String(empresaParsed.empresario ?? empresaFallback.empresario ?? "") || null,
    produto: String(empresaParsed.produto ?? empresaFallback.produto ?? "") || null,
    anos_mercado: empresaFallback.anos_mercado ? Number(empresaFallback.anos_mercado) || null : null,
    funcionarios: empresaFallback.funcionarios ? Number(empresaFallback.funcionarios) || null : null,
    dores: String(empresaParsed.dores ?? empresaFallback.dores ?? "") || null,
  };

  return {
    pdf_ready: true,
    empresa,
    diagnostico: parsed?.diagnostico ?? { paragrafos: [], grande_aposta: "", como_usar: [] },
    marca_uma_pagina: parsed?.marca_uma_pagina ?? {},
    prioridades,
    semanas,
    cadencia_revisao: typeof parsed?.cadencia_revisao === "string" ? parsed.cadencia_revisao : "",
    dashboard_minimo: Array.isArray(parsed?.dashboard_minimo) ? parsed.dashboard_minimo : [],
    lideranca_sucessao: parsed?.lideranca_sucessao ?? { leitura_time: "", matriz: { estrelas: [], promessas: [], problemas: [], riscos: [] }, sucessao: [], proximo_movimento: "" },
    cultura_rituais: parsed?.cultura_rituais ?? { diagnostico: "", quatro_elementos: [], rituais: [], proxima_acao: "" },
    saude_empresario: parsed?.saude_empresario ?? { sindrome_score: 0, diagnostico: "", acordo: [], accountability: "", gatilho_recaida: "" },
    // Paridade com o Pulso: jtbd_e_blueprint e financas_30d removidos (JTBD/Blueprint
    // d1-b4 e as atividades de Finanças d3-b1 saíram do /atlas).
    riscos: parsed?.riscos ?? { top3: [], gatilhos_reprogramacao: [] },
    pessoas_raci: parsed?.pessoas_raci ?? { matriz_raci: [], gap_pessoas: "" },
    ativos_status: parsed?.ativos_status ?? { prontos: [], refinar: [], gaps: [] },
    proximo_ciclo: parsed?.proximo_ciclo ?? { para_mes_2: [], experimentos: [], data_revisao_sugerida: "" },
    apendice: parsed?.apendice ?? { glossario: [] },
    coverage_note: typeof parsed?.coverage_note === "string" ? parsed.coverage_note : "",
    total_horas,
  };
}

// ─────────────────────────────────────────────────────────────────────────
// Handler
// ─────────────────────────────────────────────────────────────────────────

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

    const atlasClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
      db: { schema: "atlas" },
    });
    const maestroClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
      db: { schema: "maestro" },
    });

    // 1) Fetch profile + all three days of submissions + atlas activity titles
    //    + D1+D3 titles from atlas.activity_definitions (D2 uses the hardcoded map).
    const [
      profileRes,
      atlasSubsRes,
      maestroSubsRes,
      atlasDefsRes,
    ] = await Promise.all([
      // Fase 2c: recomposto de shared.profiles + shared.companies +
      // onboarding-atlas. Mantém as chaves antigas de business_profiles.
      fetchAtlasBusinessProfile<Record<string, unknown>>(atlasClient, user.id)
        .then((data) => ({ data }))
        .catch(() => ({ data: null })),
      atlasClient
        .from("activity_submissions")
        .select("activity_key, input, output, created_at, day")
        .eq("user_id", user.id)
        .in("activity_key", [...D1_KEYS, ...D3_KEYS])
        .order("created_at", { ascending: false })
        .limit(800),
      maestroClient
        .from("activity_submissions")
        .select("activity_key, input, output, created_at")
        .eq("user_id", user.id)
        .in("activity_key", D2_KEYS)
        .order("created_at", { ascending: false })
        .limit(400),
      atlasClient
        .from("activity_definitions")
        .select("activity_key, title")
        .in("activity_key", [...D1_KEYS, ...D3_KEYS]),
    ]);

    const profile = (profileRes.data ?? null) as Record<string, unknown> | null;

    // Latest submission per key.
    const latestByKey = new Map<string, { input: unknown; output: unknown }>();
    type Row = { activity_key: string; input: unknown; output: unknown };
    for (const row of (atlasSubsRes.data ?? []) as Row[]) {
      if (!latestByKey.has(row.activity_key)) {
        latestByKey.set(row.activity_key, { input: row.input, output: row.output });
      }
    }
    for (const row of (maestroSubsRes.data ?? []) as Row[]) {
      if (!latestByKey.has(row.activity_key)) {
        latestByKey.set(row.activity_key, { input: row.input, output: row.output });
      }
    }

    const missing = ALL_KEYS.filter((k) => !latestByKey.has(k));
    if (missing.length > 0) {
      return json({
        error: "incomplete",
        message: `Conclua todas as ${ALL_KEYS.length} atividades dos 3 dias antes de gerar o Planejamento.`,
        missing,
      }, 400);
    }

    // Build title map: atlas defs for D1/D3 + hardcoded for D2.
    const titleMap = new Map<string, string>();
    for (const k of Object.keys(DAY2_ACTIVITY_TITLES)) {
      titleMap.set(k, DAY2_ACTIVITY_TITLES[k]);
    }
    for (const d of (atlasDefsRes.data ?? []) as Array<{ activity_key: string; title: string }>) {
      titleMap.set(d.activity_key, d.title);
    }

    // 2) Build the user message — profile + per-day grouped submissions.
    const profileBlock = formatProfile(profile);
    const empresaSnapshot = buildEmpresaSnapshot(profile);

    const buildDaySection = (label: string, keys: string[]) => {
      const summaries = keys.map((k) => {
        const sub = latestByKey.get(k);
        const title = titleMap.get(k) ?? k;
        return summarizeSubmission(k, title, sub?.input);
      });
      return `## ${label}\n\n${summaries.join("\n\n")}`;
    };

    const userMessage =
      `# Perfil do empresario\n${profileBlock}\n\n` +
      `# Submissoes da Formacao Focus 2026 (3 dias = 73 atividades)\n\n` +
      buildDaySection("DIA 1 — Tempo, Diagnostico 360, Estrategia, Processos & Lideranca", D1_KEYS) + "\n\n" +
      buildDaySection("DIA 2 — Marca, Posicionamento, ICP & Sistema Comercial", D2_KEYS) + "\n\n" +
      buildDaySection("DIA 3 — Financas, Cultura, Saude do Empresario, Indicadores & Plano de 30 Dias", D3_KEYS);

    // 3) Run 5 parallel Sonnet calls instead of 3. Each call now caps at
    // ≤4500 output tokens → ~75s at Sonnet's ~60 tok/s, well under the
    // 135s timeout. Splitting PLAN into PLAN (4 semanas) + KPI (cadencia +
    // dashboard), and OPS into OPS-A (lideranca + cultura + saude) + OPS-B
    // (riscos + RACI + proximo). A paridade com o Pulso removeu kpis,
    // financas_30d e jtbd_e_blueprint.
    const FRAME_TOKENS = 4500;
    const PLAN_TOKENS = 4500;
    const KPI_TOKENS = 1800;
    const OPS_A_TOKENS = 4000;
    const OPS_B_TOKENS = 4000;

    const t0 = Date.now();
    const [frameRes, planRes, kpiRes, opsARes, opsBRes] = await Promise.all([
      callAnthropicTool("frame", FRAME_SYSTEM, userMessage, SUBMIT_FRAME_TOOL, FRAME_TOKENS),
      callAnthropicTool("plan", PLAN_SYSTEM, userMessage, SUBMIT_PLAN_TOOL, PLAN_TOKENS),
      callAnthropicTool("kpi", KPI_SYSTEM, userMessage, SUBMIT_KPI_TOOL, KPI_TOKENS),
      callAnthropicTool("ops_a", OPS_A_SYSTEM, userMessage, SUBMIT_OPS_A_TOOL, OPS_A_TOKENS),
      callAnthropicTool("ops_b", OPS_B_SYSTEM, userMessage, SUBMIT_OPS_B_TOOL, OPS_B_TOKENS),
    ]);
    console.log(`atlas-planejamento: 5 anthropic calls done in ${Date.now() - t0}ms`);

    const allResults = [frameRes, planRes, kpiRes, opsARes, opsBRes];
    const failures = allResults.filter((r): r is Extract<AnthropicResult, { ok: false }> => !r.ok);
    if (failures.length > 0) {
      const summary = failures.map((f) => `${f.phase}[${f.status}]: ${f.body.slice(0, 200)}`).join(" | ");
      console.error("atlas-planejamento: anthropic failures", summary);
      return json({ error: `AI provider error in ${failures.length}/5 calls`, details: summary }, 502);
    }

    const frame = (frameRes as Extract<AnthropicResult, { ok: true }>).input;
    const plan = (planRes as Extract<AnthropicResult, { ok: true }>).input;
    const kpi = (kpiRes as Extract<AnthropicResult, { ok: true }>).input;
    const opsA = (opsARes as Extract<AnthropicResult, { ok: true }>).input;
    const opsB = (opsBRes as Extract<AnthropicResult, { ok: true }>).input;

    // The 5 payloads have disjoint keys so the spread merge is safe.
    const merged = { ...frame, ...plan, ...kpi, ...opsA, ...opsB };
    const output = normalizeOutput(merged, empresaSnapshot);

    // 4) Persist sentinel row in atlas.activity_submissions.
    const { data: row, error: insertError } = await atlasClient
      .from("activity_submissions")
      .insert({
        user_id: user.id,
        activity_key: ACTIVITY_KEY,
        day: ACTIVITY_DAY,
        bloco_id: ACTIVITY_BLOCO_ID,
        input: { source_keys: ALL_KEYS },
        output,
        model: MODEL,
      })
      .select()
      .single();

    if (insertError) {
      console.error("insert error", insertError);
      return json({ error: "Failed to save submission" }, 500);
    }

    return json({ submission: row });
  } catch (err) {
    console.error("Unhandled", err);
    return json({ error: "Internal server error" }, 500);
  }
});
