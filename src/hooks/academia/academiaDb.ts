import { supabase } from "@/integrations/supabase/client";

/**
 * Ponto ÚNICO de acesso ao schema `academia`.
 *
 * Mesmo padrão que `useTrilhas.ts` usa para o schema `vanguard`, mas
 * centralizado: lá o `.schema('vanguard')` está espalhado por ~23 chamadas, o
 * que torna qualquer mudança de client um sed pelo arquivo inteiro. Aqui, migrar
 * para um `academia-client.ts` dedicado (com tipos gerados por
 * `supabase gen types --schema academia`) é trocar o corpo destas duas funções.
 *
 * O cast para `any` é necessário porque `src/integrations/supabase/types.ts` é
 * gerado só para o schema `public` — sem ele, `.schema('academia')` não
 * type-checka.
 */
export function academiaTable(name: string) {
  return (supabase as any).schema("academia").from(name);
}

/** RPCs do schema `academia` (progresso do aluno, reorder e exclusão do admin). */
export function academiaRpc(fn: string, args?: Record<string, unknown>) {
  return (supabase as any).schema("academia").rpc(fn, args ?? {});
}

/** Prefixo das query keys do React Query — isola o cache do das Trilhas Vanguard. */
export const ACADEMIA_KEY = "academia";
