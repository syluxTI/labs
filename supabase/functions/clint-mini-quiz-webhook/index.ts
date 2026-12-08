// clint-mini-quiz-webhook — avisa o CRM (Clint) a cada Mapa de Aceleração de
// Receita (mini quiz) concluído.
//
// Função PRÓPRIA, à parte da `submit-mini-quiz`: aquela grava o lead e o
// resultado no banco; esta só repassa os dados do lead ao webhook de
// integração do Clint ("MINIQUIZVANGUARD"). Falhar aqui não desfaz nem atrasa
// a gravação — a tela chama as duas de forma independente.
//
// O CORPO segue o "Mapeamento de campos" configurado no Clint:
//   tamanho_do_seu_time    → n_colaboradores     (Número de funcionários)
//   Faturamento_da_empresa → 1 Faturamento Mensal (Faturamento médio mensal)
//   área_de_atuação        → Area de atuação     (Segmento de atuação)
//   first_name             → Nome
//   phone_number           → Telefone            (E.164, +55DDDNUMERO)
// e `email`, que o Clint lista para mapear se ainda não estiver no mapeamento.
// `papel_na_empresa` (Cargo) fica de fora por decisão do usuário: o quiz não
// pergunta o cargo de quem responde.
//
// A URL vem de CLINT_MINI_QUIZ_WEBHOOK_URL quando o secret existe; sem ele,
// vale a do webhook configurado no Clint.

import { captureError, flush } from "../_shared/sentry.ts";
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { toE164BrPhone } from "../_shared/br-phone.ts";

const FN = "clint-mini-quiz-webhook";
const log = createLogger(FN);

const WEBHOOK_PADRAO =
  "https://functions-api.clint.digital/endpoints/integration/webhook/f569dd10-baca-4092-87f5-11ce1dcd577d";

/** Quanto esperar o Clint antes de desistir — a tela não espera por isto. */
const TIMEOUT_MS = 10_000;

interface Corpo {
  nome?: string;
  email?: string;
  telefone?: string;
  numero_funcionarios?: string;
  faturamento_medio?: string;
  segmento?: string;
}

function texto(v: unknown, max = 300): string {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

function resposta(status: number, corpo: unknown): Response {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }
  if (req.method !== "POST") return resposta(405, { error: "Use POST." });

  const t0 = performance.now();
  try {
    const body = (await req.json().catch(() => ({}))) as Corpo;
    const nome = texto(body.nome, 200);
    const email = texto(body.email, 200).toLowerCase();
    const telefone = toE164BrPhone(texto(body.telefone, 40)) ?? "";

    // Sem nome, e sem e-mail nem telefone, não há contato para o CRM criar.
    if (nome === "" || (email === "" && telefone === "")) {
      return resposta(400, { error: "Informe o nome e o e-mail ou o telefone." });
    }

    const payload = {
      tamanho_do_seu_time: texto(body.numero_funcionarios, 60),
      Faturamento_da_empresa: texto(body.faturamento_medio, 80),
      "área_de_atuação": texto(body.segmento, 120),
      first_name: nome,
      phone_number: telefone,
      email,
    };

    const url = Deno.env.get("CLINT_MINI_QUIZ_WEBHOOK_URL") || WEBHOOK_PADRAO;
    const controle = new AbortController();
    const relogio = setTimeout(() => controle.abort(), TIMEOUT_MS);
    let status = 0;
    let retorno = "";
    try {
      const r = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(payload),
        signal: controle.signal,
      });
      status = r.status;
      retorno = (await r.text()).slice(0, 500);
    } finally {
      clearTimeout(relogio);
    }

    if (status < 200 || status >= 300) {
      log.error("webhook_falhou", { status, retorno, durationMs: performance.now() - t0 });
      return resposta(502, { error: "O Clint recusou o envio.", status });
    }

    log.info("enviado", { status, durationMs: performance.now() - t0 });
    return resposta(200, { ok: true });
  } catch (err) {
    log.error("erro", { error: String(err), durationMs: performance.now() - t0 });
    captureError(err, { fn: FN });
    await flush();
    return resposta(500, { error: "Não foi possível enviar ao Clint." });
  }
});
