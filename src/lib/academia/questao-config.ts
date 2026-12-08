import { z } from "zod";

/**
 * Contrato do `academia.questoes.config` por `input_type`.
 *
 * Espelha o COMMENT ON COLUMN da migração. Vale como validação de escrita do
 * builder do admin: o banco guarda jsonb livre, então sem isto uma questão
 * malformada só apareceria como bug na hora da prova — quando o aluno já está
 * fazendo.
 *
 * Regra que atravessa tudo: `answer` presente ⇒ a questão é auto-corrigível.
 * Ausente ⇒ correção humana (ou participação, se a avaliação não tem
 * passing_score). Quem decide isso é academia._corrigir, no servidor.
 */

export const INPUT_TYPES = [
  "radio",
  "checkbox",
  "textarea",
  "textarea_multi",
  "rating",
  "escala",
  "numero",
  "ordenar",
  "upload",
] as const;

export type InputType = (typeof INPUT_TYPES)[number];

export const INPUT_TYPE_LABELS: Record<InputType, string> = {
  radio: "Múltipla escolha (uma resposta)",
  checkbox: "Múltipla escolha (várias respostas)",
  textarea: "Dissertativa",
  textarea_multi: "Dissertativa em partes",
  rating: "Nota (estrelas)",
  escala: "Escala numérica",
  numero: "Número",
  ordenar: "Ordenar itens",
  upload: "Envio de arquivo (comprovação)",
};

/** Tipos cuja correção é sempre humana — não aceitam gabarito. */
export const TIPOS_DISSERTATIVOS: InputType[] = ["textarea", "textarea_multi", "upload"];

const opcao = z.object({
  id: z.string().min(1, "Cada opção precisa de um id."),
  label: z.string().min(1, "Cada opção precisa de um texto."),
});

const opcoes = z
  .array(opcao)
  .min(2, "Informe pelo menos duas opções.")
  .refine(
    (arr) => new Set(arr.map((o) => o.id)).size === arr.length,
    "Há opções com o mesmo id.",
  );

/**
 * Explicação POR OPÇÃO: {id_da_opcao: "por que esta está certa/errada"}.
 *
 * É o retorno que o aluno vê no popup depois de escolher — a da alternativa que
 * ELE marcou, certa ou errada. Some de `questoes_publicas` junto com `answer`,
 * porque "esta está errada porque X" é gabarito disfarçado; quem a devolve, uma
 * por vez, é `academia.verificar_resposta`.
 */
const explicacoesPorOpcao = z.record(z.string()).nullish();

