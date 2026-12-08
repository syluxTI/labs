/**
 * Resolve o consultor vinculado a um ciclo do CORE pra alimentar o filtro
 * de Google Calendar no booking (`cs-pool.ts` → `cycleConsultantId`).
 *
 * Os helpers de disponibilidade (`fetchHostSlots`, `validateHostSlot`,
 * `pickNextCSForSlot`) tratam `null`/`undefined` como "não filtra o
 * consultor" — exatamente o comportamento antigo. Por isso essas funções
 * NUNCA lançam: erro de query ou ciclo sem consultor degrada pra `null`,
 * mantendo o booking funcional (só sem o filtro extra).
 */
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";

/** Resolve `core.cycles.consultant_user_id` a partir do id do ciclo. */
export async function resolveCycleConsultantId(
  admin: SupabaseClient,
  cycleId: string | null | undefined,
): Promise<string | null> {
  if (!cycleId) return null;
  try {
    const { data, error } = await admin
      .schema("core")
      .from("cycles")
      .select("consultant_user_id")
      .eq("id", cycleId)
      .maybeSingle();
    if (error) return null;
    return (data?.consultant_user_id as string | null) ?? null;
  } catch (_e) {
    return null;
  }
}

/**
 * Resolve o consultor do ciclo ATIVO de um engagement. Usado nos fluxos
 * que só têm `engagement_id` em mãos (entrevista do dono / availability
 * STRICT), espelhando a query de ciclo ativo de `core-book-dono-interview`.
 */
export async function resolveActiveCycleConsultantIdByEngagement(
  admin: SupabaseClient,
  engagementId: string | null | undefined,
): Promise<string | null> {
  if (!engagementId) return null;
  try {
    const { data, error } = await admin
      .schema("core")
      .from("cycles")
      .select("consultant_user_id")
      .eq("engagement_id", engagementId)
      .eq("status", "active")
      .maybeSingle();
    if (error) return null;
    return (data?.consultant_user_id as string | null) ?? null;
  } catch (_e) {
    return null;
  }
}

/**
 * Resolve o CS responsável pelo cliente (`core.engagements.cs_user_id`) — o
 * host das entrevistas de líder. Diferente do consultor do ciclo (campo
 * legado): o CS é escolhido no popup de liberação do CORE e é quem conduz
 * as entrevistas de líder na agenda própria.
 *
 * Retorna `null` quando o engagement não tem CS atribuído ou em erro de
 * query — o caller decide como tratar (booking recusa, availability some).
 */
export async function resolveEngagementCsUserId(
  admin: SupabaseClient,
  engagementId: string | null | undefined,
): Promise<string | null> {
  if (!engagementId) return null;
  try {
    const { data, error } = await admin
      .schema("core")
      .from("engagements")
      .select("cs_user_id")
      .eq("id", engagementId)
      .maybeSingle();
    if (error) return null;
    return (data?.cs_user_id as string | null) ?? null;
  } catch (_e) {
    return null;
  }
}
