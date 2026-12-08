/**
 * Agent — Relatório Final CORE / Parecer Executivo (Fase 6 — Consolidação).
 *
 * Lê: matriz de decisão, os dois checklists de maturidade (início e
 * reaplicação), fichas de KPI + medições, OKRs, plano de 16 semanas (progresso),
 * atas quinzenais, relatório de evolução, direcionamento,
 * avaliações de liderança, NPS, e a prosa dos relatórios anteriores
 * (diagnóstico, mapa de decisão, blueprints).
 * Produz: RelatorioFinalReport (com as seções do Parecer Executivo) persistido
 * como artifact `relatorio_final_report`.
 *
 * COMO NÃO QUEBRA (mesmo desenho do generate-core-diagnostico):
 *   1. Tool-use forçado com streaming — sem regex em prosa.
 *   2. Schema zod valida a saída; falhou → uma passada de reparo.
 *   3. Todo número de score é montado AQUI (banco), não pela IA: os scores
 *      por pilar e o comparativo inicial × final entram deterministicamente;
 *      a IA escreve só a leitura de cada pilar.
 *   4. Geração em background (`waitUntil`) — a resposta sai `{accepted}` e a
 *      UI acompanha pelo artifact.
 */

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { z } from "https://esm.sh/zod@3.23.8";
import { zodToJsonSchema } from "https://esm.sh/zod-to-json-schema@3.25.2";
import { corsHeaders } from "../_shared/cors.ts";
import { callAnthropicTool } from "../_shared/anthropic-tool.ts";

const CLAUDE_MODEL = "claude-sonnet-4-6";
const MAX_TOKENS = 12_000;
const PILARES = ["receita", "operacao", "pessoas", "gestao"] as const;
type Pilar = (typeof PILARES)[number];

const PILAR_LABELS: Record<string, string> = {
  receita: "Receita",
  operacao: "Operação",
  pessoas: "Pessoas",
  gestao: "Gestão",
  financeiro: "Financeiro",
};

