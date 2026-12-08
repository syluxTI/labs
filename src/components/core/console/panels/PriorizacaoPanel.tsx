/**
 * Painel da fase Priorização no console de Empresas — a fase sai do fallback
 * de atalhos e ganha o padrão dos irmãos (Diagnóstico/Arquitetura):
 *
 *  - `Priorização` — o resultado: a mesma tela que o cliente recebe
 *    (`PriorizacaoViewBody`, sempre sem dados de exemplo).
 *  - `Documentos` — status dos documentos + publicar; clicar num documento
 *    abre o editor embutido na aba certa (nada de navegar para fora).
 *  - `Editor` — o editor do consultor (`PriorizacaoEditorBody`) embutido,
 *    lazy para manter a página (e os PDFs dela) fora do chunk do console.
 *
 * A navegação dirigida (banner "Próximo passo", docs, gate) chega por
 * `navTarget` e é aplicada por efeito — o Body nunca é remontado, então
 * edição em andamento não se perde.
 */
import { lazy, Suspense, useEffect, useState } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { Cycle } from "@/hooks/core/useCycles";
import type { EngagementWithRelations } from "@/hooks/core/useEngagements";
import type { Participant } from "@/hooks/core/useParticipants";
import { empresaEngagementBase } from "@/lib/core/toolRoutes";
import type { ConsoleNavRequest } from "../EngagementConsole";
import { ConsoleFaseAcoes } from "../ConsoleFaseAcoes";
import type { PriorizacaoEditorTab } from "@/pages/core/engagements/fase3/PriorizacaoPage";

const PriorizacaoViewBody = lazy(() =>
  import("@/pages/core/engagements/fase3/PriorizacaoPage").then((m) => ({
    default: m.PriorizacaoViewBody,
  })),
);
const PriorizacaoEditorBody = lazy(() =>
  import("@/pages/core/engagements/fase3/PriorizacaoPage").then((m) => ({
    default: m.PriorizacaoEditorBody,
  })),
);

type PanelTab = "priorizacao" | "documentos" | "editor";

export function PriorizacaoPanel({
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
  // Linhas do core chegam destipadas (genérico do coreClient) — mesmo cast
  // dos painéis irmãos.
  const { id: engagementId, company_id: companyId } = engagement as unknown as {
    id: string;
    company_id: string;
  };
  const toolsBase = empresaEngagementBase(companyId, engagementId);

  const [tab, setTab] = useState<PanelTab>("priorizacao");
  const [editorTab, setEditorTab] = useState<PriorizacaoEditorTab>("matriz");

  // Navegação dirigida: aplica aba do painel + aba interna do editor.
  useEffect(() => {
    if (!navTarget) return;
    if (navTarget.tab) setTab(navTarget.tab as PanelTab);
    else if (navTarget.subTab) setTab("editor");
    if (navTarget.subTab) setEditorTab(navTarget.subTab as PriorizacaoEditorTab);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navTarget?.nonce]);

  return (
    <Tabs
      value={tab}
      onValueChange={(v) => setTab(v as PanelTab)}
      className="space-y-4"
    >
      <TabsList>
        <TabsTrigger value="priorizacao">Priorização</TabsTrigger>
        <TabsTrigger value="documentos">Documentos</TabsTrigger>
        {canEdit ? <TabsTrigger value="editor">Editor</TabsTrigger> : null}
      </TabsList>

      <TabsContent value="priorizacao" className="mt-0">
        <Suspense fallback={<Skeleton className="h-72 w-full" />}>
          {/* O console nunca mostra dados de exemplo (decisão do ArquiteturaPanel). */}
          <PriorizacaoViewBody engagementId={engagementId} allowMock={false} />
        </Suspense>
      </TabsContent>

      <TabsContent value="documentos" className="mt-0">
        <ConsoleFaseAcoes
          engagement={engagement}
          cycle={cycle}
          fase="priorizacao"
          participants={participants}
          profiles={profiles}
          leaderContacts={leaderContacts}
          canEdit={canEdit}
          onOpenDoc={
            canEdit
              ? (target) => {
                  setTab("editor");
                  if (target.tab)
                    setEditorTab(target.tab as PriorizacaoEditorTab);
                }
              : undefined
          }
        />
      </TabsContent>

      {canEdit ? (
        <TabsContent value="editor" className="mt-0">
          <Suspense fallback={<Skeleton className="h-72 w-full" />}>
            <PriorizacaoEditorBody
              engagementId={engagementId}
              toolsBase={toolsBase}
              tab={editorTab}
              onTabChange={setEditorTab}
              showHeader={false}
            />
          </Suspense>
        </TabsContent>
      ) : null}
    </Tabs>
  );
}
