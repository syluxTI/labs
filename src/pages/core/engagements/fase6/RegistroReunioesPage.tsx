import { Link, useParams } from "react-router-dom";
import { useEffect, useMemo, useState } from "react";
import { useActiveCycle } from "@/hooks/core/useCycles";
import {
  useArtifactByType,
  useUpsertArtifact,
} from "@/hooks/core/useArtifacts";
import { useArtifacts } from "@/hooks/core/useArtifacts";
import { useCoreRole } from "@/hooks/core/useCoreRole";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { useToolsContext } from "@/lib/core/toolRoutes";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  FileText,
  Loader2,
  NotebookPen,
  Plus,
  Save,
  Trash2,
} from "lucide-react";
import { CorePageHeader } from "@/components/core/ui/CorePageHeader";
import { CorePanel } from "@/components/core/ui/CorePanel";
import { Chip } from "@/components/core/ui/dense";
import type { Tone } from "@/lib/core/priorizacao-view";

/** Status do artefato da ata, na linguagem do cliente. */
const ATA_STATUS: Record<string, { label: string; tone: Tone }> = {
  draft: { label: "Rascunho", tone: "neutral" },
  review: { label: "Em revisão", tone: "amber" },
  approved: { label: "Aprovada", tone: "green" },
  signed: { label: "Aprovada", tone: "green" },
  superseded: { label: "Substituída", tone: "neutral" },
};

interface ReuniaoEntry {
  id: string;
  data: string;
  decisoes: string;
  ajustes: string;
}

interface RegistroContent {
  reunioes: ReuniaoEntry[];
}

function newEntry(): ReuniaoEntry {
  return {
    id: crypto.randomUUID(),
    data: new Date().toISOString().slice(0, 10),
    decisoes: "",
    ajustes: "",
  };
}

/**
 * Execução Guiada (Controle) — Registro de Reuniões.
 *
 * Lightweight log of every governance meeting in the cycle: data, decisões,
 * ajustes. Sits next to the formal Atas Quinzenais (which are heavier
 * artifacts) — this is the at-a-glance ledger.
 */
