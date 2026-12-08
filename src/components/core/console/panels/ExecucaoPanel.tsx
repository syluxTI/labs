/**
 * Painel da Execução Guiada no console de Empresas.
 *
 * Três abas, no mesmo espírito do `ArquiteturaPanel`:
 *
 *  - `Plano de Execução` — o Kanban do ciclo, o MESMO corpo (`KanbanBody`) da
 *    tela do cliente: o consultor move cards, sincroniza com o Plano de 16
 *    Semanas e revisa as provas dos líderes sem entrar na visão do cliente.
 *    É o que se abre por padrão.
 *  - `Reuniões` — a operação da fase (`ConsoleFaseAcoes`):
 *    agenda quinzenal e atas para revisão.
 *  - `Controle` — a sub-fase de indicadores (`ConsoleControleAcoes`): o
 *    Relatório de Evolução, cuja aprovação avança o ciclo para a
 *    Consolidação, e os atalhos para o dashboard de KPIs e o Registro de
 *    Reuniões.
 *
 * Route-free: recebe `engagement` + `cycle` e consulta pelos ids.
 */

import { useEffect, useState } from "react";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { Cycle } from "@/hooks/core/useCycles";
import type { EngagementWithRelations } from "@/hooks/core/useEngagements";
import type { Participant } from "@/hooks/core/useParticipants";
import { KanbanBody } from "@/pages/core/engagements/fase5/KanbanPage";
import { ConsoleControleAcoes, ConsoleFaseAcoes } from "../ConsoleFaseAcoes";
import type { ConsoleNavRequest } from "../EngagementConsole";

type PanelTab = "plano" | "reunioes" | "controle";

export function ExecucaoPanel({
  engagement,
  cycle,
  participants,
  profiles,
  leaderContacts,
  canEdit,
  navTarget,
}: {
  engagement: EngagementWithRelations;
  cycle: Cycle;
  participants: Participant[];
  profiles: Map<string, { name: string | null; email: string | null }>;
  leaderContacts: Array<{ id: string; cargo: string | null }>;
  canEdit: boolean;
  navTarget?: ConsoleNavRequest | null;
}) {
  // Linhas do core chegam destipadas (genérico do coreClient) — mesmo cast do
  // `ArquiteturaPanel`.
  const { id: engagementId } = engagement as unknown as { id: string };
  const [tab, setTab] = useState<PanelTab>("plano");

  // Navegação dirigida (banner "Próximo passo" / gate): aba do painel.
  useEffect(() => {
    if (navTarget?.tab) setTab(navTarget.tab as PanelTab);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navTarget?.nonce]);

  return (
    <Tabs
      value={tab}
      onValueChange={(v) => setTab(v as PanelTab)}
      className="space-y-4"
    >
      <TabsList>
        <TabsTrigger value="plano">Plano de Execução</TabsTrigger>
        <TabsTrigger value="reunioes">Reuniões</TabsTrigger>
        <TabsTrigger value="controle">Controle</TabsTrigger>
      </TabsList>

      <TabsContent value="plano" className="mt-0">
        {/* CS já é somente-leitura dentro do board (canMove = staff && !CS);
            `readOnly` cobre o ciclo encerrado, que só o console conhece. */}
        <KanbanBody
          engagementId={engagementId}
          showHeader={false}
          readOnly={!canEdit}
        />
      </TabsContent>

      <TabsContent value="reunioes" className="mt-0">
        <ConsoleFaseAcoes
          engagement={engagement}
          cycle={cycle}
          fase="execucao_guiada"
          participants={participants}
          profiles={profiles}
          leaderContacts={leaderContacts}
          canEdit={canEdit}
        />
      </TabsContent>

      <TabsContent value="controle" className="mt-0">
        <ConsoleControleAcoes
          engagement={engagement}
          cycle={cycle}
          canEdit={canEdit}
        />
      </TabsContent>
    </Tabs>
  );
}
