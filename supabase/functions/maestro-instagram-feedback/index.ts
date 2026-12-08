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
const INSTAGRAM_FEEDBACK_TOOL = {
  name: "instagram_feedback",
  description: "Gera feedback estruturado sobre um perfil de Instagram analisado.",
  input_schema: {
    type: "object",
    required: ["pontuacao_geral", "pontuacao_categorias", "bio", "conteudo", "engajamento", "hashtags", "acoes_prioritarias"],
    properties: {
      pontuacao_geral: {
        type: "integer",
        description: "Nota geral do perfil de 0 a 100",
        minimum: 0,
        maximum: 100,
      },
      pontuacao_categorias: {
        type: "object",
        required: ["bio", "conteudo", "engajamento", "hashtags"],
        properties: {
          bio: { type: "integer", minimum: 1, maximum: 10 },
          conteudo: { type: "integer", minimum: 1, maximum: 10 },
          engajamento: { type: "integer", minimum: 1, maximum: 10 },
          hashtags: { type: "integer", minimum: 1, maximum: 10 },
        },
      },
      bio: {
        type: "object",
        required: ["analise", "pontos_fortes", "melhorias"],
        properties: {
          analise: { type: "string", description: "Análise geral da biografia em 2-3 frases" },
          pontos_fortes: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 4 },
          melhorias: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 4 },
        },
      },
      conteudo: {
        type: "object",
        required: ["analise", "tipo_melhor", "consistencia_avaliacao", "frequencia_recomendada", "mix_recomendado", "dicas"],
        properties: {
          analise: { type: "string", description: "Análise da estratégia de conteúdo em 2-3 frases" },
          tipo_melhor: { type: "string", description: "Tipo de conteúdo com melhor desempenho (Reels, Imagem, Carrossel)" },
          consistencia_avaliacao: { type: "string", description: "Avaliação da consistência de postagem" },
          frequencia_recomendada: { type: "string", description: "Frequência ideal recomendada (ex: 4-5x por semana)" },
          mix_recomendado: {
            type: "object",
            description: "Percentual recomendado por tipo de conteúdo (chaves: reels, carrossel, imagem, stories — valores somam 100).",
            additionalProperties: { type: "integer" },
          },
          dicas: { type: "array", items: { type: "string" }, minItems: 2, maxItems: 5 },
        },
      },
      engajamento: {
        type: "object",
        required: ["analise", "classificacao", "benchmark", "fatores_positivos", "como_melhorar"],
        properties: {
          analise: { type: "string", description: "Diagnóstico do engajamento em 2-3 frases" },
          classificacao: { type: "string", enum: ["muito_baixo", "abaixo_da_media", "na_media", "acima_da_media", "excelente"] },
          benchmark: { type: "string", description: "Comparação com benchmarks do setor" },
          fatores_positivos: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 3 },
          como_melhorar: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 4 },
        },
      },
      hashtags: {
        type: "object",
        required: ["analise", "efetivas", "recomendacoes"],
        properties: {
          analise: { type: "string", description: "Análise da estratégia de hashtags em 2-3 frases" },
          efetivas: { type: "array", items: { type: "string" }, description: "Hashtags que estão funcionando bem" },
          ineficientes: { type: "array", items: { type: "string" }, description: "Hashtags que podem ser substituídas" },
          recomendacoes: { type: "array", items: { type: "string" }, minItems: 3, maxItems: 10, description: "Novas hashtags recomendadas para o nicho" },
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
      .from("instagram_analyses")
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
    const { profile, metrics, hashtags, dayDistribution, hourDistribution, typeDistribution, posts } = data;

    const systemPrompt = `Voce e um especialista em marketing digital e Instagram para negocios brasileiros.
Sua funcao e analisar dados de um perfil do Instagram e gerar feedback acionavel e especifico.

REGRAS:
- Todos os textos em portugues brasileiro
- Seja especifico e acionavel — evite conselhos genericos
- Considere benchmarks do Instagram: engajamento medio e 1-3%, bom e 3-6%, excelente e 6%+
- Para a pontuacao geral (0-100), pese: bio 15%, conteudo 30%, engajamento 35%, hashtags 20%
- As acoes prioritarias devem ser ordenadas por impacto e ser implementaveis imediatamente
- Analise o nicho/setor com base na bio, hashtags e tipo de conteudo para dar recomendacoes relevantes
- Considere o tamanho da conta (micro <10K, pequena 10-50K, media 50-500K, grande >500K) para calibrar benchmarks

Responda usando a tool \`instagram_feedback\` com o feedback completo.`;

    const userMessage = `Analise este perfil do Instagram e gere feedback detalhado:

PERFIL:
- Username: @${profile.username}
- Nome: ${profile.fullName}
- Biografia: "${profile.biography}"
- Seguidores: ${profile.followers?.toLocaleString("pt-BR")}
- Seguindo: ${profile.following?.toLocaleString("pt-BR")}
- Total de publicacoes: ${profile.postsCount}
- Verificado: ${profile.isVerified ? "Sim" : "Nao"}
- Conta comercial: ${profile.isBusinessAccount ? "Sim" : "Nao"}
- Link externo: ${profile.externalUrl || "Nenhum"}
- Categoria: ${profile.categoryName || "Nao definida"}

METRICAS:
- Taxa de engajamento: ${metrics.engagementRate}%
- Media de curtidas: ${metrics.avgLikes}
- Media de comentarios: ${metrics.avgComments}
- Frequencia de postagem: ${metrics.postingFrequency}
- Padrao de postagem: ${metrics.postingPattern || "desconhecido"} ${metrics.patternDetail ? `(${metrics.patternDetail})` : ""}

HASHTAGS USADAS (com frequencia):
${hashtags.map((h: any) => `${h.tag} (${h.count}x)`).join(", ") || "Nenhuma"}

DISTRIBUICAO POR DIA:
${Object.entries(dayDistribution).map(([d, c]) => `${d}: ${c}`).join(", ") || "N/A"}

DISTRIBUICAO POR HORARIO:
${Object.entries(hourDistribution).sort(([a], [b]) => a.localeCompare(b)).map(([h, c]) => `${h}: ${c}`).join(", ") || "N/A"}

DISTRIBUICAO POR TIPO:
${Object.entries(typeDistribution).map(([t, c]) => `${t}: ${c}`).join(", ") || "N/A"}

ULTIMAS ${posts.length} PUBLICACOES:
${posts.map((p: any, i: number) => `${i + 1}. [${p.type}${p.productType === "clips" ? "/Reel" : ""}] ${p.likes} curtidas, ${p.comments} comentarios${p.views ? `, ${p.views} views` : ""}${p.isPinned ? " [FIXADO]" : ""} | "${(p.caption || "").substring(0, 150)}" | Hashtags: ${(p.hashtags || []).join(", ") || "nenhuma"}`).join("\n")}`;

    // Haiku occasionally emits typos like `"key">{...}` instead of `"key":{...}`
    // inside a stringified nested object. Repair those before JSON.parse.
    function repairJsonTypos(s: string): string {
      return s.replace(/"\s*>\s*(\{|\[)/g, '":$1');
    }

    function deepParseStrings(obj: any): any {
      if (typeof obj === "string") {
        const trimmed = obj.trim();
        if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
          try {
            const parsed = JSON.parse(trimmed);
            return typeof parsed === "object" ? deepParseStrings(parsed) : parsed;
          } catch {
            try {
              const parsed = JSON.parse(repairJsonTypos(trimmed));
              return typeof parsed === "object" ? deepParseStrings(parsed) : parsed;
            } catch { return obj; }
          }
        }
        return obj;
      }
      if (Array.isArray(obj)) return obj.map(deepParseStrings);
      if (obj && typeof obj === "object") {
        const result: any = {};
        for (const [k, v] of Object.entries(obj)) result[k] = deepParseStrings(v);
        return result;
      }
      return obj;
    }

    function isValidFeedback(f: any): boolean {
      if (!f || typeof f !== "object") return false;
      const objKeys = ["bio", "conteudo", "engajamento", "hashtags", "pontuacao_categorias"];
      for (const k of objKeys) {
        if (!f[k] || typeof f[k] !== "object" || Array.isArray(f[k])) return false;
      }
      return Array.isArray(f.acoes_prioritarias) && typeof f.pontuacao_geral === "number";
    }

    async function callClaude(model: string) {
      return await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": ANTHROPIC_API_KEY!,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model,
          max_tokens: 8192,
          system: comRegrasDeEstilo(systemPrompt),
          messages: [{ role: "user", content: userMessage }],
          tools: [INSTAGRAM_FEEDBACK_TOOL],
          tool_choice: { type: "tool", name: "instagram_feedback" },
        }),
      });
    }

    function extractFeedback(claudeResult: any): any | null {
      const toolBlock = claudeResult.content?.find(
        (b: any) => b.type === "tool_use" && b.name === "instagram_feedback"
      );
      if (toolBlock?.input) return toolBlock.input;
      const rawText = claudeResult.content?.find((b: any) => b.type === "text")?.text ?? "";
      const jsonMatch = rawText.match(/\{[\s\S]*\}/);
      if (!jsonMatch) return null;
      try { return JSON.parse(jsonMatch[0]); } catch { /* tenta reparar typos abaixo */ }
      try { return JSON.parse(repairJsonTypos(jsonMatch[0])); } catch { /* desiste → return null */ }
      return null;
    }

    console.log(`Generating feedback for @${profile.username}...`);
    const claudeResponse = await callClaude("claude-haiku-4-5-20251001");

    if (claudeResponse.status === 429) {
      const errBody = await claudeResponse.text();
      console.error("Anthropic 429:", errBody);
      return jsonResponse({
        error: "A IA está sobrecarregada agora. Tente novamente em alguns segundos.",
        upstream_status: 429,
        upstream_body: errBody.slice(0, 1500),
      }, 429);
    }

    if (!claudeResponse.ok) {
      const errBody = await claudeResponse.text();
      console.error("Anthropic error:", claudeResponse.status, errBody);
      return jsonResponse({
        error: "Erro ao gerar feedback com IA",
        upstream_status: claudeResponse.status,
        upstream_body: errBody.slice(0, 1500),
      }, 502);
    }

    let claudeResult = await claudeResponse.json();
    let feedback: any = extractFeedback(claudeResult);
    if (feedback) feedback = deepParseStrings(feedback);

    // Validate the structure; if Haiku produced a malformed response (typos in
    // stringified nested objects breaking the schema), retry once with Sonnet.
    if (!isValidFeedback(feedback)) {
      console.warn(`Invalid feedback shape from Haiku, retrying with Sonnet for @${profile.username}`);
      const retryResponse = await callClaude("claude-sonnet-4-6");
      if (retryResponse.ok) {
        claudeResult = await retryResponse.json();
        feedback = extractFeedback(claudeResult);
        if (feedback) feedback = deepParseStrings(feedback);
      } else {
        console.error("Sonnet retry failed:", retryResponse.status, await retryResponse.text());
      }
    }

    if (!isValidFeedback(feedback)) {
      console.error("Feedback still invalid after retry");
      return jsonResponse({
        error: "A IA respondeu em formato inválido. Tente gerar novamente.",
      }, 502);
    }

    const now = new Date().toISOString();
    await supabase
      .from("instagram_analyses")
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
