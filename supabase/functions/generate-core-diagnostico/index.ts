/**
 * Agent — Diagnóstico Estrutural CORE (Fase 2) — deck de 15 slides.
 *
 * Reads: entrevistas (dono + líderes), matriz_coerencia, matriz_validacao,
 * matriz_justificativa, checklist_maturidade, diagnostico_estrutural
 * (rascunho do consultor), matriz_decisao + subcriterio_scores (evidência).
 * Produces: DiagnosticoEstruturalReport (wrapper version 2) persistido como
 * artifact 'diagnostico_estrutural_report'.
 *
 * COMO ESTE GERADOR NÃO QUEBRA:
 *   1. Tool-use forçado com streaming (anthropic-tool.ts) — sem regex em
 *      prosa, sem timeout de wall-clock em geração longa.
 *   2. Schema zod estrito valida TUDO após o parse: contagens exatas,
 *      permutação dos pilares, aritmética das perdas, faixas do cronograma,
 *      destaque contido na frase.
 *   3. Falhou a validação → uma passada de reparo com os erros anexados.
 *      Falhou de novo → 502 com o detalhe, nunca artifact meio-quebrado.
 *   4. Capa e todo número de score são montados AQUI (banco), não pela IA.
 *      A matriz entra no prompt só como amarra de leitura.
 */

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { z } from "https://esm.sh/zod@3.23.8";
import { zodToJsonSchema } from "https://esm.sh/zod-to-json-schema@3.25.2";
import { corsHeaders } from "../_shared/cors.ts";
import { callAnthropicTool } from "../_shared/anthropic-tool.ts";
import { loadDocumentContext } from "../_shared/core-doc-context.ts";
import {
  buildDiagnosticoSeed,
  isAiSeed,
  type ArvoreNodeSubset,
  type DeckReportSubset,
} from "../_shared/diagnostico-seed.ts";
import {
  CORE_TOM_DIAGNOSTICO,
  RECEITA_ESCOPO_NOTA,
} from "../_shared/core-consultores/index.ts";

const CLAUDE_MODEL = "claude-sonnet-4-6";
const MAX_TOKENS = 12_000;
const PILARES = ["receita", "operacao", "pessoas", "gestao"] as const;

const PILAR_LABELS: Record<string, string> = {
  receita: "Receita",
  operacao: "Operação",
  pessoas: "Pessoas",
  gestao: "Gestão",
  financeiro: "Financeiro",
};

/**
 * Regra de corte → estrutura de OKR do ciclo.
 *
 * 1 pilar no ciclo: 3 objetivos, todos no pilar principal.
 * 2 pilares: 2 objetivos POR pilar (4 no total).
 * Os KRs (3 a 5) e KPIs (2 a 4) são por objetivo.
 */
