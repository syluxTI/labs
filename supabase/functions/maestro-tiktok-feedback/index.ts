import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

// ─── Tool definition for structured output ─────────────────────────
const TIKTOK_FEEDBACK_TOOL = {
  name: "tiktok_feedback",
  description: "Gera feedback estruturado sobre um perfil de TikTok analisado.",
  input_schema: {
    type: "object",
    required: [
      "pontuacao_geral",
      "pontuacao_categorias",
      "bio",
      "conteudo",
      "engajamento",
      "hashtags_e_sons",
      "acoes_prioritarias",
    ],
    properties: {
      pontuacao_geral: {
        type: "integer",
        description: "Nota geral do perfil de 0 a 100",
        minimum: 0,
        maximum: 100,
      },
      pontuacao_categorias: {
        type: "object",
        required: ["bio", "conteudo", "engajamento", "hashtags_e_sons"],
        properties: {
          bio: { type: "integer", minimum: 1, maximum: 10 },
          conteudo: { type: "integer", minimum: 1, maximum: 10 },
          engajamento: { type: "integer", minimum: 1, maximum: 10 },
          hashtags_e_sons: { type: "integer", minimum: 1, maximum: 10 },
        },
      },
      bio: {
        type: "object",
        required: ["analise", "pontos_fortes", "melhorias"],
        properties: {
          analise: { type: "string", description: "Análise da bio em 2-3 frases" },
          pontos_fortes: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 4 },
          melhorias: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 4 },
        },
      },
      conteudo: {
        type: "object",
        required: [
          "analise",
          "duracao_avaliacao",
          "duracao_recomendada",
          "hook_avaliacao",
          "consistencia_avaliacao",
          "frequencia_recomendada",
          "dicas",
        ],
        properties: {
          analise: { type: "string", description: "Análise da estratégia de conteúdo em 2-3 frases" },
          duracao_avaliacao: { type: "string", description: "Avaliação da duração média dos vídeos vs. ideal para o nicho" },
          duracao_recomendada: { type: "string", description: "Faixa ideal recomendada (ex: 30-45s)" },
          hook_avaliacao: { type: "string", description: "Avaliação dos primeiros 3 segundos / hooks com base nas captions e vídeos com mais views" },
          consistencia_avaliacao: { type: "string", description: "Avaliação da consistência de postagem" },
          frequencia_recomendada: { type: "string", description: "Frequência ideal recomendada (ex: 1x por dia, 5x por semana)" },
          temas_que_funcionam: { type: "array", items: { type: "string" }, description: "Temas/formatos com melhor performance baseado nos dados", maxItems: 5 },
          dicas: { type: "array", items: { type: "string" }, minItems: 2, maxItems: 5 },
        },
      },
      engajamento: {
        type: "object",
        required: [
          "analise",
          "classificacao",
          "benchmark",
          "fatores_positivos",
          "como_melhorar",
        ],
        properties: {
          analise: { type: "string", description: "Diagnóstico do engajamento em 2-3 frases. Compare engagement rate (likes+coment+shares)/views com benchmarks." },
          classificacao: { type: "string", enum: ["muito_baixo", "abaixo_da_media", "na_media", "acima_da_media", "excelente"] },
          benchmark: { type: "string", description: "Comparação com benchmarks do TikTok (engajamento médio 5-9%, bom 9-15%, viral 15%+)" },
          fatores_positivos: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 3 },
          como_melhorar: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 4 },
        },
      },
      hashtags_e_sons: {
        type: "object",
        required: ["analise", "hashtags_recomendadas", "estrategia_sons"],
        properties: {
          analise: { type: "string", description: "Análise da estratégia de hashtags + sons em 2-3 frases" },
          hashtags_efetivas: { type: "array", items: { type: "string" }, description: "Hashtags do perfil que estão funcionando bem" },
          hashtags_substituir: { type: "array", items: { type: "string" }, description: "Hashtags genéricas/saturadas que podem ser substituídas" },
          hashtags_recomendadas: { type: "array", items: { type: "string" }, minItems: 5, maxItems: 12, description: "Mix de hashtags amplas + de nicho recomendadas" },
          estrategia_sons: { type: "string", description: "Recomendação de estratégia de sons: usar trending vs. originais, e quando" },
        },
      },
      acoes_prioritarias: {
        type: "array",
        minItems: 3,
        maxItems: 5,
        items: {
          type: "object",
          required: ["titulo", "descricao", "prioridade"],
          properties: {
            titulo: { type: "string" },
            descricao: { type: "string" },
            prioridade: { type: "string", enum: ["alta", "media", "baixa"] },
          },
        },
      },
    },
  },
};

