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
const WEBSITE_FEEDBACK_TOOL = {
  name: "website_feedback",
  description: "Gera feedback estruturado sobre o conteudo e mensagem de um website analisado.",
  input_schema: {
    type: "object",
    required: [
      "pontuacao_geral",
      "pontuacao_categorias",
      "proposta_valor",
      "conteudo_copy",
      "chamadas_acao",
      "prova_social",
      "estrutura_hierarquia",
      "acoes_prioritarias",
    ],
    properties: {
      pontuacao_geral: {
        type: "integer",
        description: "Nota geral do website de 0 a 100",
        minimum: 0,
        maximum: 100,
      },
      pontuacao_categorias: {
        type: "object",
        required: ["proposta_valor", "conteudo_copy", "chamadas_acao", "prova_social", "estrutura_hierarquia"],
        properties: {
          proposta_valor: { type: "integer", minimum: 1, maximum: 10 },
          conteudo_copy: { type: "integer", minimum: 1, maximum: 10 },
          chamadas_acao: { type: "integer", minimum: 1, maximum: 10 },
          prova_social: { type: "integer", minimum: 1, maximum: 10 },
          estrutura_hierarquia: { type: "integer", minimum: 1, maximum: 10 },
        },
      },
      proposta_valor: {
        type: "object",
        required: ["analise", "pontos_fortes", "melhorias"],
        properties: {
          analise: { type: "string", description: "Analise da proposta de valor em 2-3 frases" },
          clareza: { type: "string", description: "Avaliacao de quao clara e a proposta de valor" },
          diferenciacao: { type: "string", description: "O que diferencia este negocio, baseado no conteudo" },
          pontos_fortes: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 4 },
          melhorias: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 4 },
        },
      },
      conteudo_copy: {
        type: "object",
        required: ["analise", "tom_voz", "nivel_persuasao", "dicas"],
        properties: {
          analise: { type: "string", description: "Analise da qualidade do copy em 2-3 frases" },
          tom_voz: { type: "string", description: "Tom de voz identificado (formal, informal, tecnico, etc.)" },
          nivel_persuasao: {
            type: "string",
            enum: ["muito_fraco", "fraco", "moderado", "bom", "excelente"],
          },
          legibilidade: { type: "string", description: "Avaliacao da legibilidade e escaneabilidade do texto" },
          dicas: { type: "array", items: { type: "string" }, minItems: 2, maxItems: 5 },
        },
      },
      chamadas_acao: {
        type: "object",
        required: ["analise", "ctas_encontrados", "melhorias"],
        properties: {
          analise: { type: "string", description: "Analise das CTAs em 2-3 frases" },
          ctas_encontrados: {
            type: "array",
            items: { type: "string" },
            description: "CTAs identificados no site",
          },
          visibilidade: { type: "string", description: "Avaliacao da visibilidade das CTAs" },
          clareza_acoes: { type: "string", description: "Quao claro e o proximo passo para o visitante" },
          melhorias: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 4 },
        },
      },
      prova_social: {
        type: "object",
        required: ["analise", "elementos_encontrados", "recomendacoes"],
        properties: {
          analise: { type: "string", description: "Analise da prova social em 2-3 frases" },
          elementos_encontrados: {
            type: "array",
            items: { type: "string" },
            description: "Elementos de prova social identificados",
          },
          ausentes: {
            type: "array",
            items: { type: "string" },
            description: "Elementos de prova social recomendados que estao ausentes",
          },
          recomendacoes: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 4 },
        },
      },
      estrutura_hierarquia: {
        type: "object",
        required: ["analise", "pontos_fortes", "melhorias"],
        properties: {
          analise: { type: "string", description: "Analise da estrutura e hierarquia em 2-3 frases" },
          fluxo_informacao: { type: "string", description: "Avaliacao do fluxo de informacao da pagina" },
          uso_headings: { type: "string", description: "Avaliacao do uso de titulos e subtitulos" },
          pontos_fortes: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 3 },
          melhorias: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 4 },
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

    // Auth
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

    // Load analysis
    const { data: analysis, error: fetchError } = await supabase
      .from("website_analyses")
      .select("*")
      .eq("id", analysis_id)
      .eq("user_id", user.id)
      .single();

    if (fetchError || !analysis) {
      return jsonResponse({ error: "Analise nao encontrada" }, 404);
    }

    if (!analysis.scraped_data?.extracted) {
      return jsonResponse({ error: "Dados do site ainda nao foram coletados" }, 400);
    }

    const data = analysis.scraped_data.extracted;
    const { site, headings, content, links, images, ctas, socialProof } = data;

    // Build prompt
    const systemPrompt = `Voce e um especialista em copywriting, marketing digital e analise de websites para negocios brasileiros.
Sua funcao e analisar o conteudo e a mensagem de um website e gerar feedback acionavel e especifico.

FOCO DA ANALISE: Conteudo e Mensagem (NAO analise tecnica, SEO tecnico ou performance).
Avalie a qualidade do texto, a clareza da comunicacao, a persuasao e a experiencia de leitura.

REGRAS:
- Todos os textos em portugues brasileiro
- Seja especifico e acionavel — evite conselhos genericos
- Para a pontuacao geral (0-100), pese: proposta_valor 25%, conteudo_copy 25%, chamadas_acao 20%, prova_social 15%, estrutura_hierarquia 15%
- As acoes prioritarias devem ser ordenadas por impacto e ser implementaveis imediatamente
- Analise o nicho/setor com base no conteudo para dar recomendacoes relevantes
- Considere que o publico-alvo e brasileiro e avalie se o tom e adequado para esse mercado
- Nao faca recomendacoes sobre velocidade de carregamento, SEO tecnico, responsividade ou codigo
- Se o site estiver em outro idioma, analise mesmo assim mas mencione o idioma nas observacoes

Responda usando a tool \`website_feedback\` com o feedback completo.`;

    const userMessage = `Analise o conteudo e a mensagem deste website e gere feedback detalhado:

SITE:
- URL: ${site.url}
- Dominio: ${site.domain}
- Titulo: "${site.title}"
- Meta Description: "${site.metaDescription}"
- OG Title: "${site.ogTitle || "Nao definido"}"
- OG Description: "${site.ogDescription || "Nao definido"}"
- Idioma: ${site.language || "Nao definido"}

HIERARQUIA DE TITULOS:
- H1: ${(headings.h1 || []).join(" | ") || "Nenhum"}
- H2: ${(headings.h2 || []).join(" | ") || "Nenhum"}
- H3: ${(headings.h3 || []).slice(0, 10).join(" | ") || "Nenhum"}

CONTEUDO PRINCIPAL (primeiros ~3000 caracteres):
"${(content.mainText || "").substring(0, 3000)}"

ESTATISTICAS:
- Palavras no conteudo: ${content.wordCount}
- Paragrafos: ${content.paragraphCount}
- Links internos: ${links.internalCount}
- Links externos: ${links.externalCount}
- Imagens: ${images.totalCount} (com alt: ${images.withAlt}, sem alt: ${images.withoutAlt})
- Formularios: ${ctas.forms}

CTAs ENCONTRADOS:
- Botoes: ${(ctas.buttons || []).map((b: any) => b.text).join(", ") || "Nenhum"}
- Links com acao: ${(links.ctaLinks || []).map((l: any) => `"${l.text}" (${l.href})`).join(", ") || "Nenhum"}
- Frases de acao: ${(ctas.ctaPhrases || []).join(", ") || "Nenhuma"}

PROVA SOCIAL:
- Depoimentos detectados: ${socialProof.hasTestimonials ? "Sim" : "Nao"}
- Logos/clientes: ${socialProof.hasClientLogos ? "Sim" : "Nao"}
- Numeros/estatisticas encontrados: ${(socialProof.numbersFound || []).join(", ") || "Nenhum"}

TEXTOS ALT DAS IMAGENS:
${(images.altTexts || []).slice(0, 15).join(", ") || "Nenhum texto alt encontrado"}`;

    // Call Anthropic
    console.log(`Generating website feedback for ${site.url}...`);
    const claudeResponse = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-haiku-4-5-20251001",
        max_tokens: 4096,
        system: comRegrasDeEstilo(systemPrompt),
        messages: [{ role: "user", content: userMessage }],
        tools: [WEBSITE_FEEDBACK_TOOL],
        tool_choice: { type: "tool", name: "website_feedback" },
      }),
    });

    if (!claudeResponse.ok) {
      const errBody = await claudeResponse.text();
      console.error("Anthropic error:", errBody);
      return jsonResponse({ error: "Erro ao gerar feedback com IA" }, 502);
    }

    const claudeResult = await claudeResponse.json();

    // Extract structured output from tool_use block
    const toolBlock = claudeResult.content?.find(
      (b: any) => b.type === "tool_use" && b.name === "website_feedback"
    );

    let feedback: any;
    if (toolBlock?.input) {
      feedback = toolBlock.input;
    } else {
      const rawText = claudeResult.content?.find((b: any) => b.type === "text")?.text ?? "";
      try {
        const jsonMatch = rawText.match(/\{[\s\S]*\}/);
        if (!jsonMatch) throw new Error("No tool_use block or JSON found");
        feedback = JSON.parse(jsonMatch[0]);
      } catch {
        console.error("Failed to parse AI response");
        return jsonResponse({ error: "Erro ao interpretar resposta da IA" }, 500);
      }
    }

    // Deep-parse any stringified nested objects (Haiku sometimes double-serializes)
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

    // Save to DB
    const now = new Date().toISOString();
    await supabase
      .from("website_analyses")
      .update({
        analysis_result: feedback,
        completed_at: now,
      })
      .eq("id", analysis_id);

    console.log(`Website feedback generated for ${site.url} (id: ${analysis_id})`);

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
