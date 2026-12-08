// Classifies a free-text description of a leader's role into one of the
// 4 CORE pilares (gestao / pessoas / operacao / receita). Drives the
// "Adicionar líder" dialog on the Imersão page — submit is gated on a
// successful classification so the leader is always tied to a canonical
// pilar even though the owner types in plain Portuguese.
//
// Fails CLOSED on Anthropic errors (the maestro validators fail open, but
// here a missing pilar would silently let the form submit with no pilar).

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { callAnthropicJson } from "../_shared/parse-ai-json.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");
const MODEL = "claude-haiku-4-5-20251001";

const PILARES = ["gestao", "pessoas", "operacao", "receita"] as const;
type Pilar = (typeof PILARES)[number];

const SYSTEM_PROMPT = `Voce classifica a descricao do papel de um lider em uma empresa em UM dos 4 pilares CORE.

PILARES (escolha exatamente um):
- "gestao": Como o negocio e controlado. Indicadores, rotina de decisao, governanca, BI, controladoria, planejamento estrategico, financeiro estrategico, diretoria executiva.
- "pessoas": Quem faz acontecer. RH, gente, recrutamento, cultura, treinamento, lideranca de equipe, desenvolvimento humano, departamento pessoal.
- "operacao": Como a entrega e executada. Producao, logistica, processos, qualidade, estoque, atendimento, suporte, customer success, operacoes, TI/sistemas, compras.
- "receita": Como o dinheiro entra. Vendas, comercial, marketing, aquisicao, conversao, pos-venda comercial, parcerias, growth, account.

REGRAS:
1. Aceite (valid=true) somente quando a descricao for clara o suficiente para identificar um pilar com seguranca. Devolva o pilar escolhido.
2. Rejeite (valid=false) quando:
   - Descricao curta/vaga ("faz coisas", "ajuda no negocio", "cuida de tudo")
   - Lixo / placeholder ("teste", "asdf", "abc")
   - Cargo generico sem contexto que se sobreponha a varios pilares ("gerente", "coordenador", "lider")
   - Texto que nao descreve papel/funcao
   - Atribuicoes que misturam pilares igualmente sem clareza
3. Em caso de duvida real (parece curto mas plausivel), prefira rejeitar pedindo mais detalhe — o gate so faz sentido se segurar descricoes vagas.
4. Sempre responda em portugues brasileiro.

Devolva JSON estrito:
{
  "valid": boolean,
  "pilar": "gestao" | "pessoas" | "operacao" | "receita" | null,
  "reason": "Mensagem curta para o usuario (max 140 chars). Se valid=true, confirme brevemente o pilar identificado. Se valid=false, explique o que faltou e peca mais detalhe."
}`;

interface AiPayload {
  valid?: boolean;
  pilar?: string | null;
  reason?: string;
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function isPilar(value: unknown): value is Pilar {
  return typeof value === "string" && (PILARES as readonly string[]).includes(value);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  if (!ANTHROPIC_API_KEY) {
    // No key configured (local dev without Anthropic). Fail closed so the UX
    // stays consistent — submit stays gated until someone wires up a key.
    return json({
      valid: false,
      reason: "Classificador indisponivel. Avise o time interno.",
    });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const description = String(body?.description ?? "").trim().slice(0, 500);

    if (!description) {
      return json({ valid: false, reason: "Descreva o que essa pessoa faz." });
    }
    if (description.length < 10) {
      return json({
        valid: false,
        reason: "Muito curto — descreva o papel com mais detalhe.",
      });
    }

    const result = await callAnthropicJson<AiPayload>({
      apiKey: ANTHROPIC_API_KEY,
      model: MODEL,
      maxTokens: 250,
      system: comRegrasDeEstilo(SYSTEM_PROMPT),
      messages: [{ role: "user", content: `Descricao do papel: "${description}"` }],
      timeoutMs: 12000,
    });

    if (!result.ok) {
      // Fail-closed: don't let the form submit with no pilar.
      return json({
        valid: false,
        reason: "Nao conseguimos classificar agora. Tente novamente em alguns segundos.",
      });
    }

    const parsed = result.parsed;
    const reason = typeof parsed.reason === "string"
      ? parsed.reason.slice(0, 200)
      : "";

    if (parsed.valid === true && isPilar(parsed.pilar)) {
      return json({ valid: true, pilar: parsed.pilar, reason });
    }

    return json({
      valid: false,
      reason: reason ||
        "Descricao nao casou com nenhum pilar. Detalhe melhor o que essa pessoa faz.",
    });
  } catch (e) {
    console.error("core-classify-leader-pilar unhandled", e);
    return json({
      valid: false,
      reason: "Nao conseguimos classificar agora. Tente novamente em alguns segundos.",
    });
  }
});