// ─── Main handler ──────────────────────────────────────────────────
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    if (!ANTHROPIC_API_KEY) {
      return jsonResponse({ error: "ANTHROPIC_API_KEY not configured" }, 500);
    }

    const authHeader = req.headers.get("authorization");
    if (!authHeader) {
      return jsonResponse({ error: "Authorization header required" }, 401);
    }

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      db: { schema: "maestro" },
    });
    const anonClient = createClient(
      SUPABASE_URL,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );
    const { data: { user }, error: authError } = await anonClient.auth.getUser();
    if (authError || !user) {
      return jsonResponse({ error: "Nao autorizado" }, 401);
    }

    const { analysis_id } = await req.json();
    if (!analysis_id) {
      return jsonResponse({ error: "analysis_id e obrigatorio" }, 400);
    }

    const { data: analysis, error: fetchError } = await supabase
      .from("tiktok_analyses")
      .select("*")
      .eq("id", analysis_id)
      .eq("user_id", user.id)
      .single();

    if (fetchError || !analysis) {
      return jsonResponse({ error: "Analise nao encontrada" }, 404);
    }

    if (!analysis.scraped_data?.extracted) {
      return jsonResponse({ error: "Dados do perfil ainda nao foram coletados" }, 400);
    }

    const data = analysis.scraped_data.extracted;
    const {
      profile,
      metrics,
      hashtags,
      music,
      dayDistribution,
      hourDistribution,
      durationDistribution,
      videos,
    } = data;

    const systemPrompt = `Voce e um especialista em marketing digital e TikTok para negocios brasileiros.
Sua funcao e analisar dados de um perfil do TikTok e gerar feedback acionavel e especifico.

REGRAS:
- Todos os textos em portugues brasileiro
- Seja especifico e acionavel — evite conselhos genericos
- O TikTok premia retencao + watch time. Considere a duracao dos videos: 21-34s tem maior taxa de conclusao; 35-60s e bom para storytelling; 1-3min so funciona com tema muito forte
- Engajamento no TikTok: (likes + comentarios + compartilhamentos) / views. Benchmarks: medio 5-9%, bom 9-15%, viral 15%+
- Compartilhamentos e saves valem MAIS que likes — sao sinais fortes de relevancia
- Para a pontuacao geral (0-100), pese: bio 10%, conteudo 40%, engajamento 35%, hashtags+sons 15%
- Sons originais constroem identidade; sons trending dao alcance — recomende mix conforme objetivo
- Para acoes prioritarias, ordene por impacto e seja implementavel imediatamente
- Considere o tamanho da conta (micro <10K, pequena 10-50K, media 50-500K, grande >500K) para calibrar benchmarks

Responda usando a tool \`tiktok_feedback\` com o feedback completo.`;

    const topVideosByPlays = [...videos].sort((a: any, b: any) => b.plays - a.plays).slice(0, 10);
    const topVideosByEngagement = [...videos]
      .map((v: any) => ({
        ...v,
        engRatio: v.plays > 0 ? ((v.likes + v.comments + v.shares) / v.plays) * 100 : 0,
      }))
      .sort((a: any, b: any) => b.engRatio - a.engRatio)
      .slice(0, 5);

    const userMessage = `Analise este perfil do TikTok e gere feedback detalhado:

PERFIL:
- Username: @${profile.username}
- Nome: ${profile.nickName}
- Biografia: "${profile.biography}"
- Seguidores: ${profile.followers?.toLocaleString("pt-BR")}
- Seguindo: ${profile.following?.toLocaleString("pt-BR")}
- Curtidas totais: ${profile.hearts?.toLocaleString("pt-BR")}
- Total de videos: ${profile.videoCount}
- Verificado: ${profile.isVerified ? "Sim" : "Nao"}
- Regiao: ${profile.region || "Nao definida"}

METRICAS (calculadas sobre os ${videos.length} videos mais recentes):
- Engajamento (likes+coment+shares)/views: ${metrics.engagementRate}%
- Engajamento por seguidor: ${metrics.followerEngagementRate}%
- Media de plays: ${metrics.avgPlays?.toLocaleString("pt-BR")}
- Media de likes: ${metrics.avgLikes?.toLocaleString("pt-BR")}
- Media de comentarios: ${metrics.avgComments?.toLocaleString("pt-BR")}
- Media de compartilhamentos: ${metrics.avgShares?.toLocaleString("pt-BR")}
- Media de saves: ${metrics.avgSaves?.toLocaleString("pt-BR")}
- Duracao media: ${metrics.avgDurationSec}s
- Frequencia de postagem: ${metrics.postingFrequency}
- Padrao de postagem: ${metrics.postingPattern} ${metrics.patternDetail ? `(${metrics.patternDetail})` : ""}

HASHTAGS USADAS (com frequencia):
${hashtags.map((h: any) => `${h.tag} (${h.count}x)`).join(", ") || "Nenhuma"}

SONS/MUSICAS MAIS USADOS:
${music.map((m: any) => `"${m.name}" ${m.original ? "[ORIGINAL]" : `por ${m.author}`} (${m.count}x)`).join("; ") || "Nenhum"}

DISTRIBUICAO POR DIA:
${Object.entries(dayDistribution).map(([d, c]) => `${d}: ${c}`).join(", ") || "N/A"}

DISTRIBUICAO POR HORARIO:
${Object.entries(hourDistribution).sort(([a], [b]) => a.localeCompare(b)).map(([h, c]) => `${h}: ${c}`).join(", ") || "N/A"}

DISTRIBUICAO POR DURACAO:
${Object.entries(durationDistribution).map(([d, c]) => `${d}: ${c}`).join(", ") || "N/A"}

TOP 10 VIDEOS POR VIEWS:
${topVideosByPlays.map((v: any, i: number) => `${i + 1}. ${v.plays.toLocaleString("pt-BR")} views | ${v.likes} likes, ${v.comments} coment, ${v.shares} shares, ${v.saves} saves | ${v.duration}s${v.isPinned ? " [FIXADO]" : ""} | "${(v.text || "").substring(0, 150)}" | Hashtags: ${v.hashtags.slice(0, 5).join(" ") || "nenhuma"}`).join("\n")}

TOP 5 VIDEOS POR TAXA DE ENGAJAMENTO:
${topVideosByEngagement.map((v: any, i: number) => `${i + 1}. ${v.engRatio.toFixed(1)}% eng | ${v.plays} views, ${v.likes} likes, ${v.shares} shares | ${v.duration}s | "${(v.text || "").substring(0, 150)}"`).join("\n")}`;

    console.log(`Generating TikTok feedback for @${profile.username}...`);
    const claudeResponse = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-haiku-4-5-20251001",
        max_tokens: 8192,
        system: comRegrasDeEstilo(systemPrompt),
        messages: [{ role: "user", content: userMessage }],
        tools: [TIKTOK_FEEDBACK_TOOL],
        tool_choice: { type: "tool", name: "tiktok_feedback" },
      }),
    });

    if (!claudeResponse.ok) {
      const errBody = await claudeResponse.text();
      console.error("Anthropic error:", claudeResponse.status, errBody);
      return jsonResponse({
        error: "Erro ao gerar feedback com IA",
        upstream_status: claudeResponse.status,
        upstream_body: errBody.slice(0, 1500),
      }, 502);
    }

    const claudeResult = await claudeResponse.json();

    const toolBlock = claudeResult.content?.find(
      (b: any) => b.type === "tool_use" && b.name === "tiktok_feedback"
    );

    let feedback: any;
    if (toolBlock?.input) {
      feedback = toolBlock.input;
    } else {
      const rawText = claudeResult.content?.find((b: any) => b.type === "text")?.text ?? "";
      const jsonMatch = rawText.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        console.error("No tool_use block or JSON in response");
        return jsonResponse({ error: "Erro ao interpretar resposta da IA" }, 500);
      }
      try {
        feedback = JSON.parse(jsonMatch[0]);
      } catch {
        return jsonResponse({ error: "Erro ao interpretar resposta da IA" }, 500);
      }
    }

    function deepParseStrings(obj: any): any {
      if (typeof obj === "string") {
        try {
          const parsed = JSON.parse(obj);
          return typeof parsed === "object" ? deepParseStrings(parsed) : parsed;
        } catch { return obj; }
      }
      if (Array.isArray(obj)) return obj.map(deepParseStrings);
      if (obj && typeof obj === "object") {
        const result: any = {};
        for (const [k, v] of Object.entries(obj)) result[k] = deepParseStrings(v);
        return result;
      }
      return obj;
    }
    feedback = deepParseStrings(feedback);

    const now = new Date().toISOString();
    await supabase
      .from("tiktok_analyses")
      .update({
        analysis_result: feedback,
        completed_at: now,
      })
      .eq("id", analysis_id);

    console.log(`Feedback generated for @${profile.username} (id: ${analysis_id})`);

    return jsonResponse({
      success: true,
      analysis_id,
      feedback,
    });
  } catch (error) {
    console.error("Error:", error);
    return jsonResponse(
      { error: error instanceof Error ? error.message : "Internal server error" },
      500
    );
  }
});
