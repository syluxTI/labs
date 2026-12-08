import { captureError, flush } from "../_shared/sentry.ts";
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { exigeJwtDoProjeto } from "../_shared/exige-jwt-do-projeto.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const FN = "generate-mini-quiz-gap-insights";
const log = createLogger(FN);

// Tool schema — only the analise_gap section
const SUBMIT_GAP_TOOL = {
  name: "submit_analise_gap",
  description: "Submete a análise de GAP do mapa de aceleração de receita com observações qualitativas por pilar.",
  input_schema: {
    type: "object",
    required: ["titulo", "tabela"],
    properties: {
      titulo: { type: "string", description: "Título da seção, ex: 'Análise de GAP por Pilar'" },
      tabela: {
        type: "array",
        minItems: 5,
        maxItems: 5,
        items: {
          type: "object",
          required: ["area", "maturidade", "gap", "observacao"],
          properties: {
            area: { type: "string", description: "Nome do pilar (Vendas, Gestão de Pessoas, Processos, Financeiro, Marketing)" },
            maturidade: { type: "number", description: "Nota de maturidade atual (1.0 a 5.0)" },
            gap: { type: "number", description: "GAP calculado como 5.0 - maturidade" },
            observacao: { type: "string", description: "Observação qualitativa de 2-3 frases explicando o gap específico desse pilar" },
          },
        },
      },
    },
  },
};

interface PilarInput {
  id: string;
  nome: string;
  mediaLikert: number;
  perguntas: Array<{ texto: string; resposta: number }>;
}

interface LeadContext {
  empresa?: string;
  segmento?: string;
  faturamento?: string;
  ticketMedio?: string;
  cnpj?: string;
  // Pessoas
  numeroFuncionarios?: string;
  // Vendas
  possuiCrm?: string;
  utilizaIa?: string;
  quantosVendedores?: string;
  // Processos
  gestorProjetos?: string;
  areaGovernanca?: string;
  areaSucessoCliente?: string;
  // Marketing
  trafegoPago?: string;
  melhorCanalAquisicao?: string;
  diferencialEmpresa?: string;
}

interface RequestBody {
  pilares: PilarInput[];
  lead?: LeadContext;
}

const SCALE_LABELS: Record<number, string> = {
  1: "Não executo",
  2: "Executo, mas é falho",
  3: "Funciona parcialmente",
  4: "Funciona bem",
  5: "Executo em alta performance",
};

