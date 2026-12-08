import { useParams } from "react-router-dom";
import { useState, useEffect } from "react";
import { useActiveCycle } from "@/hooks/core/useCycles";
import {
  useArtifactByType,
  useUpsertArtifact,
  useSignArtifact,
} from "@/hooks/core/useArtifacts";
import { useCoreRole } from "@/hooks/core/useCoreRole";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  CheckCircle2,
  GitCompareArrows,
  Loader2,
  Plus,
  Save,
  Send,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { PILAR_LABELS, type Pilar } from "@/lib/core-methodology";
import { CorePageHeader } from "@/components/core/ui/CorePageHeader";
import { CoreEmptyState, CorePanel } from "@/components/core/ui/CorePanel";
import { Chip } from "@/components/core/ui/dense";

/** Selo "Finalizada" no canto do painel quando a matriz já foi assinada. */
function FinalizadaChip() {
  return (
    <Chip tone="green">
      <CheckCircle2 className="h-3 w-3" /> Finalizada
    </Chip>
  );
}

// ── Matriz de Coerência: entradas "dono diz × dado mostra" ────────────

interface CoherenceRow {
  id: string;
  topic: string;
  dono_disse: string;
  dado_mostra: string;
  divergencia: "alinhado" | "parcial" | "divergente";
  observacao: string;
}

function emptyCoherenceRow(): CoherenceRow {
  return {
    id: crypto.randomUUID(),
    topic: "",
    dono_disse: "",
    dado_mostra: "",
    divergencia: "alinhado",
    observacao: "",
  };
}

function CoherenceMatrix({ cycleId }: { cycleId: string }) {
  const { data: artifact, isLoading } = useArtifactByType(
    cycleId,
    "matriz_coerencia",
  );
  const upsert = useUpsertArtifact();
  const sign = useSignArtifact();

  const [rows, setRows] = useState<CoherenceRow[]>([emptyCoherenceRow()]);
  const isSigned = artifact?.status === "signed";

  useEffect(() => {
    if (artifact?.content && typeof artifact.content === "object") {
      const content = artifact.content as { rows?: CoherenceRow[] };
      if (content.rows && content.rows.length > 0) {
        setRows(content.rows);
      }
    }
  }, [artifact?.id]);

  function updateRow(id: string, patch: Partial<CoherenceRow>) {
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }
  function removeRow(id: string) {
    setRows((rs) => (rs.length === 1 ? rs : rs.filter((r) => r.id !== id)));
  }

  async function save(status: "draft" | "review" = "draft") {
    const filled = rows.filter(
      (r) => r.topic.trim() || r.dono_disse.trim() || r.dado_mostra.trim(),
    );
    const saved = await upsert.mutateAsync({
      id: artifact?.id,
      cycle_id: cycleId,
      artifact_type: "matriz_coerencia",
      content: { rows: filled } as Record<string, unknown>,
      status,
    });
    if (status === "review") await sign.mutateAsync(saved.id);
  }

  if (isLoading) return <Skeleton className="h-64 w-full" />;

  return (
    <div className="space-y-4">
      <CorePanel
        icon={GitCompareArrows}
        title="Matriz de Coerência"
        description="Confronte o que o dono disse com o que os dados mostram. Use para detectar pontos de percepção vs. realidade."
        action={isSigned ? <FinalizadaChip /> : undefined}
      >
        <div className="-mx-5 overflow-x-auto px-5">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="min-w-[120px]">Tópico</TableHead>
                <TableHead className="min-w-[200px]">Dono disse</TableHead>
                <TableHead className="min-w-[200px]">Dado mostra</TableHead>
                <TableHead className="min-w-[140px]">Divergência</TableHead>
                <TableHead className="min-w-[200px]">Observação</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell>
                    <Textarea
                      rows={2}
                      disabled={isSigned}
                      value={r.topic}
                      onChange={(e) =>
                        updateRow(r.id, { topic: e.target.value })
                      }
                      placeholder="Ex.: Taxa de conversão"
                    />
                  </TableCell>
                  <TableCell>
                    <Textarea
                      rows={2}
                      disabled={isSigned}
                      value={r.dono_disse}
                      onChange={(e) =>
                        updateRow(r.id, { dono_disse: e.target.value })
                      }
                    />
                  </TableCell>
                  <TableCell>
                    <Textarea
                      rows={2}
                      disabled={isSigned}
                      value={r.dado_mostra}
                      onChange={(e) =>
                        updateRow(r.id, { dado_mostra: e.target.value })
                      }
                    />
                  </TableCell>
                  <TableCell>
                    <Select
                      disabled={isSigned}
                      value={r.divergencia}
                      onValueChange={(v) =>
                        updateRow(r.id, {
                          divergencia: v as CoherenceRow["divergencia"],
                        })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="alinhado">Alinhado</SelectItem>
                        <SelectItem value="parcial">
                          Parcialmente alinhado
                        </SelectItem>
                        <SelectItem value="divergente">Divergente</SelectItem>
                      </SelectContent>
                    </Select>
                  </TableCell>
                  <TableCell>
                    <Textarea
                      rows={2}
                      disabled={isSigned}
                      value={r.observacao}
                      onChange={(e) =>
                        updateRow(r.id, { observacao: e.target.value })
                      }
                    />
                  </TableCell>
                  <TableCell>
                    <Button
                      variant="ghost"
                      size="icon"
                      disabled={isSigned}
                      onClick={() => removeRow(r.id)}
                      aria-label="Remover linha"
                    >
                      <Trash2 className="h-4 w-4 text-muted-foreground" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        {!isSigned ? (
          <div className="pt-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setRows((rs) => [...rs, emptyCoherenceRow()])}
            >
              <Plus className="h-4 w-4 mr-1" /> Adicionar linha
            </Button>
          </div>
        ) : null}
      </CorePanel>

      {!isSigned ? (
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            variant="outline"
            onClick={() => save("draft")}
            disabled={upsert.isPending}
          >
            {upsert.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin mr-2" />
            ) : (
              <Save className="h-4 w-4 mr-2" />
            )}
            Salvar rascunho
          </Button>
          <Button
            onClick={() => save("review")}
            disabled={upsert.isPending || sign.isPending}
          >
            <Send className="h-4 w-4 mr-2" /> Finalizar matriz
          </Button>
        </div>
      ) : null}
    </div>
  );
}

