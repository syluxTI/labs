/**
 * Aba "Perfil" dentro da gaveta do cliente (Carteira do consultor).
 *
 * Fluxo:
 *   - Sem perfil ainda → botão "Gerar perfil ideal" (chama IA).
 *   - Com draft → 4 accordions (1 por área) com 5 textareas cada (1 por bloco).
 *     Botões "Salvar edições" e "Aprovar".
 *   - Aprovado → mesmos campos, mas readonly + badge verde. Botões
 *     "Desaprovar" (volta pra draft) e "Regerar via IA".
 *
 * Aprovação libera a visualização pro dono no portal cliente.
 */
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { CorePanel } from "@/components/core/ui/CorePanel";
import { Chip } from "@/components/core/ui/dense";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { CheckCircle2, Loader2, RotateCw, Save, Sparkles } from "lucide-react";
import {
  PERFIL_AREAS,
  PERFIL_BLOCKS,
  type PerfilAreaId,
  type PerfilBlockKey,
} from "@/lib/core-perfil";
import {
  useApprovePerfilIdeal,
  useGeneratePerfilIdeal,
  usePerfilIdeal,
  useUnapprovePerfilIdeal,
  useUpdatePerfilIdeal,
  type PerfilIdealContent,
} from "@/hooks/core/usePerfilIdeal";

type DraftMap = Record<PerfilAreaId, Record<PerfilBlockKey, string>>;

function buildEmptyDraft(): DraftMap {
  const empty = Object.fromEntries(
    PERFIL_AREAS.map((a) => [
      a.id,
      Object.fromEntries(PERFIL_BLOCKS.map((b) => [b.key, ""])) as Record<
        PerfilBlockKey,
        string
      >,
    ]),
  ) as DraftMap;
  return empty;
}

function fromContent(content: PerfilIdealContent | undefined): DraftMap {
  const empty = buildEmptyDraft();
  if (!content) return empty;
  for (const a of PERFIL_AREAS) {
    const area = content.areas?.[a.id];
    if (!area) continue;
    for (const b of PERFIL_BLOCKS) {
      empty[a.id][b.key] = area[b.key] ?? "";
    }
  }
  return empty;
}

