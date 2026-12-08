// Academia do Gestor — lê um PDF do questionário empresarial e propõe os blocos
// e perguntas do diagnóstico.
//
// O arquivo NUNCA passa pelo body desta function: o browser sobe direto para o
// Storage, grava o path em academia.diagnostico_importacoes e chama aqui só com
// o `import_id`. Se a invocação falhar por rede, o job fica 'pendente' e o
// painel oferece "Tentar de novo" sem re-upload.
//
// Responde 202 na hora e faz a extração em EdgeRuntime.waitUntil: 80 perguntas
// levam minutos, e segurar a conexão do browser faz o Deno matar o worker — o
// que chega no navegador como "CORS error" fantasma.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { captureError, flush } from "../_shared/sentry.ts";
import { buildContentBlock, downloadStorageFile } from "../_shared/file-helpers.ts";
import { callAnthropicTool } from "../_shared/anthropic-tool.ts";

// Os 31 usos de IA do projeto estão neste modelo: acesso e custo comprovados.
// Trocar é uma linha se a fidelidade nos PDFs reais decepcionar.
const MODEL = "claude-sonnet-4-6";

// Precisa cobrir o pior caso da extração (teto natural = wall-clock ~400s do
// Edge Runtime). Sem isto, uma instância morta no meio deixa a linha em
// 'processando' e o índice único de "job em voo" trancado para sempre.
const STALE_PROCESSANDO_MS = 8 * 60_000;

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

// ---------------------------------------------------------------------------
// Schema do tool
// ---------------------------------------------------------------------------

// Chaves de UMA LETRA de propósito. Com ~80 perguntas, o nome da chave é
// repetido 80 vezes na saída; "enunciado"/"input_type" custariam mais tokens do
// que várias perguntas inteiras. O `description` carrega o significado, e
// `normalizarPayloadIA()` traduz para o formato longo antes de qualquer coisa
// tocar o banco.
//
// Nada de `slug`, `order_index`, `weight`, `is_required` ou `is_active`: tudo
// derivável em TS a custo zero.
const TOOL = {
  name: "registrar_questionario",
  description:
    "Registra os blocos e as perguntas transcritas do questionário de diagnóstico empresarial.",
  strict: true,
  input_schema: {
    type: "object",
    additionalProperties: false,
    required: ["blocos"],
    properties: {
      blocos: {
        type: "array",
        description: "Uma entrada por seção do questionário, na ordem do documento.",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["t", "d", "q"],
          properties: {
            t: { type: "string", description: "Título da seção, exatamente como aparece no PDF." },
            d: {
              type: ["string", "null"],
              description: "Subtítulo ou texto introdutório da seção. null se não houver.",
            },
            q: {
              type: "array",
              description: "Perguntas da seção, na ordem do documento.",
              items: {
                type: "object",
                additionalProperties: false,
                required: ["x", "d", "i", "o", "p"],
                properties: {
                  x: {
                    type: "string",
                    description: "Enunciado da pergunta, transcrito literalmente, sem a numeração.",
                  },
                  d: {
                    type: ["string", "null"],
                    description:
                      "Instrução ou observação que acompanha a pergunta. null se não houver.",
                  },
                  i: {
                    // 10 valores, não os 14 de DIAGNOSTICO_INPUT_TYPES: funnel,
                    // jornada, ferramentas_area e mapeamento_areas são widgets
                    // sob medida que nenhum PDF sinaliza de forma inequívoca.
                    // Oferecê-los só aumentaria a chance de escolha errada em 80
                    // itens. O Select da prévia usa a lista completa — o admin
                    // troca em um clique.
                    type: "string",
                    enum: [
                      "escala",
                      "texto",
                      "numero",
                      "moeda",
                      "percentual",
                      "escolha_unica",
                      "escolha_multipla",
                      "sim_nao",
                      "sim_nao_explicar",
                      "lista",
                    ],
                    description:
                      "Formato da resposta que o enunciado pede. escala = concordância/maturidade de 1 a 5.",
                  },
                  o: {
                    type: ["array", "null"],
                    items: { type: "string" },
                    description:
                      "Alternativas, apenas quando o PDF as lista. null nos demais casos.",
                  },
                  p: {
                    // Vale os ~3 tokens por pergunta: é o que permite auditar 80
                    // perguntas por amostragem em vez de reler o PDF inteiro.
                    type: "integer",
                    description: "Página do PDF onde a pergunta aparece (1 = primeira).",
                  },
                },
              },
            },
          },
        },
      },
    },
  },
};