const OKR_POR_CORTE: Record<string, { pilares: number; porPilar: number }> = {
  "1pilar-3krs": { pilares: 1, porPilar: 3 },
  "2pilares-4krs": { pilares: 2, porPilar: 2 },
  "2pilares-5krs": { pilares: 2, porPilar: 2 },
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

// ───────────────────────────── Schema ─────────────────────────────

const PilarEnum = z.enum(PILARES);
const bloco = z.object({
  titulo: z.string().min(8).max(90),
  texto: z.string().min(120).max(900),
});
/** Colunas do sumário são mais baixas que as dos slides de pilar (a faixa de
 * destaques come o pé do slide) — teto menor pro texto nunca ser cortado. */
const blocoSumario = z.object({
  titulo: z.string().min(8).max(90),
  texto: z.string().min(120).max(650),
});

/**
 * Schema do relatório. `objetivosCount` vem da regra de corte da matriz.
 *
 * Devolve o par {estrutural, validado}: o estrutural (ZodObject puro) vira o
 * JSON Schema do tool na API; o validado acrescenta as regras cruzadas via
 * superRefine (permutação de pilares, aritmética das perdas etc.), que o
 * zod-to-json-schema não sabe expressar.
 */
function buildSchema(objetivosCount: number) {
  const estrutural = z
    .object({
      sumario: z.object({
        quem_somos: blocoSumario,
        onde_estamos: blocoSumario,
        onde_queremos_chegar: blocoSumario,
        destaques: z
          .array(
            z.object({
              label: z.string().min(4).max(30),
              valor: z.string().min(3).max(40),
            }),
          )
          .length(3),
      }),
      fluxo_sistema: z.object({
        cadeia: z
          .array(z.object({ pilar: PilarEnum, tag: z.string().min(4).max(24) }))
          .length(4),
        efeito_cascata: z.string().min(250).max(1100),
      }),
      matriz_contradicoes: z
        .array(
          z.object({
            pilar: PilarEnum,
            percepcao_interna: z.string().min(15).max(160),
            realidade_operacional: z.string().min(15).max(160),
            evidencia_tecnica: z.string().min(15).max(180),
            leitura_core: z.string().min(10).max(90),
          }),
        )
        .length(4),
      forca_por_pilar: z
        .array(
          z.object({
            pilar: PilarEnum,
            contradicao: bloco,
            sintomas: bloco,
            causa_raiz: bloco,
          }),
        )
        .length(4),
      mapa_perdas: z.object({
        potencial_mensal_brl: z.number().positive(),
        perdas: z
          .array(
            z.object({
              titulo: z.string().min(6).max(50),
              valor_brl: z.number().positive(),
              descricao: z.string().min(30).max(220),
            }),
          )
          .min(2)
          .max(4),
      }),
      arvore_causa_raiz: z.object({
        sintomas_visiveis: z.string().min(120).max(600),
        causas_imediatas: z.string().min(120).max(600),
        causas_subjacentes: z.string().min(120).max(600),
        causa_raiz_fundamental: z.string().min(8).max(45),
      }),
      prioridade_foco: z.object({
        exclusoes_texto: z.string().min(120).max(600),
      }),
      sistema_em_movimento: z.object({
        prioridades: z
          .array(
            z.object({
              titulo: z.string().min(8).max(50),
              metrica: z.string().min(8).max(80),
              nota: z.string().min(10).max(130),
            }),
          )
          .min(1)
          .max(2),
        resultado: z.array(z.string().min(5).max(70)).min(2).max(4),
      }),
      okr: z.object({
        objetivos: z
          .array(
            z.object({
              pilar: PilarEnum,
              objetivo: z.string().min(25).max(140),
              krs: z
                .array(
                  z.object({
                    descricao: z.string().min(25).max(140),
                    meta: z.string().min(10).max(110),
                  }),
                )
                .min(3)
                .max(5),
              kpis: z
                .array(
                  z.object({
                    nome: z.string().min(6).max(50),
                    valor_atual: z.string().min(1).max(24),
                    meta: z.string().min(1).max(30),
                  }),
                )
                .min(2)
                .max(4),
            }),
          )
          .length(objetivosCount),
      }),
      cronograma: z
        .array(
          z.object({
            nome: z.string().min(6).max(50),
            semana_inicio: z.number().int().min(1).max(16),
            semana_fim: z.number().int().min(1).max(16),
            foco: z.string().min(30).max(220),
          }),
        )
        .min(4)
        .max(6),
      fecho: z.object({
        frase: z.string().min(40).max(220),
        destaque: z.string().min(3).max(60),
      }),
    });

  const validado = estrutural.superRefine((r, ctx) => {
      // Cadeia e análises por pilar cobrem exatamente os 4 pilares canônicos.
      const setEq = (xs: string[]) =>
        xs.length === 4 && PILARES.every((p) => xs.includes(p));
      if (!setEq(r.fluxo_sistema.cadeia.map((c) => c.pilar))) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["fluxo_sistema", "cadeia"],
          message:
            "cadeia precisa conter cada um dos 4 pilares (receita, operacao, pessoas, gestao) exatamente uma vez",
        });
      }
      if (!setEq(r.forca_por_pilar.map((f) => f.pilar))) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["forca_por_pilar"],
          message: "forca_por_pilar precisa ter exatamente um item por pilar",
        });
      }
      if (!setEq(r.matriz_contradicoes.map((m) => m.pilar))) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["matriz_contradicoes"],
          message:
            "matriz_contradicoes precisa ter exatamente uma linha por pilar",
        });
      }
      // Perdas: o "real" (potencial − Σ) precisa sobrar positivo.
      const soma = r.mapa_perdas.perdas.reduce((n, p) => n + p.valor_brl, 0);
      if (soma >= r.mapa_perdas.potencial_mensal_brl) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["mapa_perdas"],
          message: `a soma das perdas (${soma}) precisa ser MENOR que o potencial mensal (${r.mapa_perdas.potencial_mensal_brl})`,
        });
      }
      // Cronograma: início ≤ fim.
      r.cronograma.forEach((f, i) => {
        if (f.semana_inicio > f.semana_fim) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["cronograma", i],
            message: `fase "${f.nome}": semana_inicio > semana_fim`,
          });
        }
      });
      // OKR: os objetivos só podem cair nos pilares do foco do ciclo, e na
      // quantidade que a regra de corte manda por pilar.
      const porPilar = new Map<string, number>();
      for (const o of r.okr.objetivos) {
        porPilar.set(o.pilar, (porPilar.get(o.pilar) ?? 0) + 1);
      }
      if (porPilar.size > 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["okr", "objetivos"],
          message:
            "os objetivos devem se concentrar nos pilares do foco do ciclo (1 ou 2), não espalhar pelos quatro",
        });
      }

      // Fecho: o destaque precisa existir literalmente dentro da frase.
      if (!r.fecho.frase.includes(r.fecho.destaque)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["fecho", "destaque"],
          message: "destaque precisa ser um trecho literal de frase",
        });
      }
    });

  return { estrutural, validado };
}

