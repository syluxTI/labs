/**
 * System prompts dos 5 agentes consultores do CORE — um por pilar.
 *
 * Cada constante é a íntegra do .md correspondente em `docs/core/consultores/`.
 * Os agentes pontuam SEU pilar com base em:
 *   - Princípio comum: dado > narrativa (em conflito, o dado manda).
 *   - Princípio comum: diferenciam percepção (entrevista) de evidência (documento).
 *   - Princípio comum: nomeiam inconsistências críticas.
 *
 * Quando os .md forem atualizados, regenere estes arquivos (TODO: script).
 */

import { AGENT_RECEITA_PROMPT } from "./receita";
import { AGENT_OPERACAO_PROMPT } from "./operacao";
import { AGENT_PESSOAS_PROMPT } from "./pessoas";
import { AGENT_GESTAO_PROMPT } from "./gestao";
import { AGENT_FINANCEIRO_PROMPT } from "./financeiro";
import type { SubcriterioPilar } from "@/lib/core-methodology";

export {
  AGENT_RECEITA_PROMPT,
  AGENT_OPERACAO_PROMPT,
  AGENT_PESSOAS_PROMPT,
  AGENT_GESTAO_PROMPT,
  AGENT_FINANCEIRO_PROMPT,
};

export const AGENT_PROMPT_BY_PILAR: Record<SubcriterioPilar, string> = {
  receita: AGENT_RECEITA_PROMPT,
  operacao: AGENT_OPERACAO_PROMPT,
  pessoas: AGENT_PESSOAS_PROMPT,
  gestao: AGENT_GESTAO_PROMPT,
  financeiro: AGENT_FINANCEIRO_PROMPT,
};