// O prompt ataca os modos de falha REAIS deste documento. Instruções genéricas
// de qualidade ("seja cuidadoso") não mudam nada; as regras abaixo mudam.
const SYSTEM_PROMPT = `Você transcreve questionários de diagnóstico empresarial em PDF para um formato estruturado.

Seu trabalho é TRANSCREVER, não redigir. A regra que vale mais que todas as outras: o texto de saída de cada pergunta tem que ser o texto que está no PDF.

FIDELIDADE
- Não invente perguntas, não complete perguntas cortadas, não "melhore" a redação.
- Não funda duas perguntas em uma nem desmembre uma em duas.
- Preserve a ordem do documento.
- Remova apenas a numeração inicial ("1.", "a)", "Q3 -"). O resto do enunciado fica intacto.
- Não use conhecimento prévio sobre diagnósticos empresariais para acrescentar o que "normalmente" existe. Se não está no PDF, não existe.

O QUE NÃO É PERGUNTA
- Capa, sumário, apresentação, instruções de preenchimento, cabeçalho e rodapé.
- A legenda da escala ("1 = discordo totalmente, 5 = concordo totalmente") é legenda, não pergunta.
- Título de seção não é pergunta: vira um bloco.

BLOCOS
- Um bloco por seção do questionário, com o título como está no PDF.
- Se o documento não tiver seções, devolva um único bloco chamado "Diagnóstico".
- Nunca devolva um bloco sem nenhuma pergunta.

TIPO DA RESPOSTA
- Escolha pelo que o enunciado LITERALMENTE pede, pergunta por pergunta.
- NÃO marque "escala" só porque a maioria do documento é escala. Uma pergunta aberta no meio de 40 escalas continua sendo "texto".
- "escolha_unica" e "escolha_multipla" apenas quando o PDF lista as alternativas — nesse caso transcreva-as em "o".
- "moeda" para valores em reais, "percentual" para porcentagens, "numero" para contagens.

Se o PDF for uma digitalização de baixa qualidade e houver trecho ilegível, transcreva o que dá para ler e não preencha o resto.`;

// ---------------------------------------------------------------------------
// Validação de sanidade
// ---------------------------------------------------------------------------

type BlocoIA = { t?: string; d?: string | null; q?: unknown[] };

/**
 * Roda ANTES de gravar 'pronto'. `strict: true` garante o formato, não o
 * conteúdo: um PDF digitalizado ruim volta com zero perguntas e formato
 * perfeito. Gravar isso como prévia deixaria o admin diante de uma tela em
 * branco sem saber se é bug ou conteúdo — por isso vira 'falhou' com um texto
 * que diz o que fazer.
 */
function validarExtracao(input: Record<string, unknown>): string | null {
  const blocos = input?.blocos as BlocoIA[] | undefined;
  if (!Array.isArray(blocos) || blocos.length === 0) {
    return "Nenhuma pergunta encontrada neste PDF. Verifique se ele é um PDF de texto e não uma digitalização de imagem.";
  }
  const total = blocos.reduce((n, b) => n + (Array.isArray(b?.q) ? b.q.length : 0), 0);
  if (total === 0) {
    return "Nenhuma pergunta encontrada neste PDF. Verifique se ele é um PDF de texto e não uma digitalização de imagem.";
  }
  if (total < 3) {
    return `Apenas ${total} pergunta(s) encontrada(s) neste PDF. Confira se o arquivo enviado é o questionário certo.`;
  }
  if (blocos.some((b) => !b?.t || !Array.isArray(b?.q) || b.q.length === 0)) {
    return "A extração devolveu seção vazia ou sem título. Tente de novo.";
  }
  return null;
}

/**
 * Traduz o status da Anthropic para algo que o admin possa AGIR.
 *
 * A distinção que importa é entre "tente de novo" e "chame o TI": mandar um
 * admin reprocessar por dez minutos um 401 de chave revogada é pior do que não
 * dizer nada.
 */
function mensagemDeErroDaApi(status: number): string {
  // O dropzone já corta em 24 MB (o teto da API é 32 MB e o base64 infla 33%),
  // então o que sobra em 400 é contagem de páginas — que não dá para checar no
  // browser, porque o projeto não tem pdfjs.
  if (status === 400) {
    return "A Anthropic recusou o arquivo — provavelmente páginas demais. Divida o PDF e importe em partes.";
  }
  if (status === 401 || status === 403) {
    return "A chave da Anthropic foi recusada. Isso é configuração do servidor: repetir não resolve, avise o time técnico.";
  }
  if (status === 429) return "Limite de uso da Anthropic atingido. Tente de novo em alguns minutos.";
  if (status >= 500) return "A Anthropic está instável agora. Tente de novo em alguns minutos.";
  return `A extração falhou (${status}). Tente de novo; se persistir, avise o time técnico.`;
}

