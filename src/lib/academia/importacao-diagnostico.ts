import { DIAGNOSTICO_INPUT_TYPES, type DiagnosticoInputType } from "./diagnostico-input";

/**
 * Ponte entre o que a IA devolve e o que a prévia editável / a RPC consomem.
 *
 * A IA fala CURTO (`t`/`d`/`q`/`x`/`i`/`o`/`p`) para economizar token: com ~80
 * perguntas o nome de cada chave é repetido 80 vezes na saída. O banco e a UI
 * falam LONGO. Esta é a única fronteira onde os dois vocabulários se encontram
 * — `academia.aplicar_importacao_diagnostico` nunca vê as chaves curtas.
 */

// --------------------------------------------------------------------------
// Formato curto (o que sai da edge function)
// --------------------------------------------------------------------------

export interface PerguntaIA {
  x?: string;
  d?: string | null;
  i?: string;
  o?: string[] | null;
  p?: number;
}

export interface BlocoIA {
  t?: string;
  d?: string | null;
  q?: PerguntaIA[];
}

export interface PayloadIA {
  blocos?: BlocoIA[];
}

// --------------------------------------------------------------------------
// Formato longo (prévia + RPC)
// --------------------------------------------------------------------------

export interface PerguntaRascunho {
  /** Só de cliente: o SortableList exige `id: string`. Morre no aplicar. */
  id: string;
  text: string;
  description: string | null;
  input_type: DiagnosticoInputType;
  config: Record<string, unknown>;
  is_required: boolean;
  /** Página do PDF, para auditar por amostragem em vez de reler o documento. */
  pagina?: number;
  /**
   * Remover marca em vez de dar splice: permite desfazer, mostrar "7 removidas"
   * e manter o diff contra a proposta original legível. O filtro acontece aqui
   * no normalizador, nunca na RPC.
   */
  removida?: boolean;
}

export interface BlocoRascunho {
  id: string;
  title: string;
  slug: string;
  description: string | null;
  perguntas: PerguntaRascunho[];
  removido?: boolean;
}

export interface Rascunho {
  blocos: BlocoRascunho[];
}

// --------------------------------------------------------------------------

const TIPO_PADRAO: DiagnosticoInputType = "escala";

/** Aceita só o que o banco aceita; qualquer outra coisa vira escala (o tipo
 * dominante nestes questionários) e o admin corrige em um clique na prévia. */
function tipoValido(bruto: unknown): DiagnosticoInputType {
  return DIAGNOSTICO_INPUT_TYPES.includes(bruto as DiagnosticoInputType)
    ? (bruto as DiagnosticoInputType)
    : TIPO_PADRAO;
}

/**
 * Slug a partir do título, para a coluna `slug` UNIQUE de `diagnostico_blocos`.
 *
 * A IA não emite slug — pedir a ela seria gastar token com algo derivável e
 * ainda arriscar receber um valor inválido.
 */
export function slugify(texto: string): string {
  const base = (texto ?? "")
    .normalize("NFD")
    // Remove os diacríticos que o NFD separou (escapes \u, não os caracteres
    // combinantes literais — que são invisíveis no editor). Sem isto, "Gestão"
    // viraria "gest-o": o til sobreviveria como caractere não-ASCII e o filtro
    // abaixo o trocaria por um hífen.
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    // O slice pode ter deixado um hífen solto no fim.
    .replace(/-+$/g, "");
  return base || "bloco";
}

/**
 * Deduplica slugs dentro do próprio rascunho.
 *
 * A colisão contra o que JÁ existe no banco é resolvida na RPC, dentro da
 * transação — aqui só garantimos que a proposta não colida consigo mesma, que
 * é o caso comum quando o PDF repete títulos de seção.
 */
function dedupSlugs(titulos: string[]): string[] {
  const vistos = new Map<string, number>();
  return titulos.map((titulo) => {
    const base = slugify(titulo);
    const n = (vistos.get(base) ?? 0) + 1;
    vistos.set(base, n);
    return n === 1 ? base : `${base}-${n}`;
  });
}

function novoId(): string {
  // randomUUID exige contexto seguro; em http:// simples ele não existe.
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `tmp-${Math.random().toString(36).slice(2)}-${Date.now()}`;
}

/** Converte o payload curto da IA no rascunho longo que a prévia edita. */
export function normalizarPayloadIA(payload: PayloadIA | null | undefined): Rascunho {
  const blocos = Array.isArray(payload?.blocos) ? payload!.blocos : [];
  const slugs = dedupSlugs(blocos.map((b) => b?.t ?? ""));

  return {
    blocos: blocos.map((bloco, i) => ({
      id: novoId(),
      title: (bloco?.t ?? "").trim() || `Bloco ${i + 1}`,
      slug: slugs[i],
      description: bloco?.d?.trim() || null,
      perguntas: (Array.isArray(bloco?.q) ? bloco.q : []).map((q) => {
        const tipo = tipoValido(q?.i);
        const opcoes = Array.isArray(q?.o) ? q.o.filter((o) => typeof o === "string" && o.trim()) : [];
        return {
          id: novoId(),
          text: (q?.x ?? "").trim(),
          description: q?.d?.trim() || null,
          input_type: tipo,
          // Só carrega `opcoes` quando o tipo as usa: um `escala` com opcoes
          // penduradas confunde o editor e não significa nada no QuestionCard.
          config: opcoes.length && (tipo === "escolha_unica" || tipo === "escolha_multipla")
            ? { opcoes }
            : {},
          is_required: true,
          pagina: typeof q?.p === "number" && q.p > 0 ? q.p : undefined,
        };
      }),
    })),
  };
}

