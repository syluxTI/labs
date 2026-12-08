import { useMemo } from "react";
import { useActiveCycle } from "@/hooks/core/useCycles";
import { useArtifacts } from "@/hooks/core/useArtifacts";
import { useCoreMeetings } from "@/hooks/core/useCoreMeetings";
import { useLeaderContacts } from "@/hooks/core/useLeaderContacts";
import { useOnboardingDocuments } from "@/hooks/core/useOnboardingDocuments";
// Direto do módulo puro: os testes que mockam `useOnboardingDocuments` para
// injetar documentos não devem poder reescrever a regra junto.
import { tallyDocValidation } from "@/lib/core/doc-validation";
import { faseAlcancada } from "@/lib/core/journey";
import {
  FASES_ORDEM,
  type Fase,
} from "@/lib/core-methodology";
import {
  FASE_QUESTS,
  type FaseQuestDef,
  type QuestCriterion,
} from "@/data/core/fase-quests";
import {
  ALL_SLOT_IDS,
  type OnboardingDocumentSlotId,
} from "@/data/core/onboarding-documents";

export interface PhaseQuest extends FaseQuestDef {
  done: boolean;
  /**
   * Contador dinâmico exibido ao lado do rótulo:
   * - `entrevista_lideres`: líderes entrevistados / registrados;
   * - `required_docs`: slots resolvidos / total (BRL-341);
   * - `docs_validated`: slots com arquivo já validados pelo consultor / total.
   */
  progress?: { done: number; total: number };
}

export interface PhaseQuests {
  quests: Record<Fase, PhaseQuest[]>;
  isLoading: boolean;
}

/**
 * Estado de conclusão das quests de cada fase, derivado das mesmas fontes
 * que `core.fase_complete()` checa no DB (artifacts assinados, entrevista
 * do dono concluída, líderes cadastrados/pulados, documentos obrigatórios).
 *
 * Só a visão "o que falta" — o avanço de fase real é decidido por triggers
 * no DB; esta lista alimenta o popover de etapas no Mapa do CORE.
 */
