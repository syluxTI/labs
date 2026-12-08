/**
 * Painel inline de uma fase pelo consultor, dentro do console da aba Empresas.
 * Aberto ao clicar num botão de fase em `ConsoleFaseControls`.
 *
 * A Imersão reaproveita o corpo real do acompanhamento (`ImersaoBody` via
 * `ImersaoPanel`), totalmente editável — o consultor conduz a fase por aqui.
 * Como esse corpo já traz o próprio header, o card não repete o título nesse
 * caso. Diagnóstico, Priorização, Arquitetura e Consolidação têm painel
 * próprio — a tela que o cliente recebe numa aba, a operação (e, nas fases
 * 3–4, o editor embutido) nas outras.
 *
 * A Execução Guiada tem painel próprio (`ExecucaoPanel`): o Kanban do cliente
 * (`KanbanBody`) numa aba, agenda quinzenal/atas na outra e o Controle
 * (Relatório de Evolução, gate da fase) na terceira.
 *
 * Fase que o ciclo ainda não alcançou (`locked`) mostra o que falta para
 * liberá-la (`ConsoleFaseGate`) no lugar do conteúdo — a ordem da metodologia
 * é real, e um Diagnóstico sem entrevistas pontuadas nem documentos validados
 * só renderizaria painéis vazios.
 */
import { useEffect, useRef } from "react";
import { X } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { Cycle } from "@/hooks/core/useCycles";
import type { EngagementWithRelations } from "@/hooks/core/useEngagements";
import { FASE_LABELS, type Fase } from "@/lib/core-methodology";
import { FASE_ICONS, TOTAL_FASES, faseNumero } from "@/lib/core/journey";
import type { Participant } from "@/hooks/core/useParticipants";
import { ImersaoPanel } from "./panels/ImersaoPanel";
import { DiagnosticoPanel } from "./panels/DiagnosticoPanel";
import { PriorizacaoPanel } from "./panels/PriorizacaoPanel";
import { ArquiteturaPanel } from "./panels/ArquiteturaPanel";
import { ExecucaoPanel } from "./panels/ExecucaoPanel";
import { ConsolidacaoPanel } from "./panels/ConsolidacaoPanel";
import { ConsoleFaseAcoes } from "./ConsoleFaseAcoes";
import { ConsoleFaseGate } from "./ConsoleFaseGate";
import type { ConsoleNavTarget } from "@/lib/core/proximo-passo";
import type { ConsoleNavRequest } from "./EngagementConsole";

export function ConsolePhasePanel({
  engagement,
  cycle,
  fase,
  onClose,
  locked,
  currentFase,
  onSelectFase,
  participants,
  profiles,
  leaderContacts,
  canEdit,
  onNavigate,
  navTarget,
}: {
  engagement: EngagementWithRelations;
  cycle: Cycle;
  fase: Fase;
  onClose: () => void;
  locked: boolean;
  currentFase: Fase | null;
  onSelectFase: (f: Fase) => void;
  participants: Participant[];
  profiles: Map<string, { name: string | null; email: string | null }>;
  leaderContacts: Array<{ id: string; cargo: string | null }>;
  canEdit: boolean;
  /** Navegação in-place vinda do banner/gate — repassada aos painéis. */
  onNavigate?: (target: ConsoleNavTarget) => void;
  navTarget?: ConsoleNavRequest | null;
}) {
  // O accordion de Empresas é longo e o painel não "scrola sozinho" — a cada
  // navegação dirigida (nonce novo) o card da fase entra na viewport.
  const panelRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (navTarget?.nonce) {
      panelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [navTarget?.nonce]);

  // Só entrega o alvo ao painel da fase certa — trocar de fase na mão depois
  // de uma navegação dirigida não pode re-aplicar o alvo antigo.
  const navForFase = navTarget?.fase === fase ? navTarget : null;

  const closeButton = (
    <Button
      variant="ghost"
      size="icon"
      className="h-8 w-8 shrink-0"
      onClick={onClose}
      aria-label="Fechar"
    >
      <X className="h-4 w-4" />
    </Button>
  );

  const FaseIcon = FASE_ICONS[fase];
  // Cabeçalho do painel: mesmo sobretítulo "Fase N de 6" do CorePageHeader,
  // num nível abaixo (h3) — o painel é uma seção dentro da empresa.
  const header = (
    <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
      <div className="min-w-0 space-y-1">
        <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-primary">
          <FaseIcon className="h-3.5 w-3.5" aria-hidden />
          Fase {faseNumero(fase)} de {TOTAL_FASES}
        </p>
        <h3 className="text-base font-semibold">{FASE_LABELS[fase]}</h3>
      </div>
      {closeButton}
    </div>
  );
  const shellClass = "scroll-mt-4 rounded-xl border border-border bg-card";

  if (locked) {
    return (
      <section ref={panelRef} className={shellClass}>
        {header}
        <div className="p-5">
          <ConsoleFaseGate
            engagementId={engagement.id}
            targetFase={fase}
            currentFase={currentFase}
            onSelectFase={onSelectFase}
            onNavigate={onNavigate}
          />
        </div>
      </section>
    );
  }

  if (fase === "imersao") {
    // ImersaoBody já traz o header próprio da fase — só o botão de fechar aqui.
    return (
      <section ref={panelRef} className={shellClass}>
        <div className="flex justify-end px-4 pt-4">{closeButton}</div>
        <div className="px-5 pb-5 pt-2">
          <ImersaoPanel
            engagement={engagement}
            cycle={cycle}
            navTarget={navForFase}
          />
        </div>
      </section>
    );
  }

  return (
    <section ref={panelRef} className={shellClass}>
      {header}
      <div className="p-5">
        {fase === "diagnostico" ? (
          <DiagnosticoPanel
            engagement={engagement}
            cycle={cycle}
            canEdit={canEdit}
            navTarget={navForFase}
          />
        ) : fase === "priorizacao" ? (
          <PriorizacaoPanel
            engagement={engagement}
            cycle={cycle}
            participants={participants}
            profiles={profiles}
            leaderContacts={leaderContacts}
            canEdit={canEdit}
            navTarget={navForFase}
          />
        ) : fase === "arquitetura" ? (
          <ArquiteturaPanel
            engagement={engagement}
            cycle={cycle}
            participants={participants}
            profiles={profiles}
            leaderContacts={leaderContacts}
            canEdit={canEdit}
            navTarget={navForFase}
          />
        ) : fase === "execucao_guiada" ? (
          <ExecucaoPanel
            engagement={engagement}
            cycle={cycle}
            participants={participants}
            profiles={profiles}
            leaderContacts={leaderContacts}
            canEdit={canEdit}
            navTarget={navForFase}
          />
        ) : fase === "consolidacao" ? (
          <ConsolidacaoPanel
            engagement={engagement}
            cycle={cycle}
            participants={participants}
            profiles={profiles}
            leaderContacts={leaderContacts}
            canEdit={canEdit}
            navTarget={navForFase}
          />
        ) : (
          <ConsoleFaseAcoes
            engagement={engagement}
            cycle={cycle}
            fase={fase}
            participants={participants}
            profiles={profiles}
            leaderContacts={leaderContacts}
            canEdit={canEdit}
          />
        )}
      </div>
    </section>
  );
}
