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
const LINKEDIN_FEEDBACK_TOOL = {
  name: "linkedin_feedback",
  description: "Gera feedback estruturado sobre o perfil do LinkedIn para personal branding.",
  input_schema: {
    type: "object",
    required: [
      "pontuacao_geral",
      "pontuacao_categorias",
      "headline",
      "sobre",
      "experiencia",
      "habilidades",
      "completude",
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
        required: ["headline", "sobre", "experiencia", "habilidades", "completude"],
        properties: {
          headline: { type: "integer", minimum: 1, maximum: 10 },
          sobre: { type: "integer", minimum: 1, maximum: 10 },
          experiencia: { type: "integer", minimum: 1, maximum: 10 },
          habilidades: { type: "integer", minimum: 1, maximum: 10 },
          completude: { type: "integer", minimum: 1, maximum: 10 },
        },
      },
      headline: {
        type: "object",
        required: ["analise", "pontos_fortes", "melhorias"],
        properties: {
          analise: { type: "string", description: "Analise do headline em 2-3 frases" },
          clareza_proposta: { type: "string", description: "Quao claro o headline comunica o que a pessoa faz e o valor que entrega" },
          palavras_chave: {
            type: "array",
            items: { type: "string" },
            description: "Palavras-chave identificadas no headline",
          },
          sugestao_headline: { type: "string", description: "Sugestao de headline melhorado" },
          pontos_fortes: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 3 },
          melhorias: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 3 },
        },
      },
      sobre: {
        type: "object",
        required: ["analise", "pontos_fortes", "melhorias"],
        properties: {
          analise: { type: "string", description: "Analise da secao Sobre/About em 2-3 frases" },
          tom_voz: { type: "string", description: "Tom de voz identificado (formal, informal, inspirador, tecnico, etc.)" },
          estrutura: { type: "string", description: "Avaliacao da estrutura narrativa (storytelling, lista, parágrafos, etc.)" },
          pontos_fortes: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 4 },
          melhorias: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 4 },
        },
      },
      experiencia: {
        type: "object",
        required: ["analise", "pontos_fortes", "melhorias"],
        properties: {
          analise: { type: "string", description: "Analise das descricoes de experiencia em 2-3 frases" },
          uso_resultados: { type: "string", description: "Avaliacao de como a pessoa quantifica resultados e conquistas" },
          consistencia_narrativa: { type: "string", description: "Quao bem as experiencias contam uma historia de carreira coerente" },
          pontos_fortes: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 4 },
          melhorias: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 4 },
        },
      },
      habilidades: {
        type: "object",
        required: ["analise", "recomendacoes"],
        properties: {
          analise: { type: "string", description: "Analise das habilidades listadas em 2-3 frases" },
          relevantes: {
            type: "array",
            items: { type: "string" },
            description: "Habilidades mais relevantes para o posicionamento",
          },
          ausentes: {
            type: "array",
            items: { type: "string" },
            description: "Habilidades recomendadas que estao ausentes",
          },
          recomendacoes: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 4 },
        },
      },
      completude: {
        type: "object",
        required: ["analise", "secoes_faltantes", "recomendacoes"],
        properties: {
          analise: { type: "string", description: "Avaliacao geral da completude do perfil em 2-3 frases" },
          secoes_faltantes: {
            type: "array",
            items: { type: "string" },
            description: "Secoes do perfil que estao vazias ou incompletas",
          },
          recomendacoes: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 4 },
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
      .from("linkedin_analyses")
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
    const { profile, completeness, experience, education, skills, certifications, languages, stats } = data;

    // Build prompt
    const systemPrompt = `Voce e um especialista em personal branding e otimizacao de perfis profissionais no LinkedIn para o mercado brasileiro.
Sua funcao e analisar o perfil de uma pessoa e gerar feedback acionavel e especifico para melhorar o posicionamento profissional.

FOCO DA ANALISE: Personal Branding e Otimizacao de Perfil.
Avalie a qualidade do headline, secao sobre, descricoes de experiencia, habilidades e completude geral do perfil.

REGRAS:
- Todos os textos em portugues brasileiro
- Seja especifico e acionavel — evite conselhos genericos como "melhore seu headline"
- Para a pontuacao geral (0-100), pese: headline 25%, sobre 25%, experiencia 20%, habilidades 15%, completude 15%
- As acoes prioritarias devem ser ordenadas por impacto e ser implementaveis imediatamente
- Analise o setor/area de atuacao com base no headline, experiencias e skills para contextualizar as recomendacoes
- Considere que bons perfis no LinkedIn usam: storytelling, resultados quantificados, palavras-chave do setor, e uma proposta de valor clara
- Se o perfil tiver secao Sobre vazia, de nota baixa e sugira um texto modelo
- Se descricoes de experiencia forem vagas, sugira como reescreve-las com resultados e metricas
- Recomende headline no formato: "Cargo | Proposta de Valor | Diferencial" ou similar

Responda usando a tool \`linkedin_feedback\` com o feedback completo.`;

    const userMessage = `Analise este perfil do LinkedIn e gere feedback detalhado para personal branding:

PERFIL:
- Nome: ${profile.name}
- Headline: "${profile.headline || "Nao definido"}"
- Localizacao: ${profile.location || "Nao informada"}
- Conexoes: ${profile.connections || "N/A"}
- Seguidores: ${profile.followers || "N/A"}
- Open to Work: ${profile.isOpenToWork ? "Sim" : "Nao"}

SECAO SOBRE:
"${(profile.about || "").substring(0, 2000) || "VAZIO — secao nao preenchida"}"

COMPLETUDE DO PERFIL (${completeness.percent}%):
- Headline: ${completeness.hasHeadline ? "Sim" : "Nao"}
- Sobre/About: ${completeness.hasAbout ? "Sim" : "Nao"}
- Foto de perfil: ${completeness.hasProfilePic ? "Sim" : "Nao"}
- Experiencia: ${completeness.hasExperience ? `Sim (${stats.experienceCount})` : "Nao"}
- Educacao: ${completeness.hasEducation ? `Sim (${stats.educationCount})` : "Nao"}
- Habilidades: ${completeness.hasSkills ? `Sim (${stats.skillsCount})` : "Nao"}
- Localizacao: ${completeness.hasLocation ? "Sim" : "Nao"}
- Certificacoes: ${completeness.hasCertifications ? `Sim (${stats.certificationsCount})` : "Nao"}

EXPERIENCIAS PROFISSIONAIS:
${experience.length > 0
  ? experience.map((exp: any, i: number) =>
    `${i + 1}. ${exp.title} na ${exp.company}${exp.current ? " (ATUAL)" : ""}\n   Duracao: ${exp.duration || "N/A"}\n   Descricao: "${(exp.description || "Sem descricao").substring(0, 300)}"`
  ).join("\n\n")
  : "NENHUMA experiencia listada"}

EDUCACAO:
${education.length > 0
  ? education.map((edu: any) => `- ${edu.degree} em ${edu.field} — ${edu.school}`).join("\n")
  : "NENHUMA educacao listada"}

HABILIDADES (${skills.length}):
${skills.length > 0 ? skills.join(", ") : "NENHUMA habilidade listada"}

CERTIFICACOES:
${certifications.length > 0
  ? certifications.map((c: any) => `- ${c.name} (${c.authority})`).join("\n")
  : "Nenhuma certificacao"}

IDIOMAS:
${languages.length > 0
  ? languages.map((l: any) => `- ${l.name}: ${l.proficiency}`).join("\n")
  : "Nao informados"}`;

    // Call Anthropic
    console.log(`Generating LinkedIn feedback for ${profile.name}...`);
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
        tools: [LINKEDIN_FEEDBACK_TOOL],
        tool_choice: { type: "tool", name: "linkedin_feedback" },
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
      (b: any) => b.type === "tool_use" && b.name === "linkedin_feedback"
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

    // Deep-parse any stringified nested objects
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
      .from("linkedin_analyses")
      .update({
        analysis_result: feedback,
        completed_at: now,
      })
      .eq("id", analysis_id);

    console.log(`LinkedIn feedback generated for ${profile.name} (id: ${analysis_id})`);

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
