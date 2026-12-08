/**
 * Devolutiva do CORE (apresentação do Diagnóstico) — regras compartilhadas
 * entre `core-get-cs-availability` e `core-book-devolutiva`.
 *
 * Duas coisas moram aqui porque as DUAS functions precisam concordar: quem
 * pode apresentar, e quando o cliente pode agendar. Se a availability e o
 * booking divergirem, o cliente vê um horário e leva um 403 ao confirmar.
 *
 * O gate é reavaliado no servidor mesmo já existindo no front
 * (`src/lib/core/devolutiva-gate.ts`): a tela é UX, o servidor é a regra —
 * mesma divisão do lead time de 24h.
 */
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";

export type DevolutivaBlockReason =
  | "imersao_incompleta"
  | "lideres_pendentes";

/**
 * Quantas consultoras ativas existem na lista do Diagnóstico
 * (`core.diagnostico_pool`).
 *
 * Serve só para distinguir dois 409 que o cliente lê de forma muito
 * diferente: "ninguém foi cadastrado ainda para apresentar" (problema nosso,
 * fale com o CS) e "esse horário acabou de ser tomado" (escolha outro). Sem
 * isso, uma lista vazia apareceria como agenda lotada para sempre.
 *
 * Conta só as ativas; is_active_core e Google Calendar são checados pela RPC
 * de disponibilidade, então uma anfitriã cadastrada mas sem agenda conectada
 * ainda cai no segundo caso — e aí o log `devolutiva_no_host_for_slot` é a
 * pista.
 */
export async function countDiagnosticoHosts(
  admin: SupabaseClient,
): Promise<number> {
  const { count, error } = await admin
    .schema("core")
    .from("diagnostico_pool")
    .select("user_id", { count: "exact", head: true })
    .eq("active", true);
  if (error) throw error;
  return count ?? 0;
}

export interface DevolutivaGateFacts {
  currentFase: string | null;
  imersaoDocsValidatedAt: string | null;
  lideresSkipped: boolean | null;
}

/**
 * Reúne os fatos do ciclo e avalia o gate. Espelha, condição a condição,
 * `canScheduleDevolutiva` do front — inclusive a ordem das razões.
 */
export async function evaluateDevolutivaGate(
  admin: SupabaseClient,
  cycleId: string,
  engagementId: string,
): Promise<{
  allowed: boolean;
  reason: DevolutivaBlockReason | null;
  /**
   * Âncora da carência, devolvida junto para o chamador validar a DATA
   * escolhida sem reler o ciclo. `null` quando a Imersão não fechou — aí o
   * gate já barrou por `imersao_incompleta`.
   */
  imersaoDocsValidatedAt: string | null;
}> {
  const { data: cycleRow } = await admin
    .schema("core")
    .from("cycles")
    .select("current_fase, imersao_docs_validated_at, lideres_skipped")
    .eq("id", cycleId)
    .maybeSingle();
  const cycle = (cycleRow ?? null) as
    | {
      current_fase: string | null;
      imersao_docs_validated_at: string | null;
      lideres_skipped: boolean | null;
    }
    | null;

  const anchor = cycle?.imersao_docs_validated_at ?? null;

  // Âncora ausente conta como Imersão não concluída: reabrir ou mover um
  // documento zera `imersao_docs_validated_at` sem mexer em `current_fase`,
  // então `fase=diagnostico` sem sign-off é alcançável. Espelha a mesma
  // guarda do front — se divergirem, a tela oferece horário e o booking
  // recusa todos.
  if (
    !cycle || !cycle.current_fase || cycle.current_fase === "imersao" || !anchor
  ) {
    return {
      allowed: false,
      reason: "imersao_incompleta",
      imersaoDocsValidatedAt: anchor,
    };
  }

  if (cycle.lideres_skipped !== true) {
    const [{ data: leaders }, { data: meetings }] = await Promise.all([
      admin
        .schema("core")
        .from("leader_contacts")
        .select("id")
        .eq("engagement_id", engagementId)
        .is("removed_at", null),
      admin
        .schema("core")
        .from("meetings")
        .select("leader_contact_id, extraction_status")
        .eq("cycle_id", cycleId)
        .eq("kind", "entrevista_lider"),
    ]);

    const ready = new Set(
      ((meetings ?? []) as Array<{
        leader_contact_id: string | null;
        extraction_status: string | null;
      }>)
        .filter((m) => m.extraction_status === "ready" && m.leader_contact_id)
        .map((m) => m.leader_contact_id as string),
    );
    const registered = ((leaders ?? []) as Array<{ id: string }>).map((l) => l.id);

    // Zero líderes SEM `lideres_skipped` não passa: o cliente não declarou
    // nada, e "todos entrevistados" seria verdade por vacuidade.
    const todosEntrevistados =
      registered.length > 0 && registered.every((id) => ready.has(id));
    if (!todosEntrevistados) {
      return {
        allowed: false,
        reason: "lideres_pendentes",
        imersaoDocsValidatedAt: anchor,
      };
    }
  }

  // A carência NÃO barra aqui: ela é checada contra a data escolhida, em
  // `isDevolutivaDateAllowed`, por quem for gravar a reunião.
  return { allowed: true, reason: null, imersaoDocsValidatedAt: anchor };
}

export const DEVOLUTIVA_BLOCK_MESSAGES: Record<DevolutivaBlockReason, string> = {
  imersao_incompleta:
    "A Imersão ainda não foi concluída. A apresentação do Diagnóstico é liberada depois que o consultor finaliza a validação dos documentos.",
  lideres_pendentes:
    "Ainda há entrevistas de líderes pendentes. Assim que todas forem realizadas, a apresentação do Diagnóstico é liberada.",
};