export function usePhaseQuests(
  engagementId: string | undefined,
): PhaseQuests {
  const { data: cycle, isLoading: cycleLoading } = useActiveCycle(engagementId);
  const { data: artifacts, isLoading: artifactsLoading } = useArtifacts(
    cycle?.id,
  );
  const { data: meetings, isLoading: meetingsLoading } = useCoreMeetings(
    cycle?.id,
  );
  const { data: leaders, isLoading: leadersLoading } =
    useLeaderContacts(engagementId);
  const { data: docs, isLoading: docsLoading } =
    useOnboardingDocuments(engagementId);

  const isLoading =
    cycleLoading ||
    artifactsLoading ||
    meetingsLoading ||
    leadersLoading ||
    docsLoading;

  const quests = useMemo<Record<Fase, PhaseQuest[]>>(() => {
    // Artifact types já assinados.
    const signedTypes = new Set(
      (artifacts ?? [])
        .filter((a) => a.status === "signed")
        .map((a) => a.artifact_type),
    );

    // Entrevista do dono concluída (status='completed' ou extração pronta).
    const entrevistaDonoDone = (meetings ?? []).some(
      (m) =>
        m.kind === "entrevista_dono" &&
        (m.status === "completed" || m.extraction_status === "ready"),
    );

    // Líderes: ≥1 cadastrado OU cliente marcou que ainda não tem líder.
    const lideresDone =
      (leaders?.length ?? 0) > 0 || cycle?.lideres_skipped === true;

    // Entrevistas de líder: um líder conta como entrevistado quando existe uma
    // reunião `entrevista_lider` dele com extração da IA pronta (mesmo critério
    // do kanban de Imersão, `getLeaderStage`).
    const liderMeetings = (meetings ?? []).filter(
      (m) => m.kind === "entrevista_lider",
    );
    const activeLeaders = leaders ?? []; // hook já filtra removed_at IS NULL
    const totalLeaders = activeLeaders.length;
    const interviewedLeaders = activeLeaders.filter((l) =>
      liderMeetings.some(
        (m) =>
          m.leader_contact_id === l.id && m.extraction_status === "ready",
      ),
    ).length;
    // Concluído: cliente sem líderes (skipped) não fica travado; senão, todos
    // os líderes registrados precisam ter feito a entrevista. Display-only —
    // não influencia o avanço de fase (decidido pelo DB).
    const entrevistaLideresDone =
      cycle?.lideres_skipped === true ||
      (totalLeaders > 0 && interviewedLeaders === totalLeaders);

    // Documentos obrigatórios: todos os ALL_SLOT_IDS resolvidos. Qualquer
    // linha resolve o slot — inclusive a reprovada, porque reprovar é avaliar
    // e o cliente não precisa reenviar. O marker "não possui" (BRL-314) também
    // conta: a declaração resolve o slot tanto quanto o arquivo. Mesma regra em
    // core-confirm-imersao-docs.
    const filledRequiredSlots = new Set<OnboardingDocumentSlotId>();
    for (const doc of docs ?? []) {
      if (ALL_SLOT_IDS.includes(doc.slot as OnboardingDocumentSlotId)) {
        filledRequiredSlots.add(doc.slot as OnboardingDocumentSlotId);
      }
    }
    const docsDone = filledRequiredSlots.size >= ALL_SLOT_IDS.length;

    // Validação do consultor: todo arquivo precisa estar avaliado (aprovado
    // OU reprovado). Regra única em `tallyDocValidation`, espelhada no critério
    // `v_docs_validated` de core.fase_complete e na edge function.
    const tally = tallyDocValidation(docs ?? []);
    const fileSlotCount = tally.total;
    const validatedSlotCount = tally.resolved;
    // Duas partes, como no gate (20260729140000): todo arquivo avaliado E o
    // consultor tendo clicado "concluir validação". Sem o sign-off explícito a
    // etapa fica pendente mesmo com tudo avaliado — é ele que fecha a fase.
    const docsValidated =
      tally.pendingSlots.length === 0 && !!cycle?.imersao_docs_validated_at;

    // Gate da Execução (20261009120000): a conclusão do consultor. Ciclo que
    // chegou à Consolidação antes do gate existir não tem a data — conta feito.
    const execucaoConcluida =
      !!cycle?.execucao_concluida_at ||
      faseAlcancada((cycle?.current_fase as Fase | undefined) ?? null, "consolidacao");

    const isDone = (criterion: QuestCriterion): boolean => {
      switch (criterion.type) {
        case "artifact_signed":
          return signedTypes.has(criterion.artifact_type);
        case "entrevista_dono":
          return entrevistaDonoDone;
        case "lideres":
          return lideresDone;
        case "entrevista_lideres":
          return entrevistaLideresDone;
        case "required_docs":
          return docsDone;
        case "docs_validated":
          return docsValidated;
        case "execucao_concluida":
          return execucaoConcluida;
        default:
          return false;
      }
    };

    /** Contador exibido ao lado do rótulo; `{}` quando a quest não tem um. */
    const progressFor = (
      criterion: QuestCriterion,
    ): Pick<PhaseQuest, "progress"> | Record<string, never> => {
      switch (criterion.type) {
        case "entrevista_lideres":
          return totalLeaders > 0
            ? { progress: { done: interviewedLeaders, total: totalLeaders } }
            : {};
        // BRL-341: quantos documentos obrigatórios o cliente já resolveu —
        // mesmo denominador que decide `docsDone`, para o contador nunca
        // divergir do check da etapa.
        case "required_docs":
          return {
            progress: {
              done: filledRequiredSlots.size,
              total: ALL_SLOT_IDS.length,
            },
          };
        // Quantos slots com arquivo o consultor já validou. Só exibe o
        // contador quando há arquivos pra validar (senão fica "0/0").
        case "docs_validated":
          return fileSlotCount > 0
            ? { progress: { done: validatedSlotCount, total: fileSlotCount } }
            : {};
        default:
          return {};
      }
    };

    return FASES_ORDEM.reduce(
      (acc, fase) => {
        acc[fase] = FASE_QUESTS[fase].map((q) => {
          const withProgress = progressFor(q.criterion);
          return {
            ...q,
            done: isDone(q.criterion),
            ...withProgress,
          };
        });
        return acc;
      },
      {} as Record<Fase, PhaseQuest[]>,
    );
  }, [
    artifacts,
    meetings,
    leaders,
    docs,
    cycle?.lideres_skipped,
    cycle?.imersao_docs_validated_at,
    cycle?.execucao_concluida_at,
    cycle?.current_fase,
  ]);

  return { quests, isLoading };
}
