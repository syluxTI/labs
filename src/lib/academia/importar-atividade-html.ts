/**
 * Lê uma avaliação escrita como página HTML e devolve no formato da plataforma.
 *
 * O professor entrega as avaliações como arquivos HTML autônomos — CSS e JS
 * dentro, as questões num `const QUESTIONS = [...]` no script. Isso é ótimo
 * para abrir no navegador e péssimo como conteúdo de produto: não tem tentativa,
 * não guarda nota, não conversa com a conclusão da aula e o gabarito está no
 * código-fonte, ao alcance de qualquer aluno que aperte Ctrl+U.
 *
 * Então nada do HTML entra no sistema: o que entra são as QUESTÕES, traduzidas
 * para `academia.questoes` — e o gabarito passa a viver no servidor, atrás de
 * `questoes_publicas`, que não expõe `answer`.
 *
 * O parser é uma função pura, separada do script que escreve no banco, porque é
 * a parte que dá para testar com as questões reais dos arquivos.
 */

export interface QuestaoImportada {
  text: string;
  description: string | null;
  input_type: "radio" | "numero";
  config: Record<string, unknown>;
  points: number;
  order_index: number;
}

export interface AtividadeImportada {
  title: string;
  description: string | null;
  questoes: QuestaoImportada[];
}

/** Como o HTML nomeia o formato do número → como a plataforma nomeia. */
const FORMATO: Record<string, "brl" | "percent" | "plain"> = {
  brl: "brl",
  pct: "percent",
  num: "plain",
};

/** a, b, c, d… — o id da opção não vem do arquivo, então é a posição. */
function idDaOpcao(indice: number): string {
  return String.fromCharCode(97 + indice);
}

function limparTexto(html: string): string {
  return html
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function importarAtividadeHtml(html: string): AtividadeImportada {
  const bloco = html.match(/const QUESTIONS\s*=\s*(\[[\s\S]*?\]);/);
  if (!bloco) {
    throw new Error("Não encontrei `const QUESTIONS = [...]` no arquivo.");
  }

  let brutas: any[];
  try {
    brutas = JSON.parse(bloco[1]);
  } catch (e) {
    throw new Error(`O bloco QUESTIONS não é JSON válido: ${(e as Error).message}`);
  }

  const h1 = html.match(/<h1>([\s\S]*?)<\/h1>/);
  const subtitulo = html.match(/<h1>[\s\S]*?<\/h1>\s*<p>([\s\S]*?)<\/p>/);

  const questoes: QuestaoImportada[] = brutas.map((q, i) => {
    const ordem = typeof q.num === "number" ? q.num : i + 1;

    if (q.type === "mc") {
      const options = (q.options ?? []).map((label: string, j: number) => ({
        id: idDaOpcao(j),
        label: String(label),
      }));
      if (options.length < 2) {
        throw new Error(`Questão ${ordem}: múltipla escolha com menos de duas opções.`);
      }
      const indice = q.correctIndex;
      if (typeof indice !== "number" || !options[indice]) {
        throw new Error(`Questão ${ordem}: correctIndex fora das opções.`);
      }
      return {
        text: String(q.prompt),
        description: q.context ? limparTexto(String(q.context)) : null,
        input_type: "radio",
        config: {
          options,
          answer: options[indice].id,
          explanation: q.explanation ? String(q.explanation) : null,
        },
        points: 1,
        order_index: ordem,
      };
    }

    if (q.type === "numeric") {
      if (typeof q.correct !== "number") {
        throw new Error(`Questão ${ordem}: questão de cálculo sem resposta numérica.`);
      }
      return {
        text: String(q.prompt),
        // O `context` é a fórmula. Vira `description` porque na tela ela
        // aparece como caixa de apoio logo abaixo do enunciado — é o mesmo
        // papel que tinha no arquivo do professor.
        description: q.context ? limparTexto(String(q.context)) : null,
        input_type: "numero",
        config: {
          answer: q.correct,
          // Sem tolerância declarada, exige o valor exato. Não invento margem:
          // arredondar por conta própria mudaria o que o professor pediu.
          tolerance: typeof q.tolerance === "number" ? q.tolerance : 0,
          prefix: q.unitPrefix ?? null,
          suffix: q.unitSuffix ?? null,
          format: FORMATO[q.answerFormat as string] ?? "plain",
          explanation: q.explanation ? String(q.explanation) : null,
          // `<b>` é preservado de propósito: é o destaque do resultado no passo
          // a passo, e a tela renderiza esses passos com negrito.
          calcSteps: Array.isArray(q.calcSteps)
            ? q.calcSteps.map((p: any) => ({ descricao: String(p.d), valor: String(p.v) }))
            : null,
        },
        points: 1,
        order_index: ordem,
      };
    }

    throw new Error(`Questão ${ordem}: tipo "${q.type}" não é suportado.`);
  });

  return {
    title: h1 ? limparTexto(h1[1]) : "Atividade",
    description: subtitulo ? limparTexto(subtitulo[1]) : null,
    questoes,
  };
}
