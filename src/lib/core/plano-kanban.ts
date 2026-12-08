/**
 * Plano de 16 Semanas → cards do Kanban da Execução Guiada.
 *
 * Cada ação do plano aprovado (artifact `plano_16_semanas`, shape
 * PlanContent: weeks[].actions[]{id,text,owner,done}) vira uma linha de
 * `core.plan_action_progress`. O vínculo estável é `action_key` = id da
 * ação no plano, o que torna o re-sync idempotente: replanejar atualiza
 * texto/semana/dono do card existente sem tocar no progresso já feito.
 *
 * `owner` no plano é um user_id (contrato do seed da Arquitetura); o Kanban
 * grava `owner_name` legível, então a tradução id→nome entra por parâmetro
 * (participantes do engagement). Sem match, o card fica sem dono nomeado.
 */

export interface PlanoSemana {
  week: number;
  actions: Array<{ id: string; text: string; owner: string; done?: boolean }>;
}

export interface PlanoKanbanRow {
  cycle_id: string;
  pilar: string;
  action_key: string;
  week_number: number;
  title: string;
  owner_name: string | null;
  status: "pending";
}

export function planoParaKanban(
  weeks: PlanoSemana[] | undefined | null,
  opts: {
    cycleId: string;
    pilar: string;
    /** user_id → nome legível (participantes ativos do engagement). */
    nomesPorId: Map<string, string>;
  },
): PlanoKanbanRow[] {
  const rows: PlanoKanbanRow[] = [];
  for (const week of weeks ?? []) {
    for (const action of week.actions ?? []) {
      const title = (action.text ?? "").trim();
      if (!title || !action.id) continue;
      rows.push({
        cycle_id: opts.cycleId,
        pilar: opts.pilar,
        action_key: action.id,
        week_number: week.week,
        title,
        owner_name: opts.nomesPorId.get(action.owner) ?? null,
        status: "pending",
      });
    }
  }
  return rows;
}

/**
 * Separa o sync em inserções e atualizações a partir das chaves que já
 * existem no quadro: novas ações entram com status "pending"; as existentes
 * só atualizam texto/semana/dono, preservando status e evidências.
 */
export function separarSync(
  rows: PlanoKanbanRow[],
  chavesExistentes: Set<string>,
): { inserir: PlanoKanbanRow[]; atualizar: PlanoKanbanRow[] } {
  const inserir: PlanoKanbanRow[] = [];
  const atualizar: PlanoKanbanRow[] = [];
  for (const r of rows) {
    (chavesExistentes.has(`${r.pilar}:${r.action_key}`) ? atualizar : inserir).push(r);
  }
  return { inserir, atualizar };
}
