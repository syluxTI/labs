/**
 * Regra de estilo da BRL Labs para texto produzido por IA: nunca travessão.
 *
 * Espelho de `supabase/functions/_shared/estilo-ia.ts` para os prompts que o
 * aluno copia e cola no ChatGPT/Claude (Biblioteca de Prompts, blocos
 * `type: 'prompt'` do curso, prompts das atividades). O texto da regra é o
 * mesmo do backend; mantenha os dois iguais.
 */
export const REGRA_SEM_TRAVESSAO =
  'REGRA DE ESTILO OBRIGATÓRIA: nunca use travessão ("—", em dash) nem meia-risca ("–", en dash) em NENHUM texto que você produzir: nem em títulos, listas, tabelas, campos de JSON ou exemplos. Para separar ou enfatizar ideias use vírgula, ponto, dois-pontos ou parênteses. Para intervalos use "a" (ex.: "10 a 20", "9h a 18h"). Para pausas em diálogo use vírgula ou ponto. Texto com travessão será rejeitado.';

/** Anexa a regra ao final de um prompt. Idempotente. */
export function comRegrasDeEstilo(prompt: string): string {
  const base = (prompt ?? '').trimEnd();
  if (base.includes(REGRA_SEM_TRAVESSAO)) return base;
  return base ? `${base}\n\n${REGRA_SEM_TRAVESSAO}` : REGRA_SEM_TRAVESSAO;
}