export default function RegistroReunioesPage() {
  const { engagementId } = useParams<{ engagementId: string }>();
  const { inEmpresa } = useToolsContext();
  const { isStaff } = useCoreRole();
  const { data: cycle, isLoading: cycleLoading } = useActiveCycle(engagementId);
  const { data: artifact, isLoading: artLoading } = useArtifactByType(
    cycle?.id,
    "registro_reunioes",
  );
  const { data: atas } = useArtifacts(cycle?.id, {
    artifact_type: "ata_quinzenal",
  });
  const upsert = useUpsertArtifact();

  const [state, setState] = useState<RegistroContent>({ reunioes: [] });
  const isReadOnly = !isStaff;

  useEffect(() => {
    if (artifact?.content && typeof artifact.content === "object") {
      const c = artifact.content as Partial<RegistroContent>;
      setState({ reunioes: c.reunioes ?? [] });
    }
  }, [artifact?.id]);

  const sorted = useMemo(
    () =>
      [...state.reunioes].sort((a, b) => (a.data < b.data ? 1 : -1)),
    [state.reunioes],
  );

  if (cycleLoading || artLoading) {
    return <Skeleton className="h-96 w-full" />;
  }
  if (!cycle) {
    return <p className="text-muted-foreground">Ciclo ativo não encontrado.</p>;
  }

  function patch(id: string, p: Partial<ReuniaoEntry>) {
    setState((s) => ({
      ...s,
      reunioes: s.reunioes.map((r) => (r.id === id ? { ...r, ...p } : r)),
    }));
  }

  function add() {
    setState((s) => ({ ...s, reunioes: [newEntry(), ...s.reunioes] }));
  }

  function remove(id: string) {
    setState((s) => ({
      ...s,
      reunioes: s.reunioes.filter((r) => r.id !== id),
    }));
  }

  async function save() {
    if (!cycle) return;
    await upsert.mutateAsync({
      id: artifact?.id,
      cycle_id: cycle.id,
      artifact_type: "registro_reunioes",
      content: state as unknown as Record<string, unknown>,
      status: "draft",
    });
  }

  return (
    <div className="space-y-6">
      <CorePageHeader
        fase="execucao_guiada"
        // Dentro de Empresas a navegação de volta vem do layout da empresa.
        back={
          inEmpresa
            ? undefined
            : { to: `/core/engagements/${engagementId}/controle`, label: "Controle" }
        }
        title="Registro de Reuniões"
        description="O registro enxuto das reuniões do ciclo: data, decisões e ajustes. As atas quinzenais formais ficam na Execução Guiada."
        actions={
          <>
            <Chip tone="neutral" className="text-[11px] tabular-nums">
              {atas?.length ?? 0} atas formais
            </Chip>
            <Chip tone="neutral" className="text-[11px] tabular-nums">
              {state.reunioes.length} entradas
            </Chip>
          </>
        }
      />

      <CorePanel
        icon={NotebookPen}
        title="Reuniões registradas"
        description="Da mais recente para a mais antiga."
        bodyClassName="space-y-4"
        action={
          !isReadOnly ? (
            <Button onClick={add} variant="outline" size="sm" className="shrink-0">
              <Plus className="h-4 w-4 mr-1" /> Nova reunião
            </Button>
          ) : undefined
        }
      >
          {sorted.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
              Nenhuma reunião registrada.
            </p>
          ) : (
            sorted.map((r) => (
              <div
                key={r.id}
                className="rounded-lg border border-border bg-muted/20 p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-2">
                    <Label className="text-xs">Data</Label>
                    <Input
                      type="date"
                      disabled={isReadOnly}
                      className="h-9 w-44"
                      value={r.data}
                      onChange={(e) => patch(r.id, { data: e.target.value })}
                    />
                  </div>
                  {!isReadOnly ? (
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => remove(r.id)}
                      aria-label="Remover reunião"
                      title="Remover reunião"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  ) : null}
                </div>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <div>
                    <Label className="text-xs">Decisões</Label>
                    <Textarea
                      disabled={isReadOnly}
                      rows={4}
                      value={r.decisoes}
                      onChange={(e) =>
                        patch(r.id, { decisoes: e.target.value })
                      }
                      placeholder="O que foi decidido na reunião..."
                    />
                  </div>
                  <div>
                    <Label className="text-xs">Ajustes</Label>
                    <Textarea
                      disabled={isReadOnly}
                      rows={4}
                      value={r.ajustes}
                      onChange={(e) =>
                        patch(r.id, { ajustes: e.target.value })
                      }
                      placeholder="O que muda no plano a partir desta reunião..."
                    />
                  </div>
                </div>
              </div>
            ))
          )}
      </CorePanel>

      {(atas?.length ?? 0) > 0 ? (
        <CorePanel
          icon={FileText}
          title="Atas quinzenais formais"
          description="As atas das reuniões quinzenais da Execução Guiada."
          bodyClassName="px-0"
        >
          <div className="overflow-x-auto px-5">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Título</TableHead>
                  <TableHead>Atualizada</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(atas ?? []).map((a) => (
                  <TableRow key={a.id}>
                    <TableCell className="text-sm">
                      <Link
                        to={`/core/engagements/${engagementId}/atas/${a.id}`}
                        className="hover:underline"
                      >
                        {a.title}
                      </Link>
                    </TableCell>
                    <TableCell className="text-xs">
                      {new Date(a.updated_at).toLocaleDateString("pt-BR")}
                    </TableCell>
                    <TableCell>
                      {(() => {
                        const status = String(a.status);
                        const meta = ATA_STATUS[status];
                        return (
                          <Chip tone={meta?.tone ?? "neutral"}>
                            {meta?.label ?? status}
                          </Chip>
                        );
                      })()}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CorePanel>
      ) : null}

      {!isReadOnly ? (
        // No mobile sobe acima do botão flutuante do chat (bottom-right).
        <div className="sticky bottom-24 z-10 flex justify-end rounded-xl border border-border bg-card/95 p-3 shadow-2xl shadow-black/40 backdrop-blur md:bottom-4">
          <Button onClick={save} disabled={upsert.isPending}>
            {upsert.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin mr-2" />
            ) : (
              <Save className="h-4 w-4 mr-2" />
            )}
            Salvar registro
          </Button>
        </div>
      ) : null}
    </div>
  );
}