/** Afirmações do checklist por pilar — espelho de src/data/core/checklist-maturidade.ts. */
const CHECKLIST_IDS: Record<Pilar, string[]> = {
  gestao: ["gestao-1", "gestao-2", "gestao-3", "gestao-4", "gestao-5"],
  pessoas: ["pessoas-1", "pessoas-2", "pessoas-3", "pessoas-4", "pessoas-5"],
  operacao: ["operacao-1", "operacao-2", "operacao-3", "operacao-4", "operacao-5"],
  receita: ["receita-1", "receita-2", "receita-3", "receita-4", "receita-5"],
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

/** Média ajustada por evidência (score ≥ 4 sem evidência vira 3) — a mesma
 * regra de `averageMaturity` no front. */
function mediaChecklist(
  content: unknown,
  pilar: Pilar,
): number | null {
  const answers = (content as { answers?: Record<string, { score?: number | null; hasEvidence?: boolean }> } | null)
    ?.answers;
  if (!answers) return null;
  const valores: number[] = [];
  for (const id of CHECKLIST_IDS[pilar]) {
    const a = answers[id];
    if (!a || typeof a.score !== "number") continue;
    valores.push(!a.hasEvidence && a.score >= 4 ? 3 : a.score);
  }
  if (valores.length === 0) return null;
  return Math.round((valores.reduce((s, v) => s + v, 0) / valores.length) * 100) / 100;
}

// ───────────────────────────── Schema ─────────────────────────────

const PilarEnum = z.enum(PILARES);

const SCHEMA = z.object({
  sumario_executivo: z.string().min(300).max(1500),
  jornada_do_ciclo: z.string().min(300).max(1800),
  estado_inicial: z.object({
    resumo: z.string().min(120).max(700),
    principais_gargalos: z.array(z.string().min(15).max(200)).min(2).max(6),
  }),
  estado_final: z.object({
    resumo: z.string().min(120).max(700),
    /** O que foi RESOLVIDO no ciclo — vira a coluna "Resolvido" do parecer. */
    conquistas: z.array(z.string().min(30).max(240)).min(3).max(10),
  }),
  /** Um por pilar: a IA escreve só a leitura; os scores entram do banco. */
  comparativo_por_pilar: z
    .array(z.object({ pilar: PilarEnum, comentario: z.string().min(120).max(1000) }))
    .length(4),
  resultados_dos_kr: z
    .array(
      z.object({
        pilar: PilarEnum,
        kr: z.string().min(10).max(220),
        baseline: z.string().max(40),
        alvo: z.string().max(40),
        resultado: z.string().max(60),
        status: z.enum(["atingido", "parcial", "nao_atingido"]),
      }),
    )
    .min(1)
    .max(12),
  aprendizados: z.array(z.string().min(30).max(260)).min(3).max(8),
  /** Critérios objetivos de entrada no próximo ciclo. */
  recomendacoes_proximo_ciclo: z.array(z.string().min(20).max(200)).min(3).max(8),
  conclusao: z.string().min(150).max(900),
  pendencias: z.array(z.string().min(40).max(320)).min(2).max(6),
  leitura_do_consultor: z.array(z.string().min(250).max(900)).min(3).max(6),
  recomendacao_proximo_ciclo: z.object({
    pilares_candidatos: z.object({
      titulo: z.string().min(8).max(110),
      texto: z.string().min(150).max(900),
    }),
    criterios_entrada: z.array(z.string().min(20).max(200)).min(3).max(6),
    fora_do_escopo: z.array(z.string().min(20).max(220)).min(2).max(6),
  }),
  condicao_de_risco: z.string().min(200).max(900),
  posicionamento_final: z.string().min(120).max(500),
});

const SYSTEM_PROMPT = `Você é um consultor sênior da BRL Labs, operador da metodologia CORE, escrevendo o RELATÓRIO FINAL / PARECER EXECUTIVO do ciclo (Fase 6 — Consolidação). O documento fecha formalmente 16 semanas de trabalho dentro da empresa e é lido pelo dono e pela diretoria da BRL.

REGRAS ABSOLUTAS
- NÃO invente dados. Todo número citado precisa existir nas FONTES (medições de KPI, checklists, matriz, atas) ou ser derivação aritmética delas. Sem número, escreva qualitativamente.
- NÃO contradiga os scores por pilar e o Índice CORE: eles são impressos direto do banco. Sua prosa convive com eles.
- Os 4 pilares são EXATAMENTE receita, operacao, pessoas e gestao. comparativo_por_pilar tem exatamente um item por pilar. Financeiro é validador transversal e entra DENTRO da prosa.
- Separe com clareza o que foi RESOLVIDO (estado_final.conquistas) do que ficou PENDENTE (pendencias). Pendência não é fracasso: é escopo deliberado que fica pro próximo ciclo. Diga isso.
- Nomeie o gargalo. "Ausência de critério de qualidade", não "oportunidade de melhoria".
- NÃO use travessão (—) nem em-dash; use vírgula, dois-pontos ou ponto.
- Português brasileiro, registro executivo, tom de quem passou 4 meses dentro da empresa.

CAMPO A CAMPO
1. sumario_executivo: 2 parágrafos. O que a empresa era ao entrar, o que construiu, onde está.
2. jornada_do_ciclo: como o ciclo aconteceu (fases, decisões, virada).
3. estado_inicial: resumo + principais_gargalos (curtos, nomeados).
4. estado_final: resumo + conquistas. Cada conquista: "O que mudou, de X para Y, e por quê". Ex.: "Retrabalho reduzido de 40% para 9%: causa raiz era ausência de critério de qualidade antes da entrega". Use os KPIs medidos.
5. comparativo_por_pilar: para CADA um dos 4 pilares, a leitura do que mudou, em 3 a 5 frases (MÁXIMO 900 caracteres por pilar). Nos pilares FORA do ciclo, explique o efeito indireto do trabalho nos pilares do ciclo (ex.: RACI melhora clareza de função em Pessoas mesmo sem atacar Pessoas).
6. resultados_dos_kr: um item por KR dos OKRs do ciclo, com baseline, alvo, resultado (última medição ou "sem medição") e status.
7. aprendizados: o que o ciclo ensinou sobre a empresa.
8. recomendacoes_proximo_ciclo: critérios OBJETIVOS e verificáveis de entrada no próximo ciclo (ex.: "Retrabalho ≤ 10% por 4 semanas consecutivas").
9. conclusao: fecho de 1 parágrafo.
10. pendencias: o que ficou aberto e por quê (com o que é preciso para atacar).
11. leitura_do_consultor: 3 a 5 parágrafos densos, em primeira pessoa do plural ou impessoal, com a leitura qualitativa: o problema estrutural que a empresa tinha, o que o ciclo revelou, os dois movimentos que mais importaram (incluindo o momento difícil, se houve), e por que as pendências são consequência da escolha correta de escopo.
12. recomendacao_proximo_ciclo: pilares_candidatos (titulo tipo "Pessoas (principal) + Financeiro, Precificação (secundário)" e o argumento), criterios_entrada (o que precisa estar MANTIDO antes de iniciar) e fora_do_escopo (o que o próximo ciclo NÃO deve tentar resolver, e por quê).
13. condicao_de_risco: o principal risco pós-ciclo (normalmente regressão) e os sinais concretos a monitorar entre ciclos.
14. posicionamento_final: 2 a 3 frases, em tom de assinatura, comparando a empresa que entrou com a que sai.

LIMITES: os campos têm teto de caracteres (o gerador REJEITA texto acima). Conquistas e pendências: 1 a 2 frases. Leitura: parágrafos de 250 a 900 caracteres.`;

// ───────────────────────────── Handler ─────────────────────────────

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anthropicKey = Deno.env.get("ANTHROPIC_API_KEY");
    if (!anthropicKey) return json({ error: "ANTHROPIC_API_KEY not set" }, 500);

    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // ── Auth: staff (UI) OU credencial interna ────────────────────────
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) return json({ error: "Unauthorized" }, 401);
    const token = authHeader.replace("Bearer ", "");
    const cronSecret = Deno.env.get("CORE_POLL_CRON_SECRET");
    const isInternal = token === serviceKey || (!!cronSecret && token === cronSecret);
    let userId: string | null = null;
    if (!isInternal) {
      const { data: userRes } = await admin.auth.getUser(token);
      if (!userRes.user) return json({ error: "Invalid token" }, 401);
      const { data: isStaff } = await admin.rpc("is_internal_staff", { _user_id: userRes.user.id });
      if (!isStaff) return json({ error: "Staff only" }, 403);
      userId = userRes.user.id;
    }

    const { cycle_id } = await req.json();
    if (!cycle_id) return json({ error: "cycle_id required" }, 400);

    // ── Contexto obrigatório ──────────────────────────────────────────
    const { data: cycle } = await admin.schema("core").from("cycles").select("*").eq("id", cycle_id).maybeSingle();
    if (!cycle) return json({ error: "Cycle not found" }, 404);
    const { data: engagement } = await admin
      .schema("core")
      .from("engagements")
      .select("*")
      .eq("id", cycle.engagement_id)
      .maybeSingle();
    if (!engagement) return json({ error: "Engagement not found" }, 404);

    const [{ data: company }, { data: ownerProfile }, { data: consultorProfile }, { data: matriz }] =
      await Promise.all([
        admin.schema("shared").from("companies").select("name, trading_name, segment").eq("id", engagement.company_id).maybeSingle(),
        admin.schema("shared").from("profiles").select("full_name, email").eq("id", engagement.owner_user_id).maybeSingle(),
        cycle.consultant_user_id
          ? admin.schema("shared").from("profiles").select("full_name").eq("id", cycle.consultant_user_id).maybeSingle()
          : Promise.resolve({ data: null }),
        admin.schema("core").from("matriz_decisao").select("*").eq("cycle_id", cycle_id).maybeSingle(),
      ]);

    const { data: artifacts } = await admin.schema("core").from("artifacts").select("*").eq("cycle_id", cycle_id);
    const byType = (t: string) => (artifacts ?? []).filter((a) => a.artifact_type === t);
    const latest = (t: string) =>
      byType(t).sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)))[0] ?? null;
    const reportOf = (a: { content?: unknown } | null) =>
      (a?.content as { report?: unknown } | null)?.report ?? a?.content ?? null;

    const principal = (cycle.pilar_principal as string | null) ?? null;
    const secundario = (cycle.pilar_secundario as string | null) ?? null;
    if (!principal) {
      return json({ error: "O ciclo ainda não tem pilar principal definido (Priorização)." }, 400);
    }

    // ── Geração em BACKGROUND ─────────────────────────────────────────
    const gerar = async (): Promise<void> => {
      const [{ data: measurements }, { data: planRows }, { data: nps }, { data: meetings }] = await Promise.all([
        admin.schema("core").from("kpi_measurements").select("pilar, kpi_name, value, target_value, unit, status, note, measured_at").eq("cycle_id", cycle_id).order("measured_at", { ascending: true }),
        admin.schema("core").from("plan_action_progress").select("pilar, week_number, title, owner_name, status").eq("cycle_id", cycle_id),
        admin.schema("core").from("nps_responses").select("score, comment").eq("cycle_id", cycle_id),
        admin.schema("core").from("meetings").select("kind, status, session_date").eq("cycle_id", cycle_id),
      ]);

      // ── Números do banco (amarra dura) ──
      const checklistInicial = latest("checklist_maturidade")?.content ?? null;
      const checklistFinal = latest("checklist_maturidade_final")?.content ?? null;
      const pilarScores = (matriz?.pilar_scores ?? {}) as Record<string, number | null>;
      const scoresIniciais = PILARES.map((p) => ({
        pilar: p,
        score: typeof pilarScores[p] === "number" ? pilarScores[p]! : mediaChecklist(checklistInicial, p) ?? 0,
      }));
      const scoresFinais = PILARES.map((p) => ({ pilar: p, score: mediaChecklist(checklistFinal, p) ?? 0 }));

      const plano = (planRows ?? []).filter((r) => r.status !== "cancelled");
      const planoResumo = {
        total: plano.length,
        concluidas: plano.filter((r) => r.status === "done").length,
        em_andamento: plano.filter((r) => r.status === "in_progress").length,
        bloqueadas: plano.filter((r) => r.status === "blocked").length,
      };
      const atas = byType("ata_quinzenal");
      const quinzenais = (meetings ?? []).filter((m) => m.kind === "reuniao_quinzenal" && m.status !== "cancelled").length;

      const sources = {
        matriz_decisao: matriz
          ? {
              indice_core: matriz.indice_core,
              indice_classificacao: matriz.indice_classificacao,
              pilar_scores: matriz.pilar_scores,
              financeiro_score: matriz.financeiro_score,
              impacto_by_pilar: matriz.impacto_by_pilar,
              pilar_principal: matriz.pilar_principal,
              pilar_secundario: matriz.pilar_secundario,
            }
          : null,
        scores_por_pilar_iniciais: scoresIniciais,
        scores_por_pilar_finais_reaplicacao: checklistFinal ? scoresFinais : null,
        kpis_definidos: byType("kpis").map((a) => ({ pilar: a.pilar, content: a.content })),
        medicoes_de_kpi: measurements ?? [],
        okrs: byType("okr").map((a) => ({ pilar: a.pilar, content: a.content })),
        okr_reports: byType("okr_report").map((a) => ({ pilar: a.pilar, report: reportOf(a) })),
        blueprint_reports: byType("blueprint_report").map((a) => {
          const r = reportOf(a) as Record<string, unknown> | null;
          return {
            pilar: a.pilar,
            estado_atual: r?.estado_atual ?? null,
            estado_alvo_fim_ciclo: r?.estado_alvo_fim_ciclo ?? null,
            fluxo_estrutural: r?.fluxo_estrutural ?? null,
          };
        }),
        matriz_raci: byType("matriz_raci").map((a) => ({ pilar: a.pilar, content: a.content })),
        plano_16_semanas_progresso: { ...planoResumo, acoes: plano },
        reunioes_quinzenais: { previstas: quinzenais, atas_assinadas: atas.filter((a) => a.status === "signed").length },
        atas: atas.map((a) => a.content),
        relatorio_evolucao: reportOf(latest("relatorio_evolucao_report")),
        direcionamento: latest("direcionamento")?.content ?? null,
        avaliacoes_lideranca: byType("avaliacao_lideranca").map((a) => {
          const c = a.content as Record<string, unknown>;
          return { participant_name: c.participant_name, pilar: c.pilar, computed: c.computed, observacoes: c.observacoes_por_bloco };
        }),
        nps: nps ?? [],
        diagnostico_estrutural: (() => {
          const r = reportOf(latest("diagnostico_estrutural_report")) as Record<string, unknown> | null;
          if (!r) return null;
          return {
            sumario: r.sumario,
            matriz_contradicoes: r.matriz_contradicoes,
            arvore_causa_raiz: r.arvore_causa_raiz,
            mapa_perdas: r.mapa_perdas,
          };
        })(),
        mapa_decisao_report: reportOf(latest("mapa_decisao_report")),
        registro_reunioes: latest("registro_reunioes")?.content ?? null,
      };

      const empresaNome = company?.trading_name || company?.name || "Empresa";
      const userMessage = `Escreva o Relatório Final / Parecer Executivo do Ciclo ${cycle.cycle_number} da empresa "${empresaNome}" (segmento: ${company?.segment ?? "não informado"}).

Dono: ${ownerProfile?.full_name ?? ownerProfile?.email ?? "não informado"}.
Ciclo de maturidade: ${cycle.ciclo_maturidade ?? "não definido"}. Início do ciclo: ${cycle.started_at}. Status do engagement: ${engagement.status}.
PILARES DO CICLO: principal = ${PILAR_LABELS[principal] ?? principal}${secundario ? `, secundário = ${PILAR_LABELS[secundario] ?? secundario}` : " (pilar único)"}.
Próximo ciclo (Direcionamento do consultor, se existir): ${JSON.stringify(sources.direcionamento)}

SCORES POR PILAR (amarra dura, impressos direto do banco; não os reescreva, só comente):
início: ${JSON.stringify(scoresIniciais)}
reaplicação do checklist: ${checklistFinal ? JSON.stringify(scoresFinais) : "AINDA NÃO REAPLICADO: diga isso na prosa, não invente score final"}

FONTES DE DADOS (use EXCLUSIVAMENTE isto):
${JSON.stringify(sources)}`;

      const tool = {
        name: "emitir_relatorio_final",
        description: "Emite o Relatório Final / Parecer Executivo do ciclo CORE no formato exigido pela tela de Consolidação.",
        // deno-lint-ignore no-explicit-any
        input_schema: zodToJsonSchema(SCHEMA as any) as Record<string, unknown>,
      };
      const chamar = (msg: string) =>
        callAnthropicTool(anthropicKey, CLAUDE_MODEL, "relatorio-final", SYSTEM_PROMPT, msg, tool, MAX_TOKENS);

      let result = await chamar(userMessage);
      if (!result.ok) {
        console.error(`[generate-core-relatorio-final] Claude API error cycle=${cycle_id}: ${result.body}`);
        return;
      }
      let parsed = SCHEMA.safeParse(result.input);
      if (!parsed.success) {
        const issues = parsed.error.issues.map((i) => `- ${i.path.join(".")}: ${i.message}`).join("\n");
        result = await chamar(`${userMessage}

SUA RESPOSTA ANTERIOR FALHOU NA VALIDAÇÃO. Erros:
${issues}

RESPOSTA ANTERIOR (corrija APENAS o necessário e reemita o objeto COMPLETO):
${JSON.stringify(result.input)}`);
        if (!result.ok) {
          console.error(`[generate-core-relatorio-final] Claude API error (repair) cycle=${cycle_id}: ${result.body}`);
          return;
        }
        parsed = SCHEMA.safeParse(result.input);
        if (!parsed.success) {
          console.error(
            `[generate-core-relatorio-final] validação falhou após reparo cycle=${cycle_id}:`,
            JSON.stringify(parsed.error.issues.slice(0, 12)),
          );
          return;
        }
      }

      // ── Números determinísticos + capa ────────────────────────────
      const today = new Date();
      const dataFormatada = `${String(today.getDate()).padStart(2, "0")}/${String(today.getMonth() + 1).padStart(2, "0")}/${today.getFullYear()}`;
      const comentarios = new Map(parsed.data.comparativo_por_pilar.map((c) => [c.pilar, c.comentario]));
      const report = {
        capa: {
          empresa: empresaNome,
          data: dataFormatada,
          consultor: consultorProfile?.full_name ?? null,
          subtitulo: "Relatório Final do Ciclo",
        },
        ...parsed.data,
        estado_inicial: { ...parsed.data.estado_inicial, scores_por_pilar: scoresIniciais },
        estado_final: {
          ...parsed.data.estado_final,
          scores_por_pilar: checklistFinal ? scoresFinais : [],
        },
        comparativo_por_pilar: PILARES.map((p) => {
          const inicial = scoresIniciais.find((s) => s.pilar === p)!.score;
          const final = checklistFinal ? scoresFinais.find((s) => s.pilar === p)!.score : inicial;
          return {
            pilar: p,
            score_inicial: inicial,
            score_final: final,
            delta: Math.round((final - inicial) * 100) / 100,
            comentario: comentarios.get(p) ?? "",
          };
        }),
      };

      const wrapper = { version: 1, generated_at: new Date().toISOString(), model: CLAUDE_MODEL, report };
      const { data: existing } = await admin
        .schema("core")
        .from("artifacts")
        .select("id")
        .eq("cycle_id", cycle_id)
        .eq("artifact_type", "relatorio_final_report")
        .maybeSingle();
      const base = {
        cycle_id,
        fase: "consolidacao",
        artifact_type: "relatorio_final_report",
        title: "Relatório Final CORE — Parecer Executivo",
        content: wrapper,
        status: "approved",
      };
      if (existing) {
        await admin.schema("core").from("artifacts").update(base).eq("id", existing.id);
      } else {
        // Autor: quem clicou (UI) → consultor do ciclo → CS → dono do engagement.
        let createdBy: string | null = userId;
        if (!createdBy) createdBy = (cycle.consultant_user_id as string | null) ?? null;
        if (!createdBy) createdBy = (cycle as { cs_user_id?: string | null }).cs_user_id ?? null;
        if (!createdBy) createdBy = engagement.owner_user_id as string;
        await admin.schema("core").from("artifacts").insert({ ...base, created_by: createdBy });
      }
      console.log(`[generate-core-relatorio-final] relatório persistido cycle=${cycle_id}`);
    };

    const gerarComLog = gerar().catch((e) => {
      console.error(
        `[generate-core-relatorio-final] geração falhou cycle=${cycle_id}:`,
        e instanceof Error ? e.message : String(e),
      );
    });
    const runtime = (globalThis as { EdgeRuntime?: { waitUntil: (p: Promise<unknown>) => void } }).EdgeRuntime;
    if (runtime?.waitUntil) runtime.waitUntil(gerarComLog);
    else await gerarComLog;

    return json({ accepted: true, status: "generating" }, 202);
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : "unknown" }, 500);
  }
});