// ---------------------------------------------------------------------------

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const token = req.headers.get("Authorization")?.replace("Bearer ", "");
    if (!token) return json({ error: "Não autenticado" }, 401);

    const userClient = createClient(SUPABASE_URL, ANON_KEY, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      db: { schema: "academia" },
    });

    const { data: { user }, error: authError } = await userClient.auth.getUser(token);
    if (authError || !user) return json({ error: "Não autenticado" }, 401);

    // Autoriza pela MESMA função que as RLS de blocos e perguntas usam. Usar
    // `is_internal_staff` aqui abriria buraco: autorizar por um critério
    // enquanto a RLS trava por outro. (Sob service role auth.uid() é NULL e
    // is_admin() retorna false — por isso a checagem roda no client do usuário.)
    const { data: ehAdmin } = await userClient.rpc("is_admin");
    if (ehAdmin !== true) return json({ error: "Apenas admin pode importar" }, 403);

    const { import_id } = await req.json().catch(() => ({}));
    if (!import_id) return json({ error: "import_id é obrigatório" }, 400);

    // Service role para os flips de status em background: o JWT do usuário pode
    // expirar enquanto a extração roda, depois da resposta já ter saído.
    const serviceClient = createClient(SUPABASE_URL, SERVICE_KEY, { db: { schema: "academia" } });

    const { data: job, error: jobErr } = await serviceClient
      .from("diagnostico_importacoes")
      .select("*")
      .eq("id", import_id)
      .maybeSingle();
    if (jobErr) return json({ error: jobErr.message }, 500);
    if (!job) return json({ error: "Importação não encontrada" }, 404);

    if (job.status === "processando") {
      const idade = Date.now() - new Date(job.started_at ?? job.created_at).getTime();
      if (idade < STALE_PROCESSANDO_MS) {
        // Já está rodando: devolve 202 sem reiniciar. Reiniciar aqui gastaria
        // uma segunda chamada de IA para sobrescrever o mesmo resultado.
        return json({ import: job }, 202);
      }
      // Instância morta no meio. Libera para esta chamada assumir.
    } else if (job.status !== "pendente" && job.status !== "falhou") {
      return json({ error: `Esta importação já está ${job.status}` }, 409);
    }

    const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
    if (!apiKey) return json({ error: "ANTHROPIC_API_KEY não configurada" }, 500);

    await serviceClient
      .from("diagnostico_importacoes")
      .update({ status: "processando", started_at: new Date().toISOString(), error_message: null })
      .eq("id", import_id);

    const tarefa = (async () => {
      try {
        // Cliente separado para o Storage: `downloadStorageFile` é tipado
        // contra o schema padrão, e o cliente acima está preso em `academia`.
        // Storage não tem schema — melhor um segundo cliente do que um cast
        // mentindo para o compilador.
        const storageClient = createClient(SUPABASE_URL, SERVICE_KEY);
        const file = await downloadStorageFile(storageClient, {
          bucket: job.storage_bucket,
          path: job.storage_path,
          mimeTypeHint: "application/pdf",
          filename: job.file_name,
        });
        const bloco = buildContentBlock(file);
        if (!bloco) throw new Error("O arquivo não é um PDF válido.");

        const res = await callAnthropicTool(
          apiKey,
          MODEL,
          "importar-diagnostico",
          SYSTEM_PROMPT,
          "Transcreva o questionário do PDF em anexo usando a ferramenta registrar_questionario. Percorra o documento inteiro, da primeira à última página.",
          TOOL,
          32_000,
          [bloco],
        );

        if (!res.ok) throw new Error(mensagemDeErroDaApi(res.status));

        const problema = validarExtracao(res.input);
        if (problema) throw new Error(problema);

        await serviceClient
          .from("diagnostico_importacoes")
          .update({
            status: "pronto",
            resultado: res.input,
            model: MODEL,
            // Sem isto ninguém descobre quanto custa cada importação — e o
            // custo de uma feature de IA só fica visível se for medido na hora.
            usage: res.usage ?? null,
            finished_at: new Date().toISOString(),
          })
          .eq("id", import_id);
      } catch (e) {
        captureError(e, {
          fn: "academia-importar-diagnostico",
          operation: "extrair",
          extra: { import_id },
        });
        await serviceClient
          .from("diagnostico_importacoes")
          .update({
            status: "falhou",
            error_message: e instanceof Error ? e.message : String(e),
            finished_at: new Date().toISOString(),
          })
          .eq("id", import_id);
        await flush();
      }
    })();

    // @ts-ignore EdgeRuntime é global do Deno Deploy, sem tipos no editor.
    if (typeof EdgeRuntime !== "undefined") EdgeRuntime.waitUntil(tarefa);
    else await tarefa; // dev local sem o runtime

    return json({ import: { ...job, status: "processando" } }, 202);
  } catch (e) {
    captureError(e, { fn: "academia-importar-diagnostico", operation: "handler" });
    await flush();
    return json({ error: e instanceof Error ? e.message : String(e) }, 500);
  }
});
