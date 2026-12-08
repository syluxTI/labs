/**
 * Agent — Análise PESTEL Completa (Fase 7 — Consolidação).
 *
 * Lê: empresa (segmento), diagnóstico estrutural (sumário, contradições, causa
 * raiz), mapa de decisão, blueprints (estado atual/alvo), relatório final se
 * já existir, KPIs e medições. Produz: PestelCompletoReport com os metadados
 * que a tela de Consolidação renderiza por dimensão (título, tipo de impacto,
 * horizonte, controle, relevância 1-5, fator crítico) e as fontes citadas.
 * Persistido como artifact `pestel_completo_report`.
 *
 * Mesmo desenho do generate-core-relatorio-final: tool-use + zod + reparo +
 * geração em background.
 */

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { z } from "https://esm.sh/zod@3.23.8";
import { zodToJsonSchema } from "https://esm.sh/zod-to-json-schema@3.25.2";
import { corsHeaders } from "../_shared/cors.ts";
import { callAnthropicTool } from "../_shared/anthropic-tool.ts";

const CLAUDE_MODEL = "claude-sonnet-4-6";
const MAX_TOKENS = 12_000;

const DIMENSOES = ["politico", "economico", "social", "tecnologico", "ambiental", "legal"] as const;
const DIMENSAO_LABEL: Record<(typeof DIMENSOES)[number], string> = {
  politico: "Política",
  economico: "Econômica",
  social: "Social",
  tecnologico: "Tecnológica",
  ambiental: "Ecológica",
  legal: "Legislação",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

// ───────────────────────────── Schema ─────────────────────────────

const Dimensao = z.object({
  id: z.enum(DIMENSOES),
  label: z.string().min(4).max(30),
  titulo: z.string().min(40).max(170),
  panorama: z.string().min(300).max(1100),
  fatores_relevantes: z.array(z.string().min(20).max(200)).min(2).max(5),
  riscos: z.array(z.string().min(60).max(320)).min(2).max(4),
  oportunidades: z.array(z.string().min(60).max(320)).min(2).max(4),
  impacto_no_negocio: z.enum(["baixo", "medio", "alto"]),
  tipo_impacto: z.enum(["ameaca", "oportunidade", "duplo"]),
  horizonte: z.enum(["imediato", "medio_prazo", "estrutural"]),
  controle: z.enum(["baixo", "medio", "alto"]),
  relevancia: z.number().int().min(1).max(5),
  fator_critico: z.string().min(40).max(180),
});

const ESTRUTURAL = z.object({
  introducao: z.string().min(200).max(900),
  dimensoes: z.array(Dimensao).length(6),
  sintese_estrategica: z.string().min(250).max(1200),
  recomendacoes_pela_leitura_externa: z.array(z.string().min(30).max(240)).min(3).max(6),
  fontes: z.array(z.string().min(4).max(60)).min(3).max(12),
});

const VALIDADO = ESTRUTURAL.superRefine((r, ctx) => {
  const ids = r.dimensoes.map((d) => d.id);
  if (!DIMENSOES.every((d) => ids.includes(d))) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["dimensoes"],
      message: "dimensoes precisa conter cada uma das 6 dimensões (politico, economico, social, tecnologico, ambiental, legal) exatamente uma vez",
    });
  }
});

