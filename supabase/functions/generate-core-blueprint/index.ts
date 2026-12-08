/**
 * Agent — Blueprint da Área CORE (Fase 4, por pilar).
 * Produces: BlueprintReport stored as artifact `blueprint_report` tagged with pilar.
 */

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const CLAUDE_MODEL = "claude-sonnet-4-6";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

const SYSTEM_PROMPT = `Você é um consultor sênior CORE produzindo o Blueprint da Área.

REGRAS:
- Blueprint é cliente-específico. Nada genérico.
- Cada afirmação do estado atual precisa ter base no diagnóstico/entrevistas.
- Estado alvo realista para 16 semanas de execução.
- Diretrizes de execução são PRINCÍPIOS do "como", não ações (ações vão no Plano de 16 Semanas).
- Português brasileiro, tom executivo.

FLUXO ESTRUTURAL (fluxo_estrutural) — o desenho que a tela de Arquitetura mostra:
- 3 camadas, nesta ordem e com estes nomes: "Entrada do sistema", "Execução e controle", "Saída e feedback". Cada camada com 2 a 3 nós (o fluxo inteiro tem 6 a 9 nós).
- Cada nó: titulo curto (2-3 palavras, ex.: "Triagem de Demanda"), responsavel (quem executa, R: um PAPEL da estrutura funcional, ex.: "Adv. Jr.", "Líder Op."), aprovador (quem aprova, A: um papel; null se não há aprovação formal), itens (3-4 regras/critérios do nó, 1 frase cada: canal, prazo, critério de aceite, o que acontece na exceção).
- Use os papéis que você mesmo definiu em estrutura_funcional.papeis. O dono NÃO pode ser aprovador de todos os nós: o desenho existe para tirar o dono do fluxo operacional diário.
- etapas: 5 a 8 palavras curtas com o fluxo resumido em sequência (ex.: Triagem → Abertura → Atribuição → Execução → Revisão → Entrega → Encerramento).
- gargalo_original: titulo + texto do gargalo estrutural que o diagnóstico identificou (ex.: "Revisão 100% centralizada no dono").
- intervencao_core: titulo + texto do que muda no fluxo para eliminar o gargalo, com a semana em que entra.
- meta_fim_ciclo: titulo + texto do estado da área na semana 16.

FORMATO DE SAÍDA — JSON exato:
{
  "capa": { "empresa": string, "data": string, "consultor": string|null, "subtitulo": "Blueprint da Área" },
  "pilar": "gestao"|"pessoas"|"operacao"|"receita",
  "proposito_no_negocio": string,
  "conexao_outros_pilares": string,
  "estrutura_funcional": {
    "papeis": [ { "nome": string, "responsabilidades": string[] } ],
    "atividades_criticas": string[]
  },
  "processos_criticos": [
    { "nome": string, "descricao": string, "dono": string }
  ],
  "indicadores_gerenciais": [
    { "nome": string, "o_que_mede": string, "uso_na_gestao": string }
  ],
  "estado_atual": string,
  "estado_alvo_fim_ciclo": string,
  "gap_analysis": [ { "dimensao": string, "gap": string } ],
  "diretrizes_execucao": string[],
  "fluxo_estrutural": {
    "camadas": [ { "nome": string, "nos": [ { "titulo": string, "responsavel": string, "aprovador": string|null, "itens": string[] } ] } ],
    "etapas": string[],
    "gargalo_original": { "titulo": string, "texto": string },
    "intervencao_core": { "titulo": string, "texto": string },
    "meta_fim_ciclo": { "titulo": string, "texto": string }
  }
}`;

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

    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer "))
      return json({ error: "Unauthorized" }, 401);
    const { data: userRes } = await admin.auth.getUser(
      authHeader.replace("Bearer ", ""),
    );
    if (!userRes.user) return json({ error: "Invalid token" }, 401);
    const { data: isStaff } = await admin.rpc("is_internal_staff", {
      _user_id: userRes.user.id,
    });
    if (!isStaff) return json({ error: "Staff only" }, 403);

    const { cycle_id, pilar } = await req.json();
    if (!cycle_id || !pilar)
      return json({ error: "cycle_id and pilar required" }, 400);
    if (!["gestao", "pessoas", "operacao", "receita"].includes(pilar))
      return json({ error: "Invalid pilar" }, 400);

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

    const { data: company } = await admin
      .schema("shared")
      .from("companies")
      .select("name, trading_name, segment")
      .eq("id", engagement.company_id)
      .maybeSingle();

    const { data: artifacts } = await admin
      .schema("core")
      .from("artifacts")
      .select("*")
      .eq("cycle_id", cycle_id);

    const diagnosticoReport =
      artifacts?.find((a) => a.artifact_type === "diagnostico_estrutural_report")
        ?.content ?? null;
    const mapaDecisaoReport =
      artifacts?.find((a) => a.artifact_type === "mapa_decisao_report")
        ?.content ?? null;
    const entrevistasDoPilar = (artifacts ?? []).filter(
      (a) => a.artifact_type === "entrevista_lider" && a.pilar === pilar,
    );
    const blueprintRascunho = artifacts?.find(
      (a) => a.artifact_type === "blueprint" && a.pilar === pilar,
    )?.content;

    const sources = {
      diagnostico_estrutural_report: diagnosticoReport,
      mapa_decisao_report: mapaDecisaoReport,
      entrevistas_do_pilar: entrevistasDoPilar.map((a) => a.content),
      blueprint_rascunho_do_consultor: blueprintRascunho,
    };

    const today = new Date();
    const dataFormatada = `${String(today.getDate()).padStart(2, "0")}/${String(today.getMonth() + 1).padStart(2, "0")}/${today.getFullYear()}`;
    const empresaNome = company?.trading_name || company?.name || "Empresa";

    const userMessage = `Gere o Blueprint da Área do pilar "${pilar}" para "${empresaNome}" (segmento: ${company?.segment ?? "—"}).

Data: ${dataFormatada}.
Pilar principal do ciclo: ${cycle.pilar_principal}
Pilar secundário do ciclo: ${cycle.pilar_secundario ?? "nenhum"}

FONTES:
${JSON.stringify(sources, null, 2)}`;

    const resp = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": anthropicKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: CLAUDE_MODEL,
        max_tokens: 9000,
        system: comRegrasDeEstilo(SYSTEM_PROMPT),
        messages: [{ role: "user", content: userMessage }],
      }),
    });
    if (!resp.ok) {
      const errText = await resp.text();
      return json({ error: "Claude API error", details: errText }, 502);
    }

    const claudeResult = await resp.json();
    const rawText = claudeResult.content?.[0]?.text ?? "";
    const match = rawText.match(/\{[\s\S]*\}/);
    if (!match) return json({ error: "No JSON in Claude response" }, 502);
    let reportJson: unknown;
    try {
      reportJson = JSON.parse(match[0]);
    } catch (e) {
      return json({ error: "Failed to parse JSON", details: String(e) }, 502);
    }

    const wrapper = {
      version: 1,
      generated_at: new Date().toISOString(),
      model: CLAUDE_MODEL,
      report: reportJson,
    };

    const { data: existing } = await admin
      .schema("core")
      .from("artifacts")
      .select("id")
      .eq("cycle_id", cycle_id)
      .eq("artifact_type", "blueprint_report")
      .eq("pilar", pilar)
      .maybeSingle();

    const base = {
      cycle_id,
      fase: "arquitetura",
      artifact_type: "blueprint_report",
      pilar,
      title: `Blueprint — ${pilar}`,
      content: wrapper,
      status: "approved",
    };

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
        .insert({ ...base, created_by: userRes.user.id });
    }

    return json({ success: true, report: reportJson, wrapper });
  } catch (err) {
    return json(
      { error: err instanceof Error ? err.message : "unknown" },
      500,
    );
  }
});
