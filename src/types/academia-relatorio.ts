import { z } from "zod";

/**
 * O relatório do diagnóstico da Academia — cinco seções, e só.
 *
 * É o irmão enxuto do relatório do Vanguard (`src/types/devolutiva.ts`, 13
 * seções). O corte não é preguiça: as que ficaram de fora não têm matéria-prima
 * aqui. Visão 360 compara respostas de várias pessoas da empresa; contradições
 * cruzam perguntas que se checam entre si; análise de GAP confronta o que o
 * dono acha com o que o time responde. Na Academia é UMA pessoa marcando 50
 * afirmações numa escala — inventar essas seções seria escrever análise sobre
 * dado que não existe.
 *
 * O que sobra é o que o dado sustenta: onde a empresa está, o que está mais
 * frágil, e o que fazer a seguir.
 *
 * NOME: relatório, não "devolutiva". Neste produto devolutiva é a REUNIÃO com o
 * professor. O relatório é o que ela discute.
 */

/** Faixas de maturidade. Menos granular que a do Vanguard, pela mesma razão. */
export const NIVEIS_MATURIDADE = ["critico", "fragil", "em_desenvolvimento", "estruturado"] as const;
export type NivelMaturidade = (typeof NIVEIS_MATURIDADE)[number];

export const NIVEL_LABELS: Record<NivelMaturidade, string> = {
  critico: "Crítico",
  fragil: "Frágil",
  em_desenvolvimento: "Em desenvolvimento",
  estruturado: "Estruturado",
};

/**
 * Nota (1 a 5) → faixa.
 *
 * Vive aqui, e não no prompt, porque classificação de nota é conta: deixar a IA
 * decidir a faixa abriria espaço para o mesmo 2,4 sair "frágil" num relatório e
 * "crítico" no outro, e o aluno que comparasse com um colega veria incoerência.
 */
export function nivelDaNota(nota: number): NivelMaturidade {
  if (nota < 2) return "critico";
  if (nota < 3) return "fragil";
  if (nota < 4) return "em_desenvolvimento";
  return "estruturado";
}

const pilar = z.object({
  nome: z.string().min(1),
  nota: z.number().min(0).max(5),
  nivel: z.enum(NIVEIS_MATURIDADE),
  /** Uma frase sobre o que essa nota significa no dia a dia da empresa. */
  leitura: z.string().min(1),
});

const pontoCritico = z.object({
  titulo: z.string().min(1),
  descricao: z.string().min(1),
  /** O que fazer — sem isso o ponto crítico vira só um diagnóstico de culpa. */
  recomendacao: z.string().min(1),
  pilar: z.string().min(1),
});

export const relatorioAcademiaSchema = z.object({
  capa: z.object({
    empresa: z.string().min(1),
    aluno: z.string().min(1),
    data: z.string().min(1),
    nota_geral: z.number().min(0).max(5),
    nivel_geral: z.enum(NIVEIS_MATURIDADE),
  }),
  resumo_executivo: z.object({
    titulo: z.string().min(1),
    texto: z.string().min(1),
    /** Três, para caber numa página e forçar escolha. */
    pontos_chave: z.array(z.string().min(1)).min(1).max(5),
  }),
  ranking_pilares: z.object({
    titulo: z.string().min(1),
    /** Do mais frágil para o mais estruturado — a ordem é a mensagem. */
    pilares: z.array(pilar).min(1),
    insight: z.string().min(1),
  }),
  pontos_criticos: z.object({
    titulo: z.string().min(1),
    pontos: z.array(pontoCritico).min(1).max(5),
  }),
  proximos_passos: z.object({
    titulo: z.string().min(1),
    texto: z.string().min(1),
    passos: z.array(z.string().min(1)).min(1).max(5),
  }),
});

export type RelatorioAcademia = z.infer<typeof relatorioAcademiaSchema>;

export interface ResultadoValidacao {
  ok: boolean;
  /** Preenchido quando `ok` — é o relatório já com os tipos garantidos. */
  relatorio?: RelatorioAcademia;
  /** Preenchido quando não. Nomeia o campo, para o erro ser acionável. */
  erro?: string;
}

/**
 * Valida o que veio da IA (ou do editor do professor).
 *
 * Devolve erro em vez de lançar: quem chama decide se mostra "falhou" na fila
 * de revisão ou barra o salvamento — nenhum dos dois merece derrubar a tela.
 *
 * O retorno é UM objeto com campos opcionais, e não uma união discriminada,
 * porque este projeto roda com `strictNullChecks: false`: sem ele o TypeScript
 * não estreita `{ok:true}|{ok:false}` e acusa erro em quem lê `.erro` depois de
 * checar `!ok`.
 */
export function validarRelatorio(bruto: unknown): ResultadoValidacao {
  const r = relatorioAcademiaSchema.safeParse(bruto);
  if (r.success) return { ok: true, relatorio: r.data };
  const primeiro = r.error.issues[0];
  return {
    ok: false,
    erro: `${primeiro.path.join(".") || "relatório"}: ${primeiro.message}`,
  };
}
