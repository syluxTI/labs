/**
 * Agent — Relatório de Evolução Mensal (Execução Guiada · Controle).
 *
 * Lê: fichas de KPI + medições, progresso do Plano de 16 Semanas, atas
 * quinzenais, registro de reuniões e OKRs do ciclo.
 * Produz: RelatorioEvolucaoReport persistido como artifact
 * `relatorio_evolucao_report` (status "approved" — o consultor revisa e
 * aprova no console). O relatório é mensal e não mexe na fase: o gate da
 * Execução Guiada é a conclusão marcada pelo consultor (migração
 * 20261009120000).
 * Com `publicar: true` (botão "Atualizar relatório" do card do cliente) a
 * versão nova já sai "signed" em nome de quem clicou, substituindo a anterior.
 *
 * COMO NÃO QUEBRA (mesmo desenho do generate-core-relatorio-final):
 *   1. Tool-use forçado com streaming — sem regex em prosa.
 *   2. Schema zod valida a saída; falhou → uma passada de reparo.
 *   3. Todo número é montado AQUI (banco), via _shared/evolucao-fontes.ts:
 *      tabela de KPIs (ficha + última medição + tendência), contadores de
 *      ação e período. A IA escreve só a prosa.
 *   4. Geração em background (`waitUntil`) — a resposta sai `{accepted}` e a
 *      UI acompanha pelo artifact (generated_at novo a cada geração).
 */

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { z } from "https://esm.sh/zod@3.23.8";
import { zodToJsonSchema } from "https://esm.sh/zod-to-json-schema@3.25.2";
import { corsHeaders } from "../_shared/cors.ts";
import { callAnthropicTool } from "../_shared/anthropic-tool.ts";
import {
  contarAcoes,
  mesReferencia,
  montarKpisDoPilar,
  periodoDoRelatorio,
  semanaDoCiclo,
  type FichaKpi,
  type MedicaoKpi,
} from "../_shared/evolucao-fontes.ts";

const CLAUDE_MODEL = "claude-sonnet-4-6";
const MAX_TOKENS = 8_000;
const PILARES = ["receita", "operacao", "pessoas", "gestao"] as const;

