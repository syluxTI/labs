import { miniQuizPilares } from "@/data/mini-quiz-perguntas";

/**
 * Traduz o mini quiz do Vanguard (`/mapa-aceleracao-de-receita`) para o
 * diagnóstico da Academia.
 *
 * As duas coisas já falam a mesma língua, e isso é o que torna a importação
 * honesta em vez de gambiarra: o mini quiz é uma afirmação por vez, respondida
 * numa escala de concordância; o diagnóstico da Academia tem o `input_type`
 * `escala` — "Escala 1 a 5" em `diagnostico-input.ts`. Nada precisa ser
 * convertido ou aproximado.
 *
 * O que muda é o CONTEXTO: no site é isca de lead, com radar e PDF no fim;
 * aqui é a etapa 2 da jornada do aluno, e a nota de cada bloco alimenta a
 * devolutiva com o professor. Mesmas perguntas, destinos diferentes.
 *
 * Fica separado do script que escreve no banco para poder ser testado: contagem
 * e unicidade de slug são o tipo de coisa que só aparece depois do INSERT.
 */

export interface BlocoImportado {
  title: string;
  slug: string;
  description: string | null;
  icon: string | null;
  order_index: number;
  perguntas: { text: string; input_type: "escala"; order_index: number }[];
}

export function montarBlocosDoMiniQuiz(): BlocoImportado[] {
  return miniQuizPilares.map((pilar, i) => ({
    title: pilar.nome,
    // `slug` é UNIQUE na tabela — é ele que torna a importação idempotente e
    // impede que rodar duas vezes duplique os blocos.
    slug: `mini-quiz-${pilar.id}`,
    description: pilar.descricao || null,
    // Nome do ícone do Lucide, como no mini quiz. Guardar o nome (e não um
    // componente) é o que permite o banco descrever o bloco sem depender de
    // build do front.
    icon: pilar.icon || null,
    order_index: i,
    perguntas: pilar.perguntas.map((p, j) => ({
      text: p.texto,
      input_type: "escala" as const,
      order_index: j,
    })),
  }));
}
