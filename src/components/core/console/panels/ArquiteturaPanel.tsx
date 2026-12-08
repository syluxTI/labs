/**
 * Painel da fase Arquitetura no console de Empresas.
 *
 * Três abas, no mesmo espírito do `DiagnosticoPanel`/`PriorizacaoPanel`:
 *
 *  - `Arquitetura` — o resultado: a mesma tela que o cliente recebe
 *    (`ArquiteturaView`), montada dos artefatos reais do ciclo. É o que se
 *    abre por padrão, pra o consultor ver o que está entregando.
 *  - `Documentos` — a operação: status de cada artefato por pilar e o
 *    publicar; clicar num documento abre o editor embutido no pilar+aba
 *    certos (`ConsoleFaseAcoes` com `onOpenDoc`).
 *  - `Editor` — o editor do consultor (`ArquiteturaEditorBody`) embutido,
 *    lazy para manter a página (e os PDFs dela) fora do chunk do console.
 *
 * Route-free: recebe `engagement` + `cycle` e consulta pelos ids. A navegação
 * dirigida chega por `navTarget` e é aplicada por efeito — o Body nunca é
 * remontado, edição em andamento não se perde.
 */

import { lazy, Suspense, useEffect, useState } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Layers, PenLine } from "lucide-react";
import { CoreEmptyState } from "@/components/core/ui/CorePanel";
import type { Cycle } from "@/hooks/core/useCycles";
import type { EngagementWithRelations } from "@/hooks/core/useEngagements";
import type { Participant } from "@/hooks/core/useParticipants";
import { useArquiteturaView } from "@/hooks/core/useArquiteturaView";
import { isEmptyArquitetura } from "@/lib/core/arquitetura-view";
import { empresaEngagementBase } from "@/lib/core/toolRoutes";
import { ArquiteturaView } from "@/components/core/arquitetura/ArquiteturaView";
import { ConsoleFaseAcoes } from "../ConsoleFaseAcoes";
import type { ConsoleNavRequest } from "../EngagementConsole";
import type { Pilar } from "@/lib/core-methodology";
import type { ArquiteturaEditorTab } from "@/pages/core/engagements/fase4/ArquiteturaPage";

const ArquiteturaEditorBody = lazy(() =>
  import("@/pages/core/engagements/fase4/ArquiteturaPage").then((m) => ({
    default: m.ArquiteturaEditorBody,
  })),
);

type PanelTab = "arquitetura" | "documentos" | "editor";

export function ArquiteturaPanel({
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
  // `owner_user_id` no `EngagementConsole`.
  const { id: engagementId, company_id: companyId } = engagement as unknown as {
    id: string;
    company_id: string;
  };
  // Prévia de exemplo removida do produto (set/2026): a tela é sempre real.
  const { vm, isLoading } = useArquiteturaView(engagementId);
  const toolsBase = empresaEngagementBase(companyId, engagementId);

  const [tab, setTab] = useState<PanelTab>("arquitetura");
  const [editorPilar, setEditorPilar] = useState<Pilar | null>(null);
  const [editorTab, setEditorTab] = useState<ArquiteturaEditorTab>("okr");

  // Navegação dirigida: aba do painel + pilar/aba interna do editor.
  useEffect(() => {
    if (!navTarget) return;
    if (navTarget.tab) setTab(navTarget.tab as PanelTab);
    else if (navTarget.subTab || navTarget.pilar) setTab("editor");
    if (navTarget.pilar) setEditorPilar(navTarget.pilar);
    if (navTarget.subTab) setEditorTab(navTarget.subTab as ArquiteturaEditorTab);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navTarget?.nonce]);

  const abrirEditor = (target: { tab?: string; pilar?: Pilar }) => {
    setTab("editor");
    if (target.pilar) setEditorPilar(target.pilar);
    if (target.tab) setEditorTab(target.tab as ArquiteturaEditorTab);
  };

  return (
    <Tabs
      value={tab}
      onValueChange={(v) => setTab(v as PanelTab)}
      className="space-y-4"
    >
      <TabsList>
        <TabsTrigger value="arquitetura">Arquitetura</TabsTrigger>
        <TabsTrigger value="documentos">Documentos</TabsTrigger>
        {canEdit ? <TabsTrigger value="editor">Editor</TabsTrigger> : null}
      </TabsList>

      <TabsContent value="arquitetura" className="mt-0">
        {isLoading || !vm ? (
          <Skeleton className="h-72 w-full" />
        ) : isEmptyArquitetura(vm) ? (
          // Estado vazio real e acionável — nada de dados de exemplo.
          <CoreEmptyState
            icon={Layers}
            title="Nenhum documento da Arquitetura produzido ainda."
            action={
              canEdit ? (
                <Button size="sm" onClick={() => abrirEditor({})}>
                  <PenLine className="mr-1 h-4 w-4" />
                  Abrir editor da Arquitetura
                </Button>
              ) : undefined
            }
          >
            Ordem sugerida no editor: gerar o{" "}
            <strong className="text-foreground">Relatório do OKR</strong> (que
            também preenche KPIs e RACI) e depois o{" "}
            <strong className="text-foreground">
              Relatório do Plano de 16 Semanas
            </strong>
            . Aprovar o Plano avança a fase.
          </CoreEmptyState>
        ) : (
          <ArquiteturaView vm={vm} />
        )}
      </TabsContent>

      <TabsContent value="documentos" className="mt-0">
        <ConsoleFaseAcoes
          engagement={engagement}
          cycle={cycle}
          fase="arquitetura"
          participants={participants}
          profiles={profiles}
          leaderContacts={leaderContacts}
          canEdit={canEdit}
          onOpenDoc={canEdit ? abrirEditor : undefined}
        />
      </TabsContent>

      {canEdit ? (
        <TabsContent value="editor" className="mt-0">
          <Suspense fallback={<Skeleton className="h-72 w-full" />}>
            <ArquiteturaEditorBody
              engagementId={engagementId}
              toolsBase={toolsBase}
              pilar={editorPilar}
              onPilarChange={setEditorPilar}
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