/**
 * NÃO existe aqui uma função que projeta o rascunho no payload do banco — e é
 * de propósito.
 *
 * `academia.aplicar_importacao_diagnostico` lê `coalesce(rascunho, resultado)`
 * da própria linha, para ser impossível aplicar algo diferente do que está
 * persistido. Logo, é a RPC que joga fora o que foi marcado como removido e os
 * blocos que ficaram vazios. Uma segunda implementação da mesma regra aqui não
 * estaria no caminho do aplicar — foi exatamente assim que perguntas removidas
 * acabaram importadas antes da migração 20260812180000.
 */

export interface ProblemaRascunho {
  blocoId?: string;
  perguntaId?: string;
  mensagem: string;
}

/**
 * Valida o rascunho ANTES de chamar a RPC, para o admin ver o erro ao lado do
 * campo em vez de receber uma exceção do Postgres num toast.
 *
 * A RPC repete as checagens que importam para a integridade — esta camada é
 * conveniência, não a garantia.
 */
export function validarRascunho(rascunho: Rascunho): ProblemaRascunho[] {
  const problemas: ProblemaRascunho[] = [];
  const ativos = rascunho.blocos.filter((b) => !b.removido);

  const comPerguntas = ativos.filter((b) => b.perguntas.some((q) => !q.removida));
  if (comPerguntas.length === 0) {
    problemas.push({ mensagem: "Nenhuma pergunta sobrou para importar." });
    return problemas;
  }

  for (const bloco of ativos) {
    const perguntas = bloco.perguntas.filter((q) => !q.removida);
    if (perguntas.length === 0) continue; // será descartado no payload
    if (!bloco.title.trim()) {
      problemas.push({ blocoId: bloco.id, mensagem: "O bloco precisa de um título." });
    }
    for (const q of perguntas) {
      if (!q.text.trim()) {
        problemas.push({
          blocoId: bloco.id,
          perguntaId: q.id,
          mensagem: "A pergunta está sem enunciado.",
        });
      }
      if (q.input_type === "escolha_unica" || q.input_type === "escolha_multipla") {
        const opcoes = (q.config?.opcoes ?? []) as unknown[];
        if (!Array.isArray(opcoes) || opcoes.length < 2) {
          problemas.push({
            blocoId: bloco.id,
            perguntaId: q.id,
            mensagem: "Pergunta de escolha precisa de pelo menos 2 alternativas.",
          });
        }
      }
    }
  }
  return problemas;
}

/** Perguntas que serão de fato criadas. */
export function contarPerguntas(rascunho: Rascunho): number {
  return rascunho.blocos
    .filter((b) => !b.removido)
    .reduce((n, b) => n + b.perguntas.filter((q) => !q.removida).length, 0);
}

export interface DiffImportacao {
  blocosRemovidos: number;
  perguntasRemovidas: number;
  perguntasEditadas: number;
  tiposTrocados: number;
}

/**
 * Compara o rascunho com a proposta crua da IA.
 *
 * É a métrica que diz se o prompt está bom: taxa de edição alta significa que o
 * modelo está errando, e o primeiro experimento aí é trocar o modelo, não
 * engordar o prompt. É por isso que `resultado` nunca é sobrescrito no banco.
 */
export function diffContraProposta(rascunho: Rascunho, proposta: PayloadIA): DiffImportacao {
  const original = normalizarPayloadIA(proposta);

  // Casa por POSIÇÃO, não por id: os ids são gerados a cada normalização e não
  // sobrevivem entre a proposta e o rascunho carregado do banco.
  let perguntasEditadas = 0;
  let tiposTrocados = 0;

  original.blocos.forEach((blocoOrig, i) => {
    const blocoAtual = rascunho.blocos[i];
    if (!blocoAtual) return;
    blocoOrig.perguntas.forEach((qOrig, j) => {
      const qAtual = blocoAtual.perguntas[j];
      if (!qAtual || qAtual.removida) return;
      if (qAtual.text.trim() !== qOrig.text.trim()) perguntasEditadas++;
      if (qAtual.input_type !== qOrig.input_type) tiposTrocados++;
    });
  });

  return {
    blocosRemovidos: rascunho.blocos.filter((b) => b.removido).length,
    perguntasRemovidas: rascunho.blocos.reduce(
      (n, b) => n + b.perguntas.filter((q) => q.removida).length,
      0,
    ),
    perguntasEditadas,
    tiposTrocados,
  };
}