const PILAR_LABELS: Record<string, string> = {
  receita: "Receita",
  operacao: "Operação",
  pessoas: "Pessoas",
  gestao: "Gestão",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

// ───────────────────────────── Schema ─────────────────────────────
// A IA escreve só a prosa; a tabela de KPIs e os contadores entram do banco.

const PilarEnum = z.enum(PILARES);

const SCHEMA = z.object({
  resumo_executivo: z.string().min(250).max(1200),
  /** Um por pilar DO CICLO (1 ou 2 itens) — a leitura do mês daquele pilar. */
  progresso_por_pilar: z
    .array(z.object({ pilar: PilarEnum, resumo: z.string().min(120).max(1100) }))
    .min(1)
    .max(2),
  pontos_de_atencao: z.array(z.string().min(20).max(240)).min(1).max(6),
  decisoes_do_periodo: z.array(z.string().min(15).max(240)).max(8),
  agenda_proximas_semanas: z.array(z.string().min(15).max(200)).min(2).max(8),
});

const SYSTEM_PROMPT = `Você é um consultor sênior da BRL Labs, operador da metodologia CORE, escrevendo o RELATÓRIO DE EVOLUÇÃO MENSAL do ciclo (Execução Guiada, no Controle). O documento resume o mês para o dono da empresa: o que andou, o que os indicadores mostram e o que vem nas próximas semanas.

REGRAS ABSOLUTAS
- NÃO invente dados. Todo número citado precisa existir nas FONTES (medições de KPI, progresso do plano, atas) ou ser derivação aritmética delas. Sem número, escreva qualitativamente.
- NÃO contradiga a tabela de KPIs nem os contadores de ação: eles são impressos direto do banco. Sua prosa convive com eles.
- progresso_por_pilar tem UM item por pilar do ciclo informado na tarefa (nunca pilares fora do ciclo).
- Decisões do período: só o que está registrado nas atas e no registro de reuniões. Sem registro, devolva lista vazia.
- Nomeie o problema. "Medições de KPI pararam na semana 6", não "oportunidade de melhoria na medição".
- NÃO use travessão (—) nem em-dash; use vírgula, dois-pontos ou ponto.
- Português brasileiro, registro executivo, direto.

CAMPO A CAMPO
1. resumo_executivo: 1 a 2 parágrafos. O momento do ciclo (semana X de 16), o que avançou no mês e a leitura honesta do ritmo.
2. progresso_por_pilar[].resumo: a leitura do mês daquele pilar em 3 a 5 frases (MÁXIMO 1000 caracteres): o que foi executado do plano, o que as medições mostram, onde travou.
3. pontos_de_atencao: riscos e travas reais do momento (execução atrasada, KPI sem medição, bloqueios das atas).
4. decisoes_do_periodo: decisões tomadas no período, das atas e do registro de reuniões.
5. agenda_proximas_semanas: os próximos passos concretos, alinhados às ações pendentes do plano e aos combinados das atas.

LIMITES: os campos têm teto de caracteres (o gerador REJEITA texto acima). Bullets: 1 a 2 frases cada.`;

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

    const { cycle_id, publicar } = await req.json();
    if (!cycle_id) return json({ error: "cycle_id required" }, 400);
    // `publicar`: botão "Atualizar relatório" do card do cliente (Controle).
    // A versão nova já sai ASSINADA, no lugar da anterior, sem a revisão do
    // console — decisão de produto. Só vale para chamada de usuário da UI
    // (staff logado, que assina); chamadas internas seguem como "approved".
    const publicarDireto = publicar === true && userId !== null;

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

    const principal = (cycle.pilar_principal as string | null) ?? null;
    const secundario = (cycle.pilar_secundario as string | null) ?? null;
    if (!principal) {
      return json({ error: "O ciclo ainda não tem pilar principal definido (Priorização)." }, 400);
    }
    const pilaresDoCiclo = [principal, ...(secundario ? [secundario] : [])];

    const [{ data: company }, { data: consultorProfile }] = await Promise.all([
      admin.schema("shared").from("companies").select("name, trading_name, segment").eq("id", engagement.company_id).maybeSingle(),
      cycle.consultant_user_id
        ? admin.schema("shared").from("profiles").select("full_name").eq("id", cycle.consultant_user_id).maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

    const { data: artifacts } = await admin.schema("core").from("artifacts").select("*").eq("cycle_id", cycle_id);
    const byType = (t: string) => (artifacts ?? []).filter((a) => a.artifact_type === t);
    const latest = (t: string) =>
      byType(t).sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)))[0] ?? null;

    // ── Geração em BACKGROUND ─────────────────────────────────────────
    const gerar = async (): Promise<void> => {
      const [{ data: measurements }, { data: planRows }] = await Promise.all([
        admin.schema("core").from("kpi_measurements").select("pilar, kpi_name, value, target_value, unit, status, note, measured_at").eq("cycle_id", cycle_id).order("measured_at", { ascending: true }),
        admin.schema("core").from("plan_action_progress").select("pilar, week_number, title, owner_name, status").eq("cycle_id", cycle_id),
      ]);

      // ── Números do banco (amarra dura) ──
      const hoje = new Date();
      const semanaAtual = semanaDoCiclo(cycle.started_at as string | null, hoje);
      const anterior = latest("relatorio_evolucao_report");
      const anteriorGeradoEm =
        ((anterior?.content as { generated_at?: string } | null)?.generated_at ?? null);

      const porPilar = pilaresDoCiclo.map((p) => {
        const ficha = byType("kpis").find((a) => a.pilar === p);
        const fichas = ((ficha?.content as { kpis?: FichaKpi[] } | null)?.kpis ?? []);
        return {
          pilar: p,
          kpis: montarKpisDoPilar(fichas, (measurements ?? []) as MedicaoKpi[], p),
          acoes: contarAcoes(
            (planRows ?? []).map((r) => ({
              pilar: r.pilar as string | null,
              week_number: r.week_number as number,
              status: r.status as string,
            })),
            p,
            semanaAtual,
          ),
        };
      });

      const atas = byType("ata_quinzenal").map((a) => a.content);
      const sources = {
        semana_atual_do_ciclo: semanaAtual,
        kpis_por_pilar: porPilar.map((p) => ({ pilar: p.pilar, kpis: p.kpis })),
        acoes_por_pilar: porPilar.map((p) => ({ pilar: p.pilar, ...p.acoes })),
        plano_acoes: (planRows ?? []).filter((r) => pilaresDoCiclo.includes(String(r.pilar))),
        medicoes: measurements ?? [],
        atas_quinzenais: atas,
        registro_reunioes: latest("registro_reunioes")?.content ?? null,
        okrs: byType("okr")
          .filter((a) => pilaresDoCiclo.includes(String(a.pilar)))
          .map((a) => ({ pilar: a.pilar, content: a.content })),
      };

      const empresaNome = company?.trading_name || company?.name || "Empresa";
      const userMessage = `Escreva o Relatório de Evolução Mensal do Ciclo ${cycle.cycle_number} da empresa "${empresaNome}" (segmento: ${company?.segment ?? "não informado"}).

Mês de referência: ${mesReferencia(hoje)}. Semana atual do ciclo: ${semanaAtual} de 16.
PILARES DO CICLO: principal = ${PILAR_LABELS[principal] ?? principal}${secundario ? `, secundário = ${PILAR_LABELS[secundario] ?? secundario}` : " (pilar único)"}. progresso_por_pilar tem exatamente ${pilaresDoCiclo.length} item(ns), nesta ordem: ${pilaresDoCiclo.join(", ")}.

TABELA DE KPIS E CONTADORES (amarra dura, impressos direto do banco; não os reescreva, só comente):
${JSON.stringify(porPilar)}

FONTES DE DADOS (use EXCLUSIVAMENTE isto):
${JSON.stringify(sources)}`;

      const tool = {
        name: "emitir_relatorio_evolucao",
        description: "Emite o Relatório de Evolução Mensal do ciclo CORE no formato exigido pelo console.",
        // deno-lint-ignore no-explicit-any
        input_schema: zodToJsonSchema(SCHEMA as any) as Record<string, unknown>,
      };
      const chamar = (msg: string) =>
        callAnthropicTool(anthropicKey, CLAUDE_MODEL, "relatorio-evolucao", SYSTEM_PROMPT, msg, tool, MAX_TOKENS);

      let result = await chamar(userMessage);
      if (!result.ok) {
        console.error(`[generate-core-relatorio-evolucao] Claude API error cycle=${cycle_id}: ${result.body}`);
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
          console.error(`[generate-core-relatorio-evolucao] Claude API error (repair) cycle=${cycle_id}: ${result.body}`);
          return;
        }
        parsed = SCHEMA.safeParse(result.input);
        if (!parsed.success) {
          console.error(
            `[generate-core-relatorio-evolucao] validação falhou após reparo cycle=${cycle_id}:`,
            JSON.stringify(parsed.error.issues.slice(0, 12)),
          );
          return;
        }
      }

      // ── Números determinísticos + capa (por cima da prosa da IA) ────
      const dataFormatada = `${String(hoje.getDate()).padStart(2, "0")}/${String(hoje.getMonth() + 1).padStart(2, "0")}/${hoje.getFullYear()}`;
      const resumos = new Map(parsed.data.progresso_por_pilar.map((p) => [p.pilar, p.resumo]));
      const report = {
        capa: {
          empresa: empresaNome,
          data: dataFormatada,
          consultor: consultorProfile?.full_name ?? null,
          subtitulo: "Relatório de Evolução Mensal",
        },
        mes_referencia: mesReferencia(hoje),
        periodo: periodoDoRelatorio(anteriorGeradoEm, hoje),
        resumo_executivo: parsed.data.resumo_executivo,
        progresso_por_pilar: porPilar.map((p) => ({
          pilar: p.pilar,
          resumo: resumos.get(p.pilar as (typeof PILARES)[number]) ?? "",
          kpis: p.kpis,
          acoes_concluidas: p.acoes.concluidas,
          acoes_pendentes: p.acoes.pendentes,
          acoes_atrasadas: p.acoes.atrasadas,
        })),
        pontos_de_atencao: parsed.data.pontos_de_atencao,
        decisoes_do_periodo: parsed.data.decisoes_do_periodo,
        agenda_proximas_semanas: parsed.data.agenda_proximas_semanas,
      };

      const wrapper = { version: 1, generated_at: new Date().toISOString(), model: CLAUDE_MODEL, report };
      const { data: existing } = await admin
        .schema("core")
        .from("artifacts")
        .select("id")
        .eq("cycle_id", cycle_id)
        .eq("artifact_type", "relatorio_evolucao_report")
        .maybeSingle();
      const base = {
        cycle_id,
        fase: "execucao_guiada",
        artifact_type: "relatorio_evolucao_report",
        title: "Relatório de Evolução Mensal",
        content: wrapper,
        status: publicarDireto ? "signed" : "approved",
        ...(publicarDireto
          ? { signed_by: userId, signed_at: new Date().toISOString() }
          : {}),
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
      console.log(`[generate-core-relatorio-evolucao] relatório persistido cycle=${cycle_id}`);
    };

    const gerarComLog = gerar().catch((e) => {
      console.error(
        `[generate-core-relatorio-evolucao] geração falhou cycle=${cycle_id}:`,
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