export function CoreClientePerfilTab({ engagementId }: { engagementId: string }) {
  const {
    data: artifact,
    cycleId,
    isLoading,
    isApproved,
  } = usePerfilIdeal(engagementId);

  const generate = useGeneratePerfilIdeal();
  const update = useUpdatePerfilIdeal();
  const approve = useApprovePerfilIdeal();
  const unapprove = useUnapprovePerfilIdeal();

  const [draft, setDraft] = useState<DraftMap>(buildEmptyDraft);

  useEffect(() => {
    setDraft(fromContent(artifact?.content));
  }, [artifact?.id, artifact?.updated_at]);

  if (isLoading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-20 w-full" />
      </div>
    );
  }

  if (!cycleId) {
    return (
      <CorePanel title="Sem ciclo ativo">
        <p className="text-sm text-muted-foreground">
          Esse engagement ainda não tem ciclo ativo. O perfil só pode ser
          gerado depois que o ciclo for criado.
        </p>
      </CorePanel>
    );
  }

  if (!artifact) {
    // Não existe ainda — botão gerar
    return (
      <CorePanel
        icon={Sparkles}
        title="Perfil Ideal por Área"
        bodyClassName="space-y-4"
      >
        <p className="text-sm text-muted-foreground">
          Ainda não foi gerado. Use a IA pra montar uma primeira versão a
          partir da extração da entrevista do dono. Depois revise e aprove
          pra liberar pro cliente.
        </p>
        <Button
          size="sm"
          disabled={generate.isPending}
          onClick={() => generate.mutate({ cycle_id: cycleId })}
        >
          {generate.isPending ? (
            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
          ) : (
            <Sparkles className="h-4 w-4 mr-2" />
          )}
          Gerar perfil ideal
        </Button>
      </CorePanel>
    );
  }

  const handleSave = () => {
    if (!artifact) return;
    const newContent: PerfilIdealContent = {
      ...artifact.content,
      areas: Object.fromEntries(
        PERFIL_AREAS.map((a) => [a.id, draft[a.id]]),
      ) as PerfilIdealContent["areas"],
    };
    update.mutate({
      artifact_id: artifact.id,
      cycle_id: artifact.cycle_id,
      content: newContent,
    });
  };

  const handleApprove = () => {
    if (!artifact) return;
    approve.mutate({ artifact_id: artifact.id, cycle_id: artifact.cycle_id });
  };

  const handleUnapprove = () => {
    if (!artifact) return;
    unapprove.mutate({ artifact_id: artifact.id, cycle_id: artifact.cycle_id });
  };

  const handleRegen = () => {
    generate.mutate({ cycle_id: cycleId });
  };

  return (
    <div className="space-y-4">
      {/* Status + ações */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2">
          {isApproved ? (
            <Chip tone="green">
              <CheckCircle2 className="h-3 w-3" />
              Aprovado
            </Chip>
          ) : (
            <Chip tone="amber">Draft — em revisão</Chip>
          )}
          {artifact.content?.edited_by_consultant ? (
            <Chip>Editado manualmente</Chip>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!isApproved && (
            <Button
              size="sm"
              variant="outline"
              onClick={handleSave}
              disabled={update.isPending}
            >
              {update.isPending ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Save className="h-4 w-4 mr-2" />
              )}
              Salvar edições
            </Button>
          )}
          {!isApproved && (
            <Button
              size="sm"
              onClick={handleApprove}
              disabled={approve.isPending}
            >
              {approve.isPending ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4 mr-2" />
              )}
              Aprovar
            </Button>
          )}
          {isApproved && (
            <Button
              size="sm"
              variant="outline"
              onClick={handleUnapprove}
              disabled={unapprove.isPending}
            >
              Desaprovar
            </Button>
          )}
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button size="sm" variant="outline" disabled={generate.isPending}>
                {generate.isPending ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <RotateCw className="h-4 w-4 mr-2" />
                )}
                Regerar via IA
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Regerar perfil ideal?</AlertDialogTitle>
                <AlertDialogDescription>
                  {isApproved
                    ? "O perfil está aprovado. Você precisa desaprovar antes de regerar."
                    : "Isso vai chamar a IA novamente e sobrescrever as edições atuais. Continuar?"}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                <AlertDialogAction disabled={isApproved} onClick={handleRegen}>
                  Regerar
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>

      {/* Accordions: 1 por área */}
      <Accordion type="multiple" className="space-y-2">
        {PERFIL_AREAS.map((area) => {
          const Icon = area.icon;
          const areaDraft = draft[area.id];
          return (
            <AccordionItem
              key={area.id}
              value={area.id}
              className="rounded-lg border border-border"
            >
              <AccordionTrigger className="px-3 hover:no-underline">
                <div className="flex items-center gap-2 text-left">
                  <Icon className="h-4 w-4 text-primary" />
                  <span className="font-medium text-sm">{area.label}</span>
                </div>
              </AccordionTrigger>
              <AccordionContent className="px-3 pb-3 space-y-3">
                {PERFIL_BLOCKS.map((block) => (
                  <div key={block.key} className="space-y-1">
                    <Label className="text-xs">{block.label}</Label>
                    <Textarea
                      value={areaDraft[block.key]}
                      readOnly={isApproved}
                      rows={4}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          [area.id]: {
                            ...prev[area.id],
                            [block.key]: e.target.value,
                          },
                        }))
                      }
                      className="text-sm"
                    />
                    <p className="text-[11px] text-muted-foreground">
                      {block.description}
                    </p>
                  </div>
                ))}
              </AccordionContent>
            </AccordionItem>
          );
        })}
      </Accordion>
    </div>
  );
}