const SYSTEM_PROMPT = `Você é um consultor sênior da BRL Labs, operador da metodologia CORE, escrevendo a ANÁLISE PESTEL COMPLETA de uma empresa ao fim de um ciclo de 16 semanas (Fase 7 — Consolidação). Você passou meses dentro da empresa: a análise é do SETOR e do MACROAMBIENTE, mas lida pela lente do que o diagnóstico revelou sobre esta empresa específica.

REGRAS ABSOLUTAS
- Cada dimensão precisa de fatos do macroambiente com fonte nomeada (órgão + ano, ex.: "CNJ, 2024", "Serasa, jun/2025", "IBGE, 2025"). Cite só fontes reais e conhecidas; se não tem certeza de um número, escreva qualitativamente e sem número. NÃO invente estatísticas.
- Conecte cada fator à empresa: o que o diagnóstico mostrou (gargalos, KPIs, dependência do dono) define se um fator externo é ameaça, oportunidade ou os dois, e se a empresa tem controle sobre a resposta.
- As 6 dimensões são EXATAMENTE politico, economico, social, tecnologico, ambiental (ecológica: digitalização, operação remota, sustentabilidade, estrutura física) e legal, uma vez cada, nesta ordem.
- NÃO use travessão (—) nem em-dash; use vírgula, dois-pontos ou ponto.
- Português brasileiro, registro executivo.

CAMPO A CAMPO (por dimensão)
- label: o nome da dimensão (Política, Econômica, Social, Tecnológica, Ecológica, Legislação).
- titulo: a manchete da dimensão em 1 frase (ex.: "Pressão inflacionária sobre custos operacionais, inadimplência e acesso a crédito pelas PMEs clientes").
- panorama: 1 parágrafo denso com o contexto do setor, com números e fontes quando existirem.
- fatores_relevantes: 2 a 5 fatores em 1 frase.
- riscos (ameaças identificadas) e oportunidades: 2 a 4 cada, 1 a 2 frases, sempre ligando ao negócio.
- impacto_no_negocio: baixo | medio | alto.
- tipo_impacto: ameaca | oportunidade | duplo (ameaça e oportunidade ao mesmo tempo).
- horizonte: imediato | medio_prazo | estrutural.
- controle: quanto a empresa controla a RESPOSTA ao fator: baixo | medio | alto.
- relevancia: 1 (baixa) a 5 (crítica) para ESTA empresa.
- fator_critico: 1 frase que resume o fator que mais importa nessa dimensão (vai numa tabela-síntese).

RAIZ
- introducao: por que a PESTEL agora, ao fim do ciclo, e como ler o documento.
- sintese_estrategica: a leitura cruzada das 6 dimensões: onde o ambiente externo pressiona exatamente o gargalo interno, e onde a estrutura construída no ciclo vira vantagem.
- recomendacoes_pela_leitura_externa: 3 a 6 recomendações concretas derivadas da leitura externa.
- fontes: a lista de fontes citadas (ex.: "CNJ 2024").

LIMITES: os campos têm teto de caracteres (o gerador REJEITA texto acima do teto). panorama até 1100; riscos/oportunidades até 320 cada; titulo até 170; fator_critico até 180.`;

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

    const { data: cycle } = await admin.schema("core").from("cycles").select("*").eq("id", cycle_id).maybeSingle();
    if (!cycle) return json({ error: "Cycle not found" }, 404);
    const { data: engagement } = await admin
      .schema("core")
      .from("engagements")
      .select("*")
      .eq("id", cycle.engagement_id)
      .maybeSingle();
    if (!engagement) return json({ error: "Engagement not found" }, 404);

    const [{ data: company }, { data: consultorProfile }, { data: matriz }] = await Promise.all([
      admin.schema("shared").from("companies").select("name, trading_name, segment").eq("id", engagement.company_id).maybeSingle(),
      cycle.consultant_user_id
        ? admin.schema("shared").from("profiles").select("full_name").eq("id", cycle.consultant_user_id).maybeSingle()
        : Promise.resolve({ data: null }),
      admin.schema("core").from("matriz_decisao").select("*").eq("cycle_id", cycle_id).maybeSingle(),
    ]);

    const gerar = async (): Promise<void> => {
      const { data: artifacts } = await admin.schema("core").from("artifacts").select("*").eq("cycle_id", cycle_id);
      const byType = (t: string) => (artifacts ?? []).filter((a) => a.artifact_type === t);
      const latest = (t: string) =>
        byType(t).sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)))[0] ?? null;
      const reportOf = (a: { content?: unknown } | null) =>
        (a?.content as { report?: unknown } | null)?.report ?? a?.content ?? null;
      const { data: measurements } = await admin
        .schema("core")
        .from("kpi_measurements")
        .select("pilar, kpi_name, value, target_value, unit, measured_at")
        .eq("cycle_id", cycle_id)
        .order("measured_at", { ascending: true });

      const diagnostico = reportOf(latest("diagnostico_estrutural_report")) as Record<string, unknown> | null;
      const sources = {
        matriz_decisao: matriz
          ? {
              indice_core: matriz.indice_core,
              indice_classificacao: matriz.indice_classificacao,
              pilar_scores: matriz.pilar_scores,
              financeiro_score: matriz.financeiro_score,
              pilar_principal: matriz.pilar_principal,
              pilar_secundario: matriz.pilar_secundario,
            }
          : null,
        diagnostico_estrutural: diagnostico
          ? {
              sumario: diagnostico.sumario,
              matriz_contradicoes: diagnostico.matriz_contradicoes,
              arvore_causa_raiz: diagnostico.arvore_causa_raiz,
              mapa_perdas: diagnostico.mapa_perdas,
            }
          : null,
        mapa_decisao_report: reportOf(latest("mapa_decisao_report")),
        blueprints: byType("blueprint_report").map((a) => {
          const r = reportOf(a) as Record<string, unknown> | null;
          return { pilar: a.pilar, estado_atual: r?.estado_atual ?? null, estado_alvo_fim_ciclo: r?.estado_alvo_fim_ciclo ?? null };
        }),
        kpis_definidos: byType("kpis").map((a) => ({ pilar: a.pilar, content: a.content })),
        medicoes_de_kpi: measurements ?? [],
        relatorio_final: reportOf(latest("relatorio_final_report")),
        direcionamento: latest("direcionamento")?.content ?? null,
      };

      const empresaNome = company?.trading_name || company?.name || "Empresa";
      const hoje = new Date();
      const userMessage = `Escreva a Análise PESTEL Completa da empresa "${empresaNome}" (segmento: ${company?.segment ?? "não informado"}), ao fim do Ciclo ${cycle.cycle_number}.

Data de referência: ${hoje.toISOString().slice(0, 10)}.
Pilar principal do ciclo: ${cycle.pilar_principal ?? "não definido"}. Pilar secundário: ${cycle.pilar_secundario ?? "nenhum"}.

O QUE O DIAGNÓSTICO E O CICLO MOSTRARAM SOBRE ESTA EMPRESA (use como lente para julgar cada fator externo):
${JSON.stringify(sources)}`;

      const tool = {
        name: "emitir_pestel_completo",
        description: "Emite a Análise PESTEL Completa no formato exigido pela tela de Consolidação.",
        // deno-lint-ignore no-explicit-any
        input_schema: zodToJsonSchema(ESTRUTURAL as any) as Record<string, unknown>,
      };
      const chamar = (msg: string) =>
        callAnthropicTool(anthropicKey, CLAUDE_MODEL, "pestel-completo", SYSTEM_PROMPT, msg, tool, MAX_TOKENS);

      let result = await chamar(userMessage);
      if (!result.ok) {
        console.error(`[generate-core-pestel-completo] Claude API error cycle=${cycle_id}: ${result.body}`);
        return;
      }
      let parsed = VALIDADO.safeParse(result.input);
      if (!parsed.success) {
        const issues = parsed.error.issues.map((i) => `- ${i.path.join(".")}: ${i.message}`).join("\n");
        result = await chamar(`${userMessage}

SUA RESPOSTA ANTERIOR FALHOU NA VALIDAÇÃO. Erros:
${issues}

RESPOSTA ANTERIOR (corrija APENAS o necessário e reemita o objeto COMPLETO):
${JSON.stringify(result.input)}`);
        if (!result.ok) {
          console.error(`[generate-core-pestel-completo] Claude API error (repair) cycle=${cycle_id}: ${result.body}`);
          return;
        }
        parsed = VALIDADO.safeParse(result.input);
        if (!parsed.success) {
          console.error(
            `[generate-core-pestel-completo] validação falhou após reparo cycle=${cycle_id}:`,
            JSON.stringify(parsed.error.issues.slice(0, 12)),
          );
          return;
        }
      }

      const dataFormatada = `${String(hoje.getDate()).padStart(2, "0")}/${String(hoje.getMonth() + 1).padStart(2, "0")}/${hoje.getFullYear()}`;
      const report = {
        capa: {
          empresa: empresaNome,
          data: dataFormatada,
          consultor: consultorProfile?.full_name ?? null,
          subtitulo: "Análise PESTEL Completa",
        },
        ...parsed.data,
        // Ordem canônica P-E-S-T-E-L, rótulos padronizados.
        dimensoes: DIMENSOES.map((id) => {
          const d = parsed.data.dimensoes.find((x) => x.id === id)!;
          return { ...d, label: DIMENSAO_LABEL[id] };
        }),
      };

      const wrapper = { version: 1, generated_at: new Date().toISOString(), model: CLAUDE_MODEL, report };
      const { data: existing } = await admin
        .schema("core")
        .from("artifacts")
        .select("id")
        .eq("cycle_id", cycle_id)
        .eq("artifact_type", "pestel_completo_report")
        .maybeSingle();
      const base = {
        cycle_id,
        fase: "consolidacao",
        artifact_type: "pestel_completo_report",
        title: "Análise PESTEL Completa",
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
      console.log(`[generate-core-pestel-completo] relatório persistido cycle=${cycle_id}`);
    };

    const gerarComLog = gerar().catch((e) => {
      console.error(
        `[generate-core-pestel-completo] geração falhou cycle=${cycle_id}:`,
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