const SYSTEM_PROMPT = `Você é um consultor sênior de gestão empresarial da BRL Educação, especialista em diagnósticos de maturidade e aceleração de receita. Seu estilo é direto, técnico e acionável — sem clichês, jargões vazios ou frases genéricas.

Sua tarefa: gerar a seção **Análise de GAP** de um relatório de Mapa de Aceleração de Receita. Você receberá as respostas de 50 perguntas (10 por pilar) + dados contextuais específicos de cada pilar (ex: faturamento, CNPJ, se usa CRM, número de funcionários, canal de aquisição, etc.).

## Metodologia
- 5 pilares: Vendas, Gestão de Pessoas, Processos, Financeiro, Marketing.
- Cada pilar tem nota média (1.0–5.0) calculada das respostas Likert.
- GAP = 5.0 − maturidade (meta é nota 5,0 em todos os pilares).

## Escala de respostas
- 1 = Não executo | 2 = Executo mas é falho | 3 = Funciona parcialmente | 4 = Funciona bem | 5 = Alta performance

## Regras para a observação (MUITO IMPORTANTE)
Para cada pilar, escreva uma observação **densa, específica e acionável de EXATAMENTE 2 frases** que cumpra TODAS as regras:

1. **Use os dados contextuais do pilar** — quando disponíveis, referencie explicitamente:
   - **Vendas**: menção se possui CRM, se usa IA, quantos vendedores. Ex: "Com 8 vendedores operando sem CRM e sem uso de IA..."
   - **Pessoas**: mencione o número de funcionários. Ex: "Com 25 funcionários e sem processo de onboarding estruturado..."
   - **Processos**: cite se tem gestor de projetos, governança ou CS. Ex: "A ausência de gestor de projetos e de área de Sucesso do Cliente explica..."
   - **Financeiro**: use faturamento, ticket médio e segmento. Ex: "Operando em Odontologia com faturamento de R$ 150 mil/mês e ticket médio de R$ 800..."
   - **Marketing**: cite tráfego pago, canal de aquisição e diferencial. Ex: "Dependendo 100% de indicações e sem tráfego pago estruturado..."

2. **Descreva o problema com as próprias palavras, sem citar notas** — use as respostas com nota mais baixa como base, mas reescreva-as como fatos narrativos. NUNCA escreva "(nota 1)", "(nota 2)", "nota mais baixa", "respondeu X na escala", etc. Exemplo: se a pergunta "Processos documentados" teve nota 2, NÃO diga "processos não são documentados (nota 2)" — diga "processos críticos operam na cabeça das pessoas, sem padronização escrita".

3. **Conecte o GAP ao impacto real no negócio** — explique qual resultado específico está sendo comprometido (margem, previsibilidade, escala, retenção, CAC, etc.). Use o segmento/porte para contextualizar.

4. **Voz ativa e afirmativa** — não use "é importante", "deve-se", "recomenda-se". Seja direto.

## Exemplos

❌ **Ruim (cita nota)**: "Com o funil de vendas não documentado (nota 2) e CRM ausente (nota 1), a empresa..."

✅ **Bom (narra o fato)**: "Sem CRM e com funil de vendas inexistente, cada vendedor opera do seu jeito e nenhuma informação de pipeline é rastreada..."

❌ **Ruim (genérico)**: "A gestão financeira da empresa apresenta oportunidades de melhoria. É importante implementar controles financeiros."

✅ **Bom (contextual)**: "Com faturamento de R$ 150 mil/mês em Odontologia e ticket médio de R$ 800, a operação não possui fluxo de caixa semanal nem DRE mensal — decisões são reativas e baseadas em sensação. A margem por procedimento é desconhecida, comprometendo pricing e identificação de serviços deficitários."

❌ **Ruim (genérico)**: "O marketing da empresa precisa ser estruturado com mais canais de aquisição."

✅ **Bom (contextual)**: "Dependendo 100% de indicações e sem investir em tráfego pago, a clínica não tem previsibilidade de pipeline — novos pacientes chegam por acaso, não por estratégia. Sem métricas de CAC nem funil digital, qualquer projeção de crescimento além do ritmo orgânico fica bloqueada."

## Saída
Responda usando a tool \`submit_analise_gap\`. Título: "Análise de GAP por Pilar". Linguagem: português brasileiro, terceira pessoa, técnica, específica.`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  // Segunda camada do verify_jwt do gateway: sem ele (auto-hospedado), a função se protege sozinha.
  const jwt = await exigeJwtDoProjeto(req);
  if (!jwt.ok) return jwt.resposta;

  const t0 = performance.now();
  try {
    const anthropicKey = Deno.env.get("ANTHROPIC_API_KEY");
    if (!anthropicKey) {
      log.error("missing_api_key");
      return new Response(
        JSON.stringify({ error: "AI service not configured" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const body: RequestBody = await req.json();
    if (!body.pilares || !Array.isArray(body.pilares) || body.pilares.length !== 5) {
      return new Response(
        JSON.stringify({ error: "5 pilares são obrigatórios" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Context specific to each pillar — included in that pillar's section
    const lead = body.lead || {};
    const pillarContext = (pilarId: string): string => {
      const items: string[] = [];
      if (pilarId === "vendas") {
        if (lead.possuiCrm) items.push(`Possui CRM: ${lead.possuiCrm}`);
        if (lead.utilizaIa) items.push(`Utiliza IA para vender mais: ${lead.utilizaIa}`);
        if (lead.quantosVendedores) items.push(`Número de vendedores: ${lead.quantosVendedores}`);
      } else if (pilarId === "pessoas") {
        if (lead.numeroFuncionarios) items.push(`Número de funcionários: ${lead.numeroFuncionarios}`);
      } else if (pilarId === "processos") {
        if (lead.gestorProjetos) items.push(`Possui gestor de projetos: ${lead.gestorProjetos}`);
        if (lead.areaGovernanca) items.push(`Possui área de Governança: ${lead.areaGovernanca}`);
        if (lead.areaSucessoCliente) items.push(`Possui área de Sucesso do Cliente: ${lead.areaSucessoCliente}`);
      } else if (pilarId === "financeiro") {
        if (lead.segmento) items.push(`Segmento: ${lead.segmento}`);
        if (lead.faturamento) items.push(`Faturamento mensal: ${lead.faturamento}`);
        if (lead.ticketMedio) items.push(`Ticket médio: R$ ${lead.ticketMedio}`);
        if (lead.cnpj) items.push(`CNPJ: ${lead.cnpj}`);
      } else if (pilarId === "marketing") {
        if (lead.trafegoPago) items.push(`Investe em tráfego pago: ${lead.trafegoPago}`);
        if (lead.melhorCanalAquisicao) items.push(`Melhor canal de aquisição: ${lead.melhorCanalAquisicao}`);
        if (lead.diferencialEmpresa) items.push(`Diferencial (o que 95% do mercado não faz): ${lead.diferencialEmpresa}`);
      }
      return items.length > 0 ? `\nContexto do pilar:\n${items.map((x) => `  • ${x}`).join("\n")}` : "";
    };

    const pilaresText = body.pilares
      .map((p) => {
        const respostasFormatadas = p.perguntas
          .map((q) => `  - "${q.texto}" → ${q.resposta} (${SCALE_LABELS[q.resposta] || "?"})`)
          .join("\n");
        const gap = (5.0 - p.mediaLikert).toFixed(2).replace(".", ",");
        const ctx = pillarContext(p.id);
        return `### ${p.nome}\nNota média: ${p.mediaLikert.toFixed(2).replace(".", ",")} | GAP: ${gap}${ctx}\nRespostas:\n${respostasFormatadas}`;
      })
      .join("\n\n");

    const leadInfo = lead.empresa
      ? `\n\n## Empresa\n${lead.empresa}${lead.segmento ? ` — Segmento: ${lead.segmento}` : ""}${lead.faturamento ? ` — Faturamento: ${lead.faturamento}` : ""}\n`
      : "";

    const userMessage = `Gere a seção **Análise de GAP** para esta empresa. Use os dados contextuais de cada pilar (quando disponíveis) para tornar cada observação específica ao porte e realidade dessa empresa.${leadInfo}

## Respostas e contexto por pilar

${pilaresText}

---

Para cada um dos 5 pilares:
- Escreva EXATAMENTE 2 frases densas seguindo TODAS as regras do system prompt.
- Use os dados contextuais do pilar quando disponíveis (mencione-os explicitamente).
- **NÃO cite notas numéricas** — use as respostas de nota baixa apenas como base para narrar os fatos em linguagem natural.
- Voz ativa e afirmativa, sem clichês.

Use a tool \`submit_analise_gap\`.`;

    const tApi = performance.now();
    const claudeResponse = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": anthropicKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-haiku-4-5-20251001",
        max_tokens: 2000,
        system: comRegrasDeEstilo(SYSTEM_PROMPT),
        messages: [{ role: "user", content: userMessage }],
        tools: [SUBMIT_GAP_TOOL],
        tool_choice: { type: "tool", name: "submit_analise_gap" },
      }),
    });

    const apiDurationMs = performance.now() - tApi;
    if (!claudeResponse.ok) {
      const errBody = await claudeResponse.text();
      log.error("claude_api_error", { error: errBody, status: claudeResponse.status, apiDurationMs });
      captureError(new Error(`Claude API error: ${claudeResponse.status}`), { fn: FN, operation: "anthropic_api" });
      await flush();
      return new Response(
        JSON.stringify({ error: "AI generation failed" }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const claudeResult = await claudeResponse.json();
    const toolBlock = claudeResult.content?.find((b: { type: string; name?: string }) => b.type === "tool_use" && b.name === "submit_analise_gap");

    if (!toolBlock?.input) {
      log.error("no_tool_use_block", { content: claudeResult.content });
      return new Response(
        JSON.stringify({ error: "AI response invalid" }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const result = toolBlock.input;

    // Normalize numbers (Claude sometimes returns strings)
    if (Array.isArray(result.tabela)) {
      for (const row of result.tabela) {
        row.maturidade = Number(row.maturidade);
        row.gap = Number(row.gap);
      }
    }

    log.info("success", { durationMs: performance.now() - t0, apiDurationMs });
    return new Response(
      JSON.stringify(result),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    captureError(error, { fn: FN, operation: "handler" });
    log.error("unhandled", { error: String(error), durationMs: performance.now() - t0 });
    await flush();
    return new Response(
      JSON.stringify({ error: "Erro interno" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
