import type { Pergunta, TipoResposta } from "@/data/diagnosticos";

/**
 * Ponte entre a linha de `academia.diagnostico_perguntas` e o `Pergunta` que os
 * componentes de `src/components/diagnostico/` esperam.
 *
 * O Vanguard tem esta mesma lógica embutida em `src/pages/DiagnosticoPilarIntegrado.tsx`
 * (`mapInputType`, linhas 38-58, e o adaptador inline nas linhas 780-793). Aqui
 * ela é um módulo testável porque a Academia tem mais de um lugar que renderiza
 * pergunta (fluxo do aluno e prévia do admin).
 */

/**
 * Tipos aceitos no banco. O primeiro nome é o canônico da Academia; os apelidos
 * em inglês existem porque o banco do Vanguard usa `likert`/`text`/`number`, e
 * conteúdo migrado de lá não deve quebrar.
 */
export const DIAGNOSTICO_INPUT_TYPES = [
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
  "funnel",
  "jornada",
  "ferramentas_area",
  "mapeamento_areas",
] as const;

export type DiagnosticoInputType = (typeof DIAGNOSTICO_INPUT_TYPES)[number];

export const DIAGNOSTICO_INPUT_LABELS: Record<DiagnosticoInputType, string> = {
  escala: "Escala 1 a 5",
  texto: "Texto livre",
  numero: "Número",
  moeda: "Valor em reais",
  percentual: "Percentual",
  escolha_unica: "Escolha única",
  escolha_multipla: "Escolha múltipla",
  sim_nao: "Sim / Não",
  sim_nao_explicar: "Sim / Não com explicação",
  lista: "Lista de itens",
  funnel: "Etapas do funil",
  jornada: "Etapas da jornada",
  ferramentas_area: "Ferramentas por área",
  mapeamento_areas: "Mapeamento de áreas",
};

/** Tipos cuja resposta é numérica e entra no cálculo da nota. */
export const TIPOS_PONTUAVEIS: DiagnosticoInputType[] = ["escala"];

const ALIASES: Record<string, string> = {
  likert: "escala",
  scale: "escala",
  text: "texto",
  number: "numero",
  currency: "moeda",
  percentage: "percentual",
  single_choice: "escolha_unica",
  choice: "escolha_unica",
  multiple_choice: "escolha_multipla",
  yes_no: "sim_nao",
  yes_no_explain: "sim_nao_explicar",
  list: "lista",
  journey_stages: "jornada",
  tools_by_area: "ferramentas_area",
  area_mapping: "mapeamento_areas",
};

/**
 * Traduz o `input_type` do banco para o `tipo` do componente.
 *
 * Cuidado: `QuestionCard` aceita os dois vocabulários em alguns casos
 * (`jornada`/`journey_stages`, `ferramentas_area`/`tools_by_area`,
 * `sim_nao_explicar`/`yes_no_explain`). Normalizamos para um só, para o builder
 * do admin não oferecer duas entradas que fazem a mesma coisa.
 */
export function mapInputType(dbType: string): TipoResposta {
  return (ALIASES[dbType] ?? dbType) as TipoResposta;
}

export interface PerguntaRow {
  id: string;
  text: string;
  description: string | null;
  input_type: string;
  config: Record<string, unknown> | null;
  is_required: boolean;
}

/** Adapta a linha do banco para o formato que o QuestionCard consome. */
export function toPergunta(row: PerguntaRow): Pergunta {
  const config = (row.config ?? {}) as Record<string, any>;
  return {
    id: row.id,
    texto: row.text,
    tipo: mapInputType(row.input_type),
    obrigatoria: row.is_required,
    ajuda: row.description || undefined,
    placeholder: config.placeholder,
    // Aceita chave em português e em inglês: o conteúdo cadastrado pelo builder
    // usa `opcoes`, mas material importado do Vanguard vem com `options`.
    opcoes: config.opcoes ?? config.options,
    sufixo: config.sufixo ?? config.suffix,
  };
}

/**
 * Nota bruta (1–5) de uma resposta, ou null quando a pergunta não pontua.
 *
 * É o que alimenta `raw_score` e, por consequência, a nota por bloco que a
 * devolutiva usa para priorizar as áreas de estudo.
 */
export function rawScoreDe(inputType: string, value: unknown): number | null {
  const tipo = mapInputType(inputType);
  if (!TIPOS_PONTUAVEIS.includes(tipo as DiagnosticoInputType)) return null;

  // Guarda antes do Number(): `Number(null)` e `Number("")` valem 0, que é
  // finito e seria arredondado para 1 pelo clamp — uma pergunta NÃO respondida
  // entraria na média do bloco como nota mínima, puxando o resultado do aluno
  // para baixo em silêncio.
  if (value === null || value === undefined || value === "") return null;

  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return null;
  return Math.min(5, Math.max(1, n));
}

/** true quando o valor conta como respondido (espelha o check da RPC). */
export function respondida(value: unknown): boolean {
  if (value === null || value === undefined) return false;
  if (typeof value === "string") return value.trim().length > 0;
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === "object") {
    // sim_nao_explicar: {yes, explanation}. Responder "não" é resposta válida,
    // então basta o campo booleano estar definido.
    const obj = value as Record<string, unknown>;
    if ("yes" in obj) return obj.yes !== null && obj.yes !== undefined;
    return Object.keys(obj).length > 0;
  }
  return true;
}
