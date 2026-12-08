/**
 * Espelho, no frontend, do `supabase/functions/_shared/course-sync-targets.ts`.
 *
 * A edge function decide sozinha em que schema/tabela gravar a partir do
 * `?target=`; o frontend precisa saber o mesmo só para uma coisa: LER e GRAVAR
 * `panda_folder_id` na tela de mapear pastas, que fala com o PostgREST direto e
 * não passa pela function.
 *
 * As duas listas têm que andar juntas. Acrescentar um produto aqui sem
 * acrescentar lá (ou vice-versa) falha de formas diferentes: só aqui, o
 * mapeamento salva e a sincronização responde `target inválido`; só lá, a tela
 * de pastas não abre.
 */

export type SyncTargetKey = "vanguard" | "academia";

export interface SyncTargetFront {
  schema: string;
  /** Tabela de módulos. */
  modulos: string;
  /** Coluna de ordenação da lista de módulos. */
  ordem: string;
  /**
   * A tabela arquiva em vez de apagar (`deleted_at`). Módulo arquivado não pode
   * aparecer no mapeamento de pastas: mapeá-lo faria o sync do Panda despejar
   * vídeos num módulo que ninguém vê.
   */
  softDelete: boolean;
  /** Chaves do React Query a invalidar depois de gravar. */
  invalidar: string[];
  rotulo: string;
}

export const SYNC_TARGETS_FRONT: Record<SyncTargetKey, SyncTargetFront> = {
  vanguard: {
    schema: "vanguard",
    modulos: "trilha_modulos",
    ordem: "sort_order",
    softDelete: false,
    invalidar: ["admin-trilha-modulos-folders", "trilha-modulos"],
    rotulo: "Trilhas Vanguard",
  },
  academia: {
    schema: "academia",
    modulos: "modulos",
    ordem: "sort_order",
    softDelete: true,
    invalidar: ["admin-academia-modulos-folders", "academia"],
    rotulo: "Academia Empresarial do Gestor",
  },
};