export const questaoConfigSchemas = {
  radio: z
    .object({
      options: opcoes,
      answer: z.string().nullish(),
      explanation: z.string().nullish(),
      option_explanations: explicacoesPorOpcao,
    })
    .refine(
      (c) => !c.answer || c.options.some((o) => o.id === c.answer),
      { message: "O gabarito precisa ser uma das opções.", path: ["answer"] },
    )
    .refine(
      (c) =>
        !c.option_explanations ||
        Object.keys(c.option_explanations).every((id) => c.options.some((o) => o.id === id)),
      {
        message: "Há explicação para uma opção que não existe mais.",
        path: ["option_explanations"],
      },
    ),

  checkbox: z
    .object({
      options: opcoes,
      answer: z.array(z.string()).nullish(),
      partial_credit: z.boolean().optional(),
      explanation: z.string().nullish(),
      option_explanations: explicacoesPorOpcao,
    })
    .refine(
      (c) => !c.answer || c.answer.every((a) => c.options.some((o) => o.id === a)),
      { message: "O gabarito tem opções que não existem.", path: ["answer"] },
    )
    .refine((c) => !c.answer || c.answer.length > 0, {
      message: "Marque pelo menos uma opção como correta, ou deixe sem gabarito.",
      path: ["answer"],
    })
    .refine(
      (c) =>
        !c.option_explanations ||
        Object.keys(c.option_explanations).every((id) => c.options.some((o) => o.id === id)),
      {
        message: "Há explicação para uma opção que não existe mais.",
        path: ["option_explanations"],
      },
    ),

  textarea: z.object({
    min_chars: z.number().int().min(0).nullish(),
    max_chars: z.number().int().min(1).nullish(),
    placeholder: z.string().nullish(),
    rubric: z.string().nullish(),
  }),

  textarea_multi: z.object({
    parts: z
      .array(
        z.object({
          key: z.string().min(1),
          label: z.string().min(1),
          min_chars: z.number().int().min(0).nullish(),
        }),
      )
      .min(1, "Informe pelo menos uma parte."),
    rubric: z.string().nullish(),
  }),

  rating: z.object({
    min: z.number().int().default(1),
    max: z.number().int().default(5),
    labels: z.record(z.string()).nullish(),
  }),

  escala: z.object({
    min: z.number().int().default(1),
    max: z.number().int().default(10),
    labels: z.record(z.string()).nullish(),
    answer: z.number().nullish(),
  }),

  // Questão de cálculo. Os campos de apresentação (prefixo, sufixo, formato) e
  // o passo a passo existem porque a atividade de finanças pede os três: o
  // aluno digita num campo que já mostra "R$", e ao errar precisa ver a conta
  // — não só um "incorreto".
  numero: z.object({
    answer: z.number().nullish(),
    tolerance: z.number().min(0).nullish(),
    /** Legado: mesmo papel de `suffix`, mantido para as questões já cadastradas. */
    unit: z.string().nullish(),
    /** Aparece ANTES do campo: "R$". */
    prefix: z.string().nullish(),
    /** Aparece DEPOIS do campo: "%", "dias". */
    suffix: z.string().nullish(),
    /** Como o número é exibido na revisão. `brl` = 1.234,56. */
    format: z.enum(["plain", "brl", "percent"]).nullish(),
    explanation: z.string().nullish(),
    /** Resolução mostrada quando o aluno verifica a resposta. */
    calcSteps: z
      .array(
        z.object({
          descricao: z.string().min(1),
          /** Pode conter <b> — vem assim das avaliações do professor. */
          valor: z.string().min(1),
        }),
      )
      .nullish(),
  }),

  ordenar: z
    .object({
      options: opcoes,
      answer: z.array(z.string()).nullish(),
    })
    .refine(
      (c) => !c.answer || c.answer.length === c.options.length,
      { message: "A ordem correta precisa incluir todas as opções.", path: ["answer"] },
    ),
  // Comprovação de aplicação prática (RN04). Nunca tem `answer`: quem avalia se
  // o aluno aplicou de verdade é uma pessoa. Por isso entra em
  // TIPOS_DISSERTATIVOS e cai na fila de correção.
  upload: z.object({
    accept: z.string().nullish(),
    max_files: z.number().int().min(1).max(10).default(3),
    rubric: z.string().nullish(),
  }),
} as const;

export interface ValidacaoConfig {
  ok: boolean;
  /** Mensagem pronta para o toast; vazia quando ok. */
  erro: string;
}

/** Valida o config de uma questão antes de gravar. */
export function validarQuestaoConfig(inputType: string, config: unknown): ValidacaoConfig {
  const schema = questaoConfigSchemas[inputType as InputType];
  if (!schema) return { ok: false, erro: `Tipo de questão desconhecido: ${inputType}` };

  const parsed = schema.safeParse(config);
  if (parsed.success) return { ok: true, erro: "" };

  const primeiro = parsed.error.issues[0];
  return { ok: false, erro: primeiro?.message ?? "Configuração da questão inválida." };
}

/** Config inicial de cada tipo, para o formulário abrir preenchido. */
export function configPadrao(inputType: InputType): Record<string, unknown> {
  switch (inputType) {
    case "radio":
    case "checkbox":
    case "ordenar":
      return {
        options: [
          { id: "a", label: "" },
          { id: "b", label: "" },
        ],
        ...(inputType === "checkbox" ? { partial_credit: true } : {}),
      };
    case "textarea":
      return { min_chars: 100 };
    case "textarea_multi":
      return { parts: [{ key: "parte1", label: "", min_chars: 50 }] };
    case "rating":
      return { min: 1, max: 5 };
    case "upload":
      // PDF e imagem cobrem o que uma comprovação costuma ser: print, foto de
      // quadro, planilha exportada.
      return { accept: ".pdf,.png,.jpg,.jpeg", max_files: 3 };
    case "escala":
      return { min: 1, max: 10 };
    case "numero":
      return { tolerance: 0 };
    default:
      return {};
  }
}

/** true quando o tipo aceita gabarito (e portanto correção automática). */
export function aceitaGabarito(inputType: string): boolean {
  return !TIPOS_DISSERTATIVOS.includes(inputType as InputType) && inputType !== "rating";
}
