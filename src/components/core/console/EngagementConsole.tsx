import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { CheckCircle2, Lock } from "lucide-react";

import { DOC_FOCUS_PARAMS } from "@/lib/core/doc-focus-link";

import { Skeleton } from "@/components/ui/skeleton";
import { useAuthContext } from "@/contexts/AuthContext";
import { useActiveCycle } from "@/hooks/core/useCycles";
import { useEngagement } from "@/hooks/core/useEngagements";
import { useCoreJourneyProgress } from "@/hooks/core/useCoreJourneyProgress";
import { useParticipants } from "@/hooks/core/useParticipants";
import { Chip } from "@/components/core/ui/dense";
import { CoreEmptyState } from "@/components/core/ui/CorePanel";
import { ConsoleFaseControls } from "./ConsoleFaseControls";
import { ConsolePhasePanel } from "./ConsolePhasePanel";
import { ConsoleProximoPasso } from "./ConsoleProximoPasso";
import { useProximoPasso } from "@/hooks/core/useProximoPasso";
import type { ConsoleNavTarget } from "@/lib/core/proximo-passo";
import { type Fase } from "@/lib/core-methodology";

/** Pedido de navegação in-place: alvo + nonce para re-aplicar cliques repetidos. */
export type ConsoleNavRequest = ConsoleNavTarget & { nonce: number };

/**
 * Console de operação de um engagement dentro da aba Empresas — permite ao
 * consultor/CS conduzir o ciclo (fase, roteiros, agenda, relatórios) sem
 * entrar na visão do cliente. CS é somente-leitura (padrão do repo:
 * canEdit = isStaff && !isCS).
 */
export function EngagementConsole({
  engagementId,
  profiles,
  leaderContacts,
}: {
  engagementId: string;
  profiles: Map<string, { name: string | null; email: string | null }>;
  leaderContacts: Array<{ id: string; cargo: string | null; full_name?: string | null }>;
}) {
  const { isStaff, isCS } = useAuthContext();
  const canEdit = isStaff && !isCS;
  const { data: engagement, isLoading: engLoading } =
    useEngagement(engagementId);
  const { data: cycle, isLoading: cycleLoading } =
    useActiveCycle(engagementId);
  // Estado das 6 fases fica aqui em cima: os chips o usam pro cadeado e o
  // painel pra decidir entre o conteúdo da fase e o "o que falta pra liberar".
  const { phaseStates, currentFase } = useCoreJourneyProgress(engagementId);
  // Usados pelas fases 3–7 (`ConsoleFaseAcoes`): ownership da Arquitetura,
  // avaliação de liderança da Consolidação.
  const { data: participants } = useParticipants(engagementId);
  // Deep-link da fila de pendências (?eng=&doc=): quem chega por ele quer o
  // documento, então o console já abre na Imersão em vez do estado neutro.
  const [searchParams] = useSearchParams();
  const focusDoc =
    searchParams.get(DOC_FOCUS_PARAMS.engagement) === engagementId &&
    !!searchParams.get(DOC_FOCUS_PARAMS.slot);
  const [selectedFase, setSelectedFase] = useState<Fase | null>(
    focusDoc ? "imersao" : null,
  );
  // Navegação dirigida (banner "Próximo passo", gate, docs dos painéis):
  // seleciona a fase e manda o alvo pro painel aplicar aba/pilar/view.
  const [navTarget, setNavTarget] = useState<ConsoleNavRequest | null>(null);
  const handleNavigate = (target: ConsoleNavTarget) => {
    setSelectedFase(target.fase);
    setNavTarget((prev) => ({ ...target, nonce: (prev?.nonce ?? 0) + 1 }));
  };
  const { passo, fase: faseAtual } = useProximoPasso(
    engagementId,
    (engagement as { company_id?: string } | undefined)?.company_id,
  );

  if (engLoading || cycleLoading) {
    return <Skeleton className="h-40 w-full" />;
  }
  if (!engagement) {
    return (
      <p className="text-sm text-muted-foreground">
        Acompanhamento não encontrado.
      </p>
    );
  }

  const isCompleted = engagement.status === "completed";
  // `coreClient` é criado com um genérico inexistente (`CoreDatabase`), então
  // as linhas do core chegam destipadas — o mesmo motivo do erro em
  // `engagement.status` logo acima. A coluna existe em core.engagements.
  const dono = (engagement as { owner_user_id?: string | null }).owner_user_id ?? null;

  return (
    <div className="space-y-4 pt-2">
      {isCS || isCompleted ? (
        <div className="flex flex-wrap items-center gap-2">
          {isCS ? (
            <Chip tone="neutral">
              <Lock className="h-3 w-3" /> Modo somente-leitura (CS)
            </Chip>
          ) : null}
          {isCompleted ? (
            <Chip tone="green">
              <CheckCircle2 className="h-3 w-3" /> Ciclo encerrado
            </Chip>
          ) : null}
        </div>
      ) : null}

      {cycle ? (
        <>
          <ConsoleFaseControls
            engagement={engagement}
            cycle={cycle}
            canEdit={canEdit && !isCompleted}
            selectedFase={selectedFase}
            onSelectFase={setSelectedFase}
            phaseStates={phaseStates}
          />
          {!isCompleted ? (
            <ConsoleProximoPasso
              passo={passo}
              fase={faseAtual}
              onNavigate={handleNavigate}
            />
          ) : null}
          {selectedFase ? (
            <ConsolePhasePanel
              engagement={engagement}
              cycle={cycle}
              fase={selectedFase}
              onClose={() => setSelectedFase(null)}
              locked={phaseStates[selectedFase] === "locked"}
              currentFase={currentFase}
              onSelectFase={setSelectedFase}
              onNavigate={handleNavigate}
              navTarget={navTarget}
              participants={participants ?? []}
              profiles={profiles}
              leaderContacts={leaderContacts}
              canEdit={canEdit && !isCompleted}
            />
          ) : null}
        </>
      ) : (
        <CoreEmptyState className="py-8">
          Sem ciclo ativo neste acompanhamento.
        </CoreEmptyState>
      )}
    </div>
  );
}
