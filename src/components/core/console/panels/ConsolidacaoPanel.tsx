/**
 * Painel da fase Consolidação no console de Empresas.
 *
 * Duas abas:
 *  - `Consolidação` — a tela do cliente (`ConsolidacaoView`: Evolução ·
 *    Parecer), montada dos dados reais do ciclo. Na aba cujo relatório ainda
 *    não existe, um atalho leva à aba Ferramentas.
 *  - `Ferramentas` — gerar/baixar o Relatório Final, avaliação de liderança e
 *    direcionamento (`ConsoleFaseAcoes`).
 */

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { Cycle } from "@/hooks/core/useCycles";
import type { EngagementWithRelations } from "@/hooks/core/useEngagements";
import type { Participant } from "@/hooks/core/useParticipants";
import { useConsolidacaoView } from "@/hooks/core/useConsolidacaoView";
import { ConsolidacaoView } from "@/components/core/consolidacao/ConsolidacaoView";
import { ConsoleFaseAcoes } from "../ConsoleFaseAcoes";
import type { ConsoleNavRequest } from "../EngagementConsole";

export function ConsolidacaoPanel({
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
  const { id: engagementId, company_name: empresa } = engagement as unknown as {
    id: string;
    company_name?: string | null;
  };
  const { vm, isLoading } = useConsolidacaoView(engagementId, {
    allowMock: true,
    incluirRelatorioNaoAssinado: true,
  });
  const [tab, setTab] = useState("consolidacao");
  // Navegação dirigida (banner "Próximo passo"): abre a aba pedida.
  useEffect(() => {
    if (navTarget?.tab) setTab(navTarget.tab);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navTarget?.nonce]);

  const irParaFerramentas = canEdit ? (
    <Button size="sm" variant="outline" onClick={() => setTab("ferramentas")}>
      Gerar na aba Ferramentas
    </Button>
  ) : undefined;

  return (
    <Tabs value={tab} onValueChange={setTab} className="space-y-4">
      <TabsList>
        <TabsTrigger value="consolidacao">Consolidação</TabsTrigger>
        <TabsTrigger value="ferramentas">Ferramentas</TabsTrigger>
      </TabsList>

      <TabsContent value="consolidacao" className="mt-0">
        {isLoading || !vm ? (
          <Skeleton className="h-72 w-full" />
        ) : (
          <ConsolidacaoView
            vm={vm}
            empresa={empresa ?? "Empresa"}
            parecerEmpty={irParaFerramentas}
          />
        )}
      </TabsContent>

      <TabsContent value="ferramentas" className="mt-0">
        <ConsoleFaseAcoes
          engagement={engagement}
          cycle={cycle}
          fase="consolidacao"
          participants={participants}
          profiles={profiles}
          leaderContacts={leaderContacts}
          canEdit={canEdit}
        />
      </TabsContent>
    </Tabs>
  );
}