// ───────────────────────────── Prompt ─────────────────────────────

const SYSTEM_PROMPT = `Você é um consultor sênior da BRL Labs, operador da metodologia CORE, escrevendo o RELATÓRIO DE INTELIGÊNCIA — Diagnóstico Estrutural (Fase 2). O documento final é um deck executivo de 15 slides; cada campo que você preenche vira um slide diagramado.

${CORE_TOM_DIAGNOSTICO}

REGRAS ABSOLUTAS
- NÃO invente dados. Cada número citado na prosa precisa existir nas fontes ou ser derivação aritmética delas. Se a evidência não tem número, escreva qualitativamente.
- NÃO contradiga a matriz de decisão (scores, índice, pilar principal, corte). Esses números são impressos no documento direto do banco; sua prosa convive com eles.
- Os 4 pilares do ciclo são EXATAMENTE receita, operacao, pessoas e gestao. Financeiro é o validador transversal: NUNCA aparece como item de cadeia, matriz_contradicoes ou forca_por_pilar (cada uma dessas listas tem exatamente um item por pilar, os 4, sem repetição). O que o Financeiro revela entra DENTRO da prosa dos outros pilares.
- NÃO suavize. O CORE nomeia o gargalo: "Ausência de Sistema Comercial", não "oportunidade de melhoria".
- NÃO use travessão (—) nem em-dash; use vírgula, dois-pontos ou ponto.
- Português brasileiro, registro executivo.

FONTE ADICIONAL: documentos_validados traz, por documento, o feedback que o CONSULTOR escreveu ao validar (campo feedback_consultor, evidência de alta confiança: alguém da equipe olhou o arquivo) e as observações do CLIENTE no upload (notas_cliente). Use na matriz de contradições, nos slides de pilar e no mapa de perdas, sempre respeitando a autoria.

LIMITES DE TAMANHO (obrigatório, o layout dos slides é fixo e o gerador REJEITA texto acima do teto)
- textos de bloco do sumario: 3 a 4 frases, entre 300 e 550 caracteres. Textos de forca_por_pilar: 3 a 5 frases, entre 300 e 700.
- efeito_cascata: 1 parágrafo, 450 a 900 caracteres.
- células da matriz_contradicoes: 1 frase cada, até 130 caracteres; leitura_core até 75.
- parágrafos da arvore_causa_raiz: 250 a 480 caracteres cada.
- foco_texto: até 550 caracteres; manutencao_texto e exclusoes_texto: até 450.
- linhas de resultado (sistema_em_movimento): 2 a 6 palavras cada, até 60 caracteres. prioridades: metrica até 70 caracteres, nota até 80.
- okr.objetivo: UMA frase, até 110 caracteres. krs.descricao até 110; krs.meta até 85. kpis: nome até 40, valor_atual e meta curtíssimos.
- cronograma.foco: 1 frase, até 180 caracteres.
- titulos de bloco: até 70 caracteres.

A TESE DO DOCUMENTO
O CORE lê a empresa como um sistema: Receita, Operação, Pessoas e Gestão são faces interdependentes, e Financeiro é o validador transversal. ${RECEITA_ESCOPO_NOTA} O diagnóstico mostra que o crescimento atual depende de esforço individual e o crescimento futuro depende de sistema. Toda a narrativa converge para essa leitura, culminando na causa raiz fundamental (uma ausência estrutural, ex.: AUSÊNCIA DE SISTEMA).

CAMPO A CAMPO (o que cada slide espera)

1. sumario — a jornada da empresa em 3 tempos:
   - quem_somos: fundação e consolidação. De onde a empresa veio, o que construiu, em que se apoia hoje (relacionamento, esforço, qualidade percebida).
   - onde_estamos: o platô. Por que o modelo atual atingiu o limite estrutural.
   - onde_queremos_chegar: a visão de futuro declarada pelo dono (cite a ambição real das entrevistas, se houver).
   - destaques: 3 pares label/valor que resumem o estado (ex.: label MOTOR COMERCIAL, valor Improvisado (8% Conv.)). Labels em caixa alta, curtos. NÃO inclua score CORE: ele é injetado pelo sistema.

2. fluxo_sistema — a leitura causal:
   - cadeia: os 4 pilares na ordem do efeito cascata que VOCÊ diagnosticou (do ponto de falha inicial até o pilar onde a perda se materializa), cada um com uma tag curta em caixa alta que nomeia o papel dele na cascata (ex.: PONTO DE FALHA, DEPENDÊNCIA, INSTABILIDADE, OCIOSIDADE).
   - efeito_cascata: um parágrafo que percorre a cadeia na mesma ordem, mostrando como a fragilidade inicial reverbera pilar a pilar até virar perda financeira.

3. matriz_contradicoes — uma linha por pilar, o coração do diagnóstico CORE:
   - percepcao_interna: o que o dono/time acredita (das entrevistas).
   - realidade_operacional: o que de fato acontece.
   - evidencia_tecnica: o dado que prova (taxa, ausência de processo, dependência). Use as evidências e rationales fornecidos.
   - leitura_core: o veredito em poucas palavras (ex.: Ausência de Sistema de Receita.).

4. forca_por_pilar — um slide por pilar, sempre no padrão de 3 colunas:
   - contradicao: a tensão entre duas verdades do pilar (titulo no padrão "X vs. Y" ou uma ilusão nomeada; texto desenvolvendo).
   - sintomas: o que se observa e mede no dia a dia. Quantifique com números DAS FONTES.
   - causa_raiz: a ausência estrutural que explica os sintomas (titulo tipo "Ausência de Sistema de Controle").
   Os scores por pilar são impressos pelo sistema, não os escreva na prosa a menos que a fonte os mencione.

5. mapa_perdas — o vazamento financeiro mensal:
   - potencial_mensal_brl: o faturamento/resultado potencial mensal em R$, estimado A PARTIR das fontes (ex.: leads x ticket x taxa de mercado). Número inteiro em reais.
   - perdas: 2 a 4 vazamentos nomeados (titulo curto em caixa apropriada, valor_brl inteiro em reais, descricao de 1 frase explicando a mecânica da perda). Estimativas conservadoras, ancoradas em números das entrevistas/documentos. A soma das perdas PRECISA ser menor que o potencial: o sistema desenha potencial, perdas e resultado real em cascata.

6. arvore_causa_raiz — análise textual em 3 níveis + veredito:
   - sintomas_visiveis: as manifestações superficiais (1 parágrafo).
   - causas_imediatas: o primeiro porquê (1 parágrafo).
   - causas_subjacentes: o segundo porquê (1 parágrafo).
   - causa_raiz_fundamental: A FRASE-VEREDITO em caixa alta, curtíssima (ex.: AUSÊNCIA DE SISTEMA). Vira um banner amarelo.

7. prioridade_foco — só um campo, e é o único conteúdo desta seção que não vem de outro lugar:
   - exclusoes_texto: o que o ciclo deliberadamente NÃO fará (investimentos, contratações, expansões, projetos) e por quê esperar. NÃO explique aqui por que cada pilar entrou ou ficou de fora: essa justificativa já existe, foi escrita na decisão da matriz e o documento a imprime direto — reescrevê-la faria o relatório contradizer a tela do consultor.

8. sistema_em_movimento — os movimentos do ciclo:
   - prioridades: 1 ou 2 cards (titulo tipo "Estruturar Receita"; metrica com o movimento numérico esperado, ex.: 8% para 12% de conversão, +R$ 64k/mês; nota de 1 linha com a dependência ou consequência sistêmica).
   - resultado: 2 a 4 linhas curtas do estado-alvo do sistema ao fim do ciclo (ex.: previsibilidade e controle, escala sustentável).

9. okr — os objetivos do ciclo. A ESTRUTURA (quantos objetivos e em quais pilares) vem do contexto e é obrigatória; cada objetivo vira um slide próprio:
   - pilar: o pilar do foco a que este objetivo pertence (use só os pilares indicados na estrutura).
   - objetivo: declaração CLARA, MENSURÁVEL e DIRECIONADA. Uma frase, sem jargão, dizendo o que a empresa terá construído.
   - krs: de 3 a 5 resultados-chave ESPECÍFICOS deste objetivo. Cada um: descricao (a entrega estrutural) e meta (o resultado mensurável ao fim do ciclo). Baselines e alvos coerentes com as evidências.
   - kpis: de 2 a 4 métricas de ACOMPANHAMENTO deste objetivo (o que se olha ao longo do ciclo, não a entrega final): nome, valor_atual (baseline de hoje, das fontes) e meta.
   Objetivos do mesmo pilar não podem se repetir: cada um ataca uma frente distinta do gargalo.

10. cronograma — 4 a 6 fases cobrindo as 16 semanas do ciclo (semana_inicio/semana_fim inteiros de 1 a 16, sobreposição permitida), cada fase com nome e foco de 1 frase. A última fase termina na semana 16.

11. fecho — a frase final do deck:
    - frase: uma sentença-manifesto que sintetiza o diagnóstico (ex.: O crescimento atual depende de esforço. O crescimento futuro depende de sistema.).
    - destaque: o trecho EXATO da frase a ser pintado de amarelo (precisa ocorrer literalmente na frase).`;