// ── Matriz de Validação: "dono × líder × dado × realidade" ────────────

interface ValidationRow {
  id: string;
  pilar: Pilar;
  dono_disse: string;
  lider_disse: string;
  dado_mostra: string;
  realidade: string;
  conclusao: string;
}

function emptyValidationRow(): ValidationRow {
  return {
    id: crypto.randomUUID(),
    pilar: "receita",
    dono_disse: "",
    lider_disse: "",
    dado_mostra: "",
    realidade: "",
    conclusao: "",
  };
}

function ValidationMatrix({ cycleId }: { cycleId: string }) {
  const { data: artifact, isLoading } = useArtifactByType(
    cycleId,
    "matriz_validacao",
  );
  const upsert = useUpsertArtifact();
  const sign = useSignArtifact();
  const [rows, setRows] = useState<ValidationRow[]>([emptyValidationRow()]);
  const isSigned = artifact?.status === "signed";

  useEffect(() => {
    if (artifact?.content && typeof artifact.content === "object") {
      const content = artifact.content as { rows?: ValidationRow[] };
      if (content.rows && content.rows.length > 0) setRows(content.rows);
    }
  }, [artifact?.id]);

  function updateRow(id: string, patch: Partial<ValidationRow>) {
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }
  function removeRow(id: string) {
    setRows((rs) => (rs.length === 1 ? rs : rs.filter((r) => r.id !== id)));
  }

  async function save(status: "draft" | "review" = "draft") {
    const filled = rows.filter((r) =>
      [r.dono_disse, r.lider_disse, r.dado_mostra, r.realidade].some((v) =>
        v.trim(),
      ),
    );
    const saved = await upsert.mutateAsync({
      id: artifact?.id,
      cycle_id: cycleId,
      artifact_type: "matriz_validacao",
      content: { rows: filled } as Record<string, unknown>,
      status,
    });
    if (status === "review") await sign.mutateAsync(saved.id);
  }

  if (isLoading) return <Skeleton className="h-64 w-full" />;

  return (
    <div className="space-y-4">
      <CorePanel
        icon={ShieldCheck}
        title="Matriz de Validação"
        description="Cruze as versões: dono, líder, dado e realidade observada. A conclusão vira insumo para a Fase 2 (Diagnóstico)."
        action={isSigned ? <FinalizadaChip /> : undefined}
      >
        <div className="-mx-5 overflow-x-auto px-5">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="min-w-[120px]">Pilar</TableHead>
                <TableHead className="min-w-[160px]">Dono disse</TableHead>
                <TableHead className="min-w-[160px]">Líder disse</TableHead>
                <TableHead className="min-w-[160px]">Dado mostra</TableHead>
                <TableHead className="min-w-[160px]">Realidade</TableHead>
                <TableHead className="min-w-[160px]">Conclusão</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell>
                    <Select
                      disabled={isSigned}
                      value={r.pilar}
                      onValueChange={(v) =>
                        updateRow(r.id, { pilar: v as Pilar })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {(Object.keys(PILAR_LABELS) as Pilar[]).map((p) => (
                          <SelectItem key={p} value={p}>
                            {PILAR_LABELS[p]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </TableCell>
                  <TableCell>
                    <Textarea
                      rows={2}
                      disabled={isSigned}
                      value={r.dono_disse}
                      onChange={(e) =>
                        updateRow(r.id, { dono_disse: e.target.value })
                      }
                    />
                  </TableCell>
                  <TableCell>
                    <Textarea
                      rows={2}
                      disabled={isSigned}
                      value={r.lider_disse}
                      onChange={(e) =>
                        updateRow(r.id, { lider_disse: e.target.value })
                      }
                    />
                  </TableCell>
                  <TableCell>
                    <Textarea
                      rows={2}
                      disabled={isSigned}
                      value={r.dado_mostra}
                      onChange={(e) =>
                        updateRow(r.id, { dado_mostra: e.target.value })
                      }
                    />
                  </TableCell>
                  <TableCell>
                    <Textarea
                      rows={2}
                      disabled={isSigned}
                      value={r.realidade}
                      onChange={(e) =>
                        updateRow(r.id, { realidade: e.target.value })
                      }
                    />
                  </TableCell>
                  <TableCell>
                    <Textarea
                      rows={2}
                      disabled={isSigned}
                      value={r.conclusao}
                      onChange={(e) =>
                        updateRow(r.id, { conclusao: e.target.value })
                      }
                    />
                  </TableCell>
                  <TableCell>
                    <Button
                      variant="ghost"
                      size="icon"
                      disabled={isSigned}
                      onClick={() => removeRow(r.id)}
                    >
                      <Trash2 className="h-4 w-4 text-muted-foreground" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        {!isSigned ? (
          <div className="pt-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setRows((rs) => [...rs, emptyValidationRow()])}
            >
              <Plus className="h-4 w-4 mr-1" /> Adicionar linha
            </Button>
          </div>
        ) : null}
      </CorePanel>

      {!isSigned ? (
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            variant="outline"
            onClick={() => save("draft")}
            disabled={upsert.isPending}
          >
            {upsert.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin mr-2" />
            ) : (
              <Save className="h-4 w-4 mr-2" />
            )}
            Salvar rascunho
          </Button>
          <Button
            onClick={() => save("review")}
            disabled={upsert.isPending || sign.isPending}
          >
            <Send className="h-4 w-4 mr-2" /> Finalizar matriz
          </Button>
        </div>
      ) : null}
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────

export default function MatrizesPage() {
  const { engagementId } = useParams<{ engagementId: string }>();
  const { isStaff } = useCoreRole();
  const { data: cycle, isLoading: cycleLoading } = useActiveCycle(engagementId);

  // Enforce staff-only view, but Layout already redirects non-access.
  // For owners/leaders, show a friendly message.

  if (cycleLoading) return <Skeleton className="h-96 w-full" />;
  if (!cycle) {
    return <p className="text-muted-foreground">Ciclo ativo não encontrado.</p>;
  }

  if (!isStaff) {
    return (
      <CoreEmptyState className="max-w-lg">
        Estas matrizes são preenchidas pelo consultor. Você pode acompanhar o
        progresso na página de artefatos.
      </CoreEmptyState>
    );
  }

  return (
    <div className="space-y-6">
      {/* Ferramenta do consultor dentro da empresa — o link de volta é o da
          barra da empresa, não do header. */}
      <CorePageHeader
        fase="imersao"
        title="Matrizes de Coerência e Validação"
        description="Consolidação das entrevistas da Imersão: o que o dono e os líderes disseram, cruzado com os dados. Ferramentas exclusivas do consultor."
      />

      <Tabs defaultValue="coerencia">
        <TabsList className="h-auto flex-wrap">
          <TabsTrigger value="coerencia">Matriz de Coerência</TabsTrigger>
          <TabsTrigger value="validacao">Matriz de Validação</TabsTrigger>
        </TabsList>
        <TabsContent value="coerencia" className="pt-6">
          <CoherenceMatrix cycleId={cycle.id} />
        </TabsContent>
        <TabsContent value="validacao" className="pt-6">
          <ValidationMatrix cycleId={cycle.id} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

