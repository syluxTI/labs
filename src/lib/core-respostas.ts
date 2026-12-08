/**
 * Helpers pra renderizar Q&A das entrevistas do CORE organizadas por setor.
 *
 * O JSONB `core.meetings.extraction` guarda só { blocks: { [block_id]:
 * { answers: { [q_id]: string } } } }. O texto das perguntas vem dos
 * roteiros (`ENTREVISTA_DONO_ROTEIRO`, `ENTREVISTA_LIDER_ROTEIRO`).
 *
 * Esses helpers pivotam o shape "by meeting" pra "by pilar", agrupando
 * blocos de TODAS as entrevistas (dono + líderes) em 6 tabs visuais:
 * 5 pilares + "geral" pros 4 blocos investigation do dono que não
 * pertencem a um pilar específico.
 */
import type { InterviewBlock } from "@/data/core/entrevista-dono-roteiro";
import { ENTREVISTA_DONO_ROTEIRO } from "@/data/core/entrevista-dono-roteiro";
import { ENTREVISTA_LIDER_ROTEIRO } from "@/data/core/entrevista-lider-roteiro";
import { filterBlocksForCargo } from "@/lib/core-extraction-schema";
import type { LeaderCargo } from "@/lib/core-methodology";

export type PilarTab =
  | "gestao"
  | "pessoas"
  | "operacao"
  | "receita"
  | "financeiro"
  | "geral";

export interface PilarTabMeta {
  id: PilarTab;
  label: string;
}

export const PILAR_TABS: readonly PilarTabMeta[] = [
  { id: "gestao", label: "Gestão" },
  { id: "pessoas", label: "Pessoas" },
  { id: "operacao", label: "Operação" },
  { id: "receita", label: "Receita" },
  { id: "financeiro", label: "Financeiro" },
  { id: "geral", label: "Geral" },
] as const;

/** Forma reduzida de meeting usada nos helpers e components — qualquer
 * hook que produza meetings (useCoreEmpresa, useCoreClienteDetalhe) é
 * compatível desde que os campos abaixo estejam presentes. */
export interface MeetingForRespostas {
  id: string;
  kind: string;
  extraction_status: string | null;
  extraction: unknown;
  session_date: string;
  participant_user_id?: string | null;
  leader_contact_id?: string | null;
}

export interface BlockEntry {
  meeting: MeetingForRespostas;
  block: InterviewBlock;
  answers: Record<string, string | undefined>;
  notes?: string;
  inconsistencies?: string[];
  /** Cargo do líder, quando aplicável. Pode ser null em entrevista_dono. */
  cargo: LeaderCargo | null;
}

/** Resolve o pilar de UM bloco: o `block.pilar` (quando setado) ou
 * "geral" como fallback (caso dos blocos investigation do dono). */
function tabOfBlock(block: InterviewBlock): PilarTab {
  if (block.pilar) return block.pilar as PilarTab;
  return "geral";
}

/** Para cada meeting com extraction ready, expande os blocos do roteiro
 * em N entries (1 por bloco) e categoriza por PilarTab. Retorna um map
 * { pilar → BlockEntry[] }. Líderes têm os blocos filtrados pelo cargo. */
export function groupBlocksByPilar(
  meetings: MeetingForRespostas[],
  leaderContactCargoById?: Map<string, LeaderCargo | null>,
): Record<PilarTab, BlockEntry[]> {
  const out: Record<PilarTab, BlockEntry[]> = {
    gestao: [],
    pessoas: [],
    operacao: [],
    receita: [],
    financeiro: [],
    geral: [],
  };

  const ready = meetings.filter(
    (m) =>
      m.extraction_status === "ready" &&
      (m.kind === "entrevista_dono" || m.kind === "entrevista_lider") &&
      m.extraction != null,
  );

  for (const m of ready) {
    const isLider = m.kind === "entrevista_lider";
    const cargo: LeaderCargo | null =
      (isLider && m.leader_contact_id
        ? leaderContactCargoById?.get(m.leader_contact_id) ?? null
        : null);

    const roteiroBlocks = isLider
      ? ENTREVISTA_LIDER_ROTEIRO
      : ENTREVISTA_DONO_ROTEIRO;
    const blocks = isLider
      ? filterBlocksForCargo(roteiroBlocks, cargo ?? undefined)
      : roteiroBlocks;

    const extraction = m.extraction as {
      blocks?: Record<
        string,
        {
          answers?: Record<string, string | undefined>;
          notes?: string;
          inconsistencies?: string[];
        }
      >;
    } | null;

    for (const block of blocks) {
      const blockData = extraction?.blocks?.[block.id];
      const answers = blockData?.answers ?? {};
      const entry: BlockEntry = {
        meeting: m,
        block,
        answers,
        notes: blockData?.notes,
        inconsistencies: blockData?.inconsistencies,
        cargo,
      };
      out[tabOfBlock(block)].push(entry);
    }
  }

  // Ordena entries: mais recentes primeiro (por session_date desc),
  // dentro do mesmo meeting mantém ordem do roteiro (block.number asc).
  for (const tab of Object.keys(out) as PilarTab[]) {
    out[tab].sort((a, b) => {
      if (a.meeting.id === b.meeting.id) {
        return a.block.number - b.block.number;
      }
      return a.meeting.session_date < b.meeting.session_date ? 1 : -1;
    });
  }

  return out;
}

/** Conta quantas perguntas têm resposta não-vazia em cada tab. Útil
 * pra badge no TabsTrigger. */
export function countAnsweredByPilar(
  byPilar: Record<PilarTab, BlockEntry[]>,
): Record<PilarTab, number> {
  const out: Record<PilarTab, number> = {
    gestao: 0,
    pessoas: 0,
    operacao: 0,
    receita: 0,
    financeiro: 0,
    geral: 0,
  };
  for (const tab of Object.keys(byPilar) as PilarTab[]) {
    let count = 0;
    for (const entry of byPilar[tab]) {
      for (const q of entry.block.questions) {
        const a = entry.answers[q.id];
        if (typeof a === "string" && a.trim().length > 0) count++;
      }
    }
    out[tab] = count;
  }
  return out;
}
