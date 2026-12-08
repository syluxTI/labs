/**
 * Agent system prompts + subcritério canon for the CORE diagnostic
 * pipeline. Source of truth lives in:
 *   - docs/core/consultores/*.md (the prompts)
 *   - src/lib/core-methodology.ts (the canon + agent status flags)
 *
 * Deno can't import from src/, so we duplicate the constants here. When
 * either side changes, mirror the change. No automated sync yet.
 */

import { AGENT_RECEITA_PROMPT } from "./receita.ts";
import { AGENT_OPERACAO_PROMPT } from "./operacao.ts";
import { AGENT_PESSOAS_PROMPT } from "./pessoas.ts";
import { AGENT_GESTAO_PROMPT } from "./gestao.ts";
import { AGENT_FINANCEIRO_PROMPT } from "./financeiro.ts";

export type SubcriterioPilar = "receita" | "operacao" | "pessoas" | "gestao" | "financeiro";

export const SUBCRITERIOS_BY_PILAR: Record<SubcriterioPilar, readonly string[]> = {
  receita: ["previsibilidade", "conversao", "canal", "ticket", "expansao"],
  operacao: ["padronizacao", "eficiencia", "qualidade", "capacidade", "gargalos"],
  pessoas: ["lideranca", "clareza", "cultura", "produtividade", "retencao"],
  gestao: ["kpis", "rotina", "decisao", "accountability", "estrategia"],
  financeiro: ["margem", "caixa", "precificacao", "separacao", "leitura"],
};

export const AGENT_PROMPT_BY_PILAR: Record<SubcriterioPilar, string> = {
  receita: AGENT_RECEITA_PROMPT,
  operacao: AGENT_OPERACAO_PROMPT,
  pessoas: AGENT_PESSOAS_PROMPT,
  gestao: AGENT_GESTAO_PROMPT,
  financeiro: AGENT_FINANCEIRO_PROMPT,
};

/** Agent activation flag. Receita foi ativado após a cobertura completa dos
 * 5 subcritérios (incl. Expansão). Mirrors AGENT_STATUS in src/lib/core-methodology.ts. */
export const AGENT_STATUS: Record<SubcriterioPilar, "active" | "paused"> = {
  receita: "active",
  operacao: "active",
  pessoas: "active",
  gestao: "active",
  financeiro: "active",
};

/**
 * Escopo do pilar Receita para os prompts de ANÁLISE (diagnóstico, sinais,
 * justificativa, matrizes da Imersão). O agente de scoring já carrega isso no
 * próprio prompt (receita.ts); as análises narrativas vinham sem a definição
 * e reduziam Receita a "comercial/funil" — Marketing sumia do documento
 * mesmo com evidência nas entrevistas.
 */
/**
 * Tom canônico do diagnóstico CORE — definido pela BRL, aplicado em TODOS os
 * prompts da cadeia (relatório, sinais, justificativas, matrizes da Imersão).
 * Texto do cliente, quase verbatim (travessões viram pontuação porque a
 * saída proíbe travessão e o prompt não deve modelá-lo).
 */
export const CORE_TOM_DIAGNOSTICO =
  "TOM DO DIAGNÓSTICO CORE: clínico, direto e decisório. Lê o negócio como sistema. Nomeia problemas sem suavizar. Distingue sintoma de causa raiz. Cruza dados antes de concluir. Termina sempre em decisão, onde atuar e por quê, não em lista de observações. Adulto no trato: sem motivação, sem condescendência, sem genérico.";

export const RECEITA_ESCOPO_NOTA =
  "RECEITA cobre a CADEIA COMPLETA de receita: como a empresa atrai, qualifica, converte e expande. Marketing e Comercial são subfrentes de um MESMO sistema. Marketing é dono de Atração e Qualificação (canais, volume e origem de leads, custo por lead, funil de marketing topo/meio/fundo); Comercial é dono de Conversão e parte da Expansão (funil de vendas, follow-up, fechamento, ticket, recorrência). Analise as duas subfrentes como partes de uma cadeia integrada, nunca uma só; a interface entre elas, o critério de passagem do lead de marketing para vendas, é onde a maioria das empresas perde receita sem saber. Taxa de conversão baixa pode ser problema de Comercial (processo) ou de Marketing (lead desqualificado): não assuma, cruze os dados. Quando a evidência de marketing for rasa, isso É um achado: nomeie o ponto cego (leads sem origem rastreada, aquisição sem custo conhecido) em vez de reduzir Receita a comercial.";