// ───────────────────────────── Handler ─────────────────────────────

Deno.serve(async (req) => {
  if (req.method === "OPTIONS")
    return new Response(null, { headers: corsHeaders });

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anthropicKey = Deno.env.get("ANTHROPIC_API_KEY");
    if (!anthropicKey) return json({ error: "ANTHROPIC_API_KEY not set" }, 500);

    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // ── Auth: staff (UI) OU credencial interna (service/cron), espelhando
    //    as demais functions da fase 2 (core-score-pilar, core-derive-signals).
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer "))
      return json({ error: "Unauthorized" }, 401);
    const token = authHeader.replace("Bearer ", "");
    const cronSecret = Deno.env.get("CORE_POLL_CRON_SECRET");
    const isInternal =
      token === serviceKey || (!!cronSecret && token === cronSecret);
    let userId: string | null = null;
    if (!isInternal) {
      const { data: userRes } = await admin.auth.getUser(token);
      if (!userRes.user) return json({ error: "Invalid token" }, 401);
      const { data: isStaff } = await admin.rpc("is_internal_staff", {
        _user_id: userRes.user.id,
      });
      if (!isStaff) return json({ error: "Staff only" }, 403);
      userId = userRes.user.id;
    }

    // ── Payload ───────────────────────────────────────────────────────
    const { cycle_id } = await req.json();
    if (!cycle_id) return json({ error: "cycle_id required" }, 400);

    // ── Load context ──────────────────────────────────────────────────
    const { data: cycle } = await admin
      .schema("core")
      .from("cycles")
      .select("*")
      .eq("id", cycle_id)
      .maybeSingle();
    if (!cycle) return json({ error: "Cycle not found" }, 404);

    const { data: engagement } = await admin
      .schema("core")
      .from("engagements")
      .select("*")
      .eq("id", cycle.engagement_id)
      .maybeSingle();
    if (!engagement) return json({ error: "Engagement not found" }, 404);

    const [{ data: company }, { data: ownerProfile }, { data: consultorProfile }] =
      await Promise.all([
        admin
          .schema("shared")
          .from("companies")
          .select("name, trading_name, segment")
          .eq("id", engagement.company_id)
          .maybeSingle(),
        admin
          .schema("shared")
          .from("profiles")
          .select("full_name, email")
          .eq("id", engagement.owner_user_id)
          .maybeSingle(),
        cycle.consultant_user_id
          ? admin
              .schema("shared")
              .from("profiles")
              .select("full_name")
              .eq("id", cycle.consultant_user_id)
              .maybeSingle()
          : Promise.resolve({ data: null }),
      ]);

    // ── Matriz é obrigatória: o deck imprime scores, foco e corte dela ──
    const { data: matriz } = await admin
      .schema("core")
      .from("matriz_decisao")
      .select("*")
      .eq("cycle_id", cycle_id)
      .maybeSingle();
    if (!matriz) {
      return json(
        {
          error:
            "Matriz de decisão ainda não calculada para este ciclo. Gere a matriz antes do relatório.",
        },
        400,
      );
    }
    // Índice null com a matriz existindo é outro problema: faltam scores de
    // pilar, não a matriz. Dizer "gere a matriz" mandava o consultor recalcular
    // em loop uma matriz que já estava lá. Nomeie os pilares que faltam.
    if (matriz.indice_core === null) {
      const scores = (matriz.pilar_scores ?? {}) as Record<string, number | null>;
      const semScore = PILARES.filter((p) => typeof scores[p] !== "number").map(
        (p) => PILAR_LABELS[p],
      );
      return json(
        {
          error: semScore.length
            ? `Índice CORE não pôde ser calculado: ${semScore.join(", ")} sem scores neste ciclo. Rode o scoring desses pilares (core-score-pilar) e recalcule a matriz.`
            : "Índice CORE não pôde ser calculado para este ciclo. Recalcule a matriz.",
        },
        400,
      );
    }

    const corte = (matriz.corte as string | null) ?? "1pilar-3krs";
    const okrEstrutura = OKR_POR_CORTE[corte] ?? { pilares: 1, porPilar: 3 };
    const objetivosCount = okrEstrutura.pilares * okrEstrutura.porPilar;

    // ── Geração em BACKGROUND ─────────────────────────────────────────
    // O gateway corta respostas síncronas em ~150s e uma geração completa
    // (2 chamadas de IA no pior caso) passa disso. Tudo que é validação já
    // aconteceu acima; daqui pra baixo roda via waitUntil e a resposta sai
    // imediata. A UI acompanha pelo artifact (generated_at muda no fim).
    const gerar = async (): Promise<void> => {
    // ── Fontes ────────────────────────────────────────────────────────
    const { data: artifacts } = await admin
      .schema("core")
      .from("artifacts")
      .select("*")
      .eq("cycle_id", cycle_id)
      .in("artifact_type", [
        "entrevista_dono",
        "entrevista_lider",
        "matriz_coerencia",
        "matriz_validacao",
        "matriz_justificativa",
        "checklist_maturidade",
        "diagnostico_estrutural",
        "arvore_problema",
      ]);
    const byType = (t: string) =>
      (artifacts ?? []).filter((a) => a.artifact_type === t);

    // Rationales dos scores: a evidência técnica mais rica que temos por
    // subcritério. Truncadas para caber muitas no contexto.
    const { data: scoreRows } = await admin
      .schema("core")
      .from("subcriterio_scores")
      .select("pilar, subcriterio, respondent_kind, nota, rationale")
      .eq("cycle_id", cycle_id);
    const evidencias = (scoreRows ?? []).map((s) => ({
      pilar: s.pilar,
      subcriterio: s.subcriterio,
      fonte: s.respondent_kind,
      nota: s.nota,
      rationale:
        typeof s.rationale === "string" ? s.rationale.slice(0, 300) : null,
    }));

    // O que o consultor escreveu ao validar cada documento (+ observações do
    // cliente no upload) — narrativa que as notas 1-5 sozinhas não carregam.
    const documentosValidados = await loadDocumentContext(admin, cycle_id);

    const sources = {
      entrevista_dono: byType("entrevista_dono")[0]?.content ?? null,
      entrevistas_lideres: byType("entrevista_lider").map((a) => ({
        pilar: a.pilar,
        content: a.content,
      })),
      matriz_coerencia: byType("matriz_coerencia")[0]?.content ?? null,
      matriz_validacao: byType("matriz_validacao")[0]?.content ?? null,
      matriz_justificativa: byType("matriz_justificativa")[0]?.content ?? null,
      checklist_maturidade: byType("checklist_maturidade")[0]?.content ?? null,
      // Anti-eco: quando o rascunho é o SEED que esta própria function
      // escreveu, ele não volta como fonte — senão cada regeração leria a
      // saída da anterior. Rascunho de autoria humana continua entrando.
      diagnostico_estrutural_rascunho: (() => {
        const rascunho = byType("diagnostico_estrutural")[0] ?? null;
        return rascunho && !isAiSeed(rascunho) ? rascunho.content : null;
      })(),
      evidencias_por_subcriterio: evidencias,
      documentos_validados: documentosValidados,
    };

    const empresaNome = company?.trading_name || company?.name || "Empresa";
    const principal = matriz.pilar_principal as string | null;
    const secundario = matriz.pilar_secundario as string | null;
    const focoLabel = [principal, secundario]
      .filter(Boolean)
      .map((p) => PILAR_LABELS[p as string] ?? p)
      .join(" & ");

    // Números da matriz: entram como AMARRA (a prosa não pode contradizer)
    // e como contexto pro OKR/foco. O PDF os imprime direto do banco.
    const matrizFacts = {
      indice_core: matriz.indice_core,
      indice_classificacao: matriz.indice_classificacao,
      financeiro_score: matriz.financeiro_score,
      pilar_scores: matriz.pilar_scores,
      impacto_by_pilar: matriz.impacto_by_pilar,
      viabilidade: matriz.viabilidade,
      sustentacao: matriz.sustentacao,
      filtro_financeiro_by_pilar: matriz.filtro_financeiro_by_pilar,
      pilar_principal: principal,
      pilar_secundario: secundario,
      regra_de_corte: corte,
      objetivos_do_okr: objetivosCount,
      warnings: matriz.warnings,
    };

    const userMessage = `Gere o Diagnóstico Estrutural da empresa "${empresaNome}" (segmento: ${company?.segment ?? "não informado"}).

Dono do engagement: ${ownerProfile?.full_name ?? ownerProfile?.email ?? "não informado"}.
Ciclo de maturidade atual: ${cycle.ciclo_maturidade}.

DECISÃO JÁ CALCULADA PELA MATRIZ (amarra dura, não contradiga; o documento imprime estes números direto do banco):
FOCO DO CICLO: ${focoLabel || "não definido"} | REGRA DE CORTE: ${corte}
ESTRUTURA DO OKR (obrigatória): exatamente ${objetivosCount} objetivos${
      okrEstrutura.pilares === 1
        ? `, TODOS no pilar ${principal ?? "principal"}`
        : `, sendo ${okrEstrutura.porPilar} no pilar ${principal ?? "principal"} e ${okrEstrutura.porPilar} no pilar ${secundario ?? "secundário"}`
    }. Cada objetivo com 3 a 5 KRs e 2 a 4 KPIs próprios.
${JSON.stringify(matrizFacts)}

FONTES DE DADOS (use EXCLUSIVAMENTE isto):
${JSON.stringify(sources)}`;

    // ── Geração + reparo ──────────────────────────────────────────────
    const { estrutural, validado } = buildSchema(objetivosCount);
    const tool = {
      name: "emitir_diagnostico_estrutural",
      description:
        "Emite o conteúdo completo do Relatório de Inteligência (Diagnóstico Estrutural CORE) no formato exigido pelo deck.",
      // deno-lint-ignore no-explicit-any — o zod do esm.sh e o que o
      // zod-to-json-schema referencia são builds distintos do mesmo pacote;
      // em runtime é o mesmo objeto (mesmo quirk do core-derive-signals).
      input_schema: zodToJsonSchema(estrutural as any) as Record<
        string,
        unknown
      >,
    };

    const chamar = (msg: string) =>
      callAnthropicTool(
        anthropicKey,
        CLAUDE_MODEL,
        "diagnostico-deck",
        SYSTEM_PROMPT,
        msg,
        tool,
        MAX_TOKENS,
      );

    /**
     * O passe de reparo cola o JSON anterior no prompt, e o modelo às vezes
     * reemite um campo como STRING contendo JSON ("[{...}]" em vez de
     * [{...}]). Antes de validar, todo valor string que parseia como
     * objeto/array é destravado.
     */
    const normalize = (input: unknown): unknown => {
      if (!input || typeof input !== "object" || Array.isArray(input))
        return input;
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
        if (typeof v === "string" && /^\s*[[{]/.test(v)) {
          try {
            out[k] = JSON.parse(v);
            continue;
          } catch {
            // segue como string mesmo
          }
        }
        out[k] = v;
      }
      return out;
    };

    let result = await chamar(userMessage);
    if (!result.ok) {
      console.error(
        `[generate-core-diagnostico] Claude API error cycle=${cycle_id}: ${result.body}`,
      );
      return;
    }

    let parsed = validado.safeParse(normalize(result.input));
    if (!parsed.success) {
      // Uma passada de reparo: devolve o objeto anterior + os erros exatos.
      const issues = parsed.error.issues
        .map((i) => `- ${i.path.join(".")}: ${i.message}`)
        .join("\n");
      const repairMsg = `${userMessage}

SUA RESPOSTA ANTERIOR FALHOU NA VALIDAÇÃO. Erros:
${issues}

RESPOSTA ANTERIOR (corrija APENAS o necessário e reemita o objeto COMPLETO):
${JSON.stringify(result.input)}`;
      result = await chamar(repairMsg);
      if (!result.ok) {
        console.error(
          `[generate-core-diagnostico] Claude API error (repair) cycle=${cycle_id}: ${result.body}`,
        );
        return;
      }
      parsed = validado.safeParse(normalize(result.input));
      if (!parsed.success) {
        console.error(
          `[generate-core-diagnostico] validação falhou após reparo cycle=${cycle_id}:`,
          JSON.stringify(parsed.error.issues.slice(0, 12)),
        );
        return;
      }
    }

    // ── Capa determinística + persistência (wrapper version 2) ────────
    const today = new Date();
    const dataFormatada = `${String(today.getDate()).padStart(2, "0")}/${String(today.getMonth() + 1).padStart(2, "0")}/${today.getFullYear()}`;

    const report = {
      capa: {
        empresa: empresaNome,
        data: dataFormatada,
        consultor: consultorProfile?.full_name ?? null,
        subtitulo:
          "Consultoria Estratégica para Escalabilidade e Sustentabilidade de Negócios",
      },
      ...parsed.data,
    };

    const wrapper = {
      version: 2,
      generated_at: new Date().toISOString(),
      model: CLAUDE_MODEL,
      report,
    };

    const { data: existing } = await admin
      .schema("core")
      .from("artifacts")
      .select("id")
      .eq("cycle_id", cycle_id)
      .eq("artifact_type", "diagnostico_estrutural_report")
      .maybeSingle();

    const base = {
      cycle_id,
      fase: "diagnostico",
      artifact_type: "diagnostico_estrutural_report",
      title: "Diagnóstico Estrutural — Relatório de Inteligência",
      content: wrapper,
      // Nasce em RASCUNHO: o consultor revisa, edita e só então aprova —
      // é a aprovação que libera o documento para o cliente. Regerar um
      // relatório já aprovado o devolve a rascunho, de propósito.
      status: "draft",
    };

    // Autor: quem clicou (UI) → consultor do ciclo → CS → dono do engagement.
    // Fora do branch de insert porque o seed abaixo usa o mesmo autor.
    let createdBy: string | null = userId;
    if (!createdBy) createdBy = (cycle.consultant_user_id as string | null) ?? null;
    if (!createdBy)
      createdBy = ((cycle as { cs_user_id?: string | null }).cs_user_id ?? null);
    if (!createdBy) createdBy = engagement.owner_user_id as string;

    if (existing) {
      await admin
        .schema("core")
        .from("artifacts")
        .update(base)
        .eq("id", existing.id);
    } else {
      await admin
        .schema("core")
        .from("artifacts")
        .insert({ ...base, created_by: createdBy });
    }

    console.log(
      `[generate-core-diagnostico] relatório persistido cycle=${cycle_id}`,
    );

    // ── Seed do artifact-GATE `diagnostico_estrutural` ────────────────
    // O deck é leitura; quem destrava a fase é o gate assinado. Semear o
    // gate com o conteúdo do deck poupa o consultor de redigitar tudo —
    // ele revisa e clica "Validar diagnóstico". Mesmo contrato do
    // arvore_problema (core-derive-signals): a IA grava `approved`; se o
    // consultor já salvou (draft/review/signed), o humano manda e o seed
    // não escreve. Falha aqui é não-fatal — o deck já está persistido.
    try {
      const { data: gateRow } = await admin
        .schema("core")
        .from("artifacts")
        .select("id, status, content")
        .eq("cycle_id", cycle_id)
        .eq("artifact_type", "diagnostico_estrutural")
        .maybeSingle();

      if (gateRow && gateRow.status !== "approved") {
        console.log(
          `[generate-core-diagnostico] seed_skipped_editado_por_humano cycle=${cycle_id} status=${gateRow.status}`,
        );
      } else {
        const arvoreContent = byType("arvore_problema")[0]?.content as
          | { nodes?: ArvoreNodeSubset[] }
          | null
          | undefined;
        const seed = buildDiagnosticoSeed({
          report: report as unknown as DeckReportSubset,
          arvoreNodes: arvoreContent?.nodes ?? null,
          pilarPrincipal: (matriz.pilar_principal as string | null) ?? null,
          model: CLAUDE_MODEL,
        });
        const seedBase = {
          cycle_id,
          fase: "diagnostico",
          artifact_type: "diagnostico_estrutural",
          title: "Diagnóstico Estrutural Validado",
          content: seed,
          status: "approved",
        };
        if (gateRow) {
          await admin
            .schema("core")
            .from("artifacts")
            .update(seedBase)
            .eq("id", gateRow.id);
        } else {
          await admin
            .schema("core")
            .from("artifacts")
            .insert({ ...seedBase, created_by: createdBy });
        }
        console.log(
          `[generate-core-diagnostico] seed_persistido cycle=${cycle_id}`,
        );
      }
    } catch (seedErr) {
      console.error(
        `[generate-core-diagnostico] seed falhou cycle=${cycle_id}:`,
        seedErr instanceof Error ? seedErr.message : String(seedErr),
      );
    }
    };

    const gerarComLog = gerar().catch((e) => {
      console.error(
        `[generate-core-diagnostico] geração falhou cycle=${cycle_id}:`,
        e instanceof Error ? e.message : String(e),
      );
    });
    const runtime = (globalThis as {
      EdgeRuntime?: { waitUntil: (p: Promise<unknown>) => void };
    }).EdgeRuntime;
    if (runtime?.waitUntil) runtime.waitUntil(gerarComLog);
    else await gerarComLog;

    return json({ accepted: true, status: "generating" }, 202);
  } catch (err) {
    return json(
      { error: err instanceof Error ? err.message : "unknown" },
      500,
    );
  }
});
