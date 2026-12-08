import { useState, useEffect } from "react";
import { useEngagement } from "@/hooks/core/useEngagements";
import {
  useArtifact,
  useUpsertArtifact,
  useSignArtifact,
  useReopenArtifact,
} from "@/hooks/core/useArtifacts";
import { useCoreRole } from "@/hooks/core/useCoreRole";
import { useAuthContext } from "@/contexts/AuthContext";
import { useRegenerateCoreAta } from "@/hooks/core/useRegenerateCoreAta";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/core/ui/dense";
import { CoreEmptyState, CorePanel } from "@/components/core/ui/CorePanel";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Download,
  Loader2,
  Save,
  CheckCircle2,
  RefreshCw,
  Unlock,
  Sparkles,
  CalendarDays,
  PenLine,
} from "lucide-react";
import { AtaQuinzenalPdf } from "@/components/core/pdf/AtaQuinzenalPdf";
import { downloadPdf } from "@/components/core/pdf/pdf-base";

export interface AtaContent {
  data_reuniao: string; // yyyy-mm-dd
  resumo_reuniao: string;
  participantes: string;
  revisao_ultima_quinzena: string;
  analise_indicadores: string;
  diagnostico_desvios: string;
  acoes_proxima_quinzena: string;
  bloqueios: string;
}

function empty(): AtaContent {
  return {
    data_reuniao: new Date().toISOString().slice(0, 10),
    resumo_reuniao: "",
    participantes: "",
    revisao_ultima_quinzena: "",
    analise_indicadores: "",
    diagnostico_desvios: "",
    acoes_proxima_quinzena: "",
    bloqueios: "",
  };
}

const FIELDS: Array<{
  key: keyof AtaContent;
  label: string;
  hint: string;
  rows?: number;
}> = [
  {
    key: "resumo_reuniao",
    label: "Resumo da reunião",
    hint: "O que foi realmente conversado — temas, decisões, números e contexto.",
    rows: 10,
  },
  {
    key: "participantes",
    label: "Participantes",
    hint: "Quem esteve presente (consultor, dono, owners, líderes).",
    rows: 2,
  },
  {
    key: "revisao_ultima_quinzena",
    label: "Revisão da última quinzena",
    hint: "O que foi entregue desde o último encontro.",
    rows: 4,
  },
  {
    key: "analise_indicadores",
    label: "Análise de indicadores",
    hint: "KPIs atualizados, tendências, alertas.",
    rows: 4,
  },
  {
    key: "diagnostico_desvios",
    label: "Diagnóstico do que não saiu como previsto",
    hint: "Percepção × padrão × causa.",
    rows: 4,
  },
  {
    key: "acoes_proxima_quinzena",
    label: "Ações da próxima quinzena",
    hint: "Cada ação com dono + prazo.",
    rows: 4,
  },
  {
    key: "bloqueios",
    label: "Bloqueios",
    hint: "O que depende do dono, o que depende de fora.",
    rows: 3,
  },
];

interface CoreAtaEditorProps {
  ataId: string;
  engagementId: string | undefined;
  /** Chamado após Aprovar com sucesso — o modal usa pra fechar; a página ignora. */
  onApproved?: () => void;
}

/**
 * Editor de Ata Quinzenal (artifact CORE `ata_quinzenal`) — reusado tanto pela
 * página `AtaQuinzenalPage` quanto pelo modal `CoreAtaReviewDialog` da aba Atas.
 * Carrega a ata por id, edita os campos, salva rascunho, aprova (assina) e
 * reabre. Gate de staff igual à página (atas são revisadas pela equipe BRL).
 */
export function CoreAtaEditor({
  ataId,
  engagementId,
  onApproved,
}: CoreAtaEditorProps) {
  const { isStaff } = useCoreRole();
  const { isCS } = useAuthContext();
  // CS é staff porém somente-leitura — vê a ata, não edita/aprova/regenera.
  const canEdit = isStaff && !isCS;
  const { data: engagement } = useEngagement(engagementId);
  const {
    data: existingAta,
    isLoading: ataLoading,
    refetch,
  } = useArtifact(ataId);

  const upsert = useUpsertArtifact();
  const sign = useSignArtifact();
  const reopen = useReopenArtifact();
  const regenerate = useRegenerateCoreAta(
    (existingAta?.cycle_id as string | undefined) ?? undefined,
  );

  const [state, setState] = useState<AtaContent>(empty());
  const isSigned = existingAta?.status === "signed";
  const readOnly = isSigned || !canEdit;
  // Source meeting that produced this ata (column or content fallback) —
  // needed to regenerate it from the transcript.
  const sourceMeetingId =
    (existingAta as { source_meeting_id?: string | null } | null)
      ?.source_meeting_id ??
    (existingAta?.content as { source_meeting_id?: string } | null)
      ?.source_meeting_id ??
    null;
  // Rascunho de IA sempre traz `ai_original`; sem ele, a ata foi aberta em
  // branco pelo consultor (transcrição que não veio ou reunião fora da plataforma).
  const manual = !(
    existingAta as { content?: { ai_original?: unknown } | null } | null
  )?.content?.ai_original;

  useEffect(() => {
    if (existingAta?.content && typeof existingAta.content === "object") {
      setState({ ...empty(), ...(existingAta.content as Partial<AtaContent>) });
    }
  }, [existingAta?.id]);

  if (!isStaff) {
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">
        As atas das reuniões são revisadas e aprovadas pela equipe BRL.
      </p>
    );
  }

  if (ataLoading) return <Skeleton className="h-96 w-full" />;

  if (!existingAta) {
    return (
      <CoreEmptyState icon={Sparkles} title="Ata não encontrada">
        Cada ata é rascunhada a partir da transcrição da reunião. Quando a
        transcrição estiver pronta, a ata aparece aqui para revisão e
        aprovação.
      </CoreEmptyState>
    );
  }

  /** Persist the current edits as a draft (preserving AI metadata in content). */
  async function persistDraft() {
    if (!existingAta) return null;
    const mergedContent = {
      ...(existingAta.content as Record<string, unknown>),
      ...state,
    };
    return upsert.mutateAsync({
      id: existingAta.id,
      cycle_id: existingAta.cycle_id,
      artifact_type: "ata_quinzenal",
      title: existingAta.title ?? `Ata — ${state.data_reuniao}`,
      content: mergedContent,
      status: "draft",
    });
  }

  async function handleApprove() {
    const saved = await persistDraft();
    if (saved) {
      await sign.mutateAsync(saved.id);
      onApproved?.();
    }
  }

  /** Re-draft this ata from the transcript and refresh the visible fields. */
  async function handleRegenerate() {
    if (!sourceMeetingId || !existingAta) return;
    const fresh = await regenerate.mutateAsync({
      meetingId: sourceMeetingId,
      ataId: existingAta.id,
    });
    const content = (fresh?.content ?? (await refetch()).data?.content) as
      | Partial<AtaContent>
      | undefined;
    if (content) setState({ ...empty(), ...content });
  }

  const companyName = engagement?.company_name ?? "Empresa";
  const busy =
    upsert.isPending ||
    sign.isPending ||
    reopen.isPending ||
    regenerate.isPending;

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-start justify-between gap-3 pr-8">
        <div className="min-w-0 space-y-1">
          <h2 className="text-lg font-semibold leading-snug">
            {existingAta.title ?? "Ata da Reunião"}
          </h2>
          {manual ? (
            <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
              <PenLine className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
              Escrita manualmente — registre o que foi tratado e aprove para o
              cliente ver.
            </p>
          ) : (
            <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
              <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
              Gerada automaticamente a partir da transcrição — revise e aprove.
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isSigned ? (
            <Chip tone="green">
              <CheckCircle2 className="h-3 w-3" /> Aprovada
            </Chip>
          ) : (
            <Chip tone="neutral">Rascunho</Chip>
          )}
          {isSigned ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                downloadPdf(
                  <AtaQuinzenalPdf
                    empresa={companyName}
                    dataReuniao={state.data_reuniao}
                    content={state}
                  />,
                  `ata-${state.data_reuniao}-${companyName
                    .replace(/\s+/g, "-")
                    .toLowerCase()}`,
                )
              }
            >
              <Download className="h-4 w-4 mr-2" /> Baixar PDF
            </Button>
          ) : null}
        </div>
      </header>

      <CorePanel icon={CalendarDays} title="Data da reunião">
        <Input
          type="date"
          value={state.data_reuniao}
          disabled={readOnly}
          onChange={(e) =>
            setState((s) => ({ ...s, data_reuniao: e.target.value }))
          }
          className="max-w-xs"
        />
      </CorePanel>

      {FIELDS.map((f) => (
        <CorePanel key={f.key} title={f.label} description={f.hint}>
          <Textarea
            rows={f.rows ?? 3}
            disabled={readOnly}
            value={state[f.key]}
            onChange={(e) =>
              setState((s) => ({ ...s, [f.key]: e.target.value }))
            }
          />
        </CorePanel>
      ))}

      {canEdit ? (
      <div className="sticky bottom-0 flex flex-wrap justify-end gap-2 rounded-xl border border-border bg-card/95 p-3 shadow-lg backdrop-blur-sm">
        {isSigned ? (
          <Button
            variant="outline"
            onClick={() => reopen.mutateAsync(existingAta.id)}
            disabled={busy}
          >
            {reopen.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin mr-2" />
            ) : (
              <Unlock className="h-4 w-4 mr-2" />
            )}
            Reabrir para editar
          </Button>
        ) : (
          <>
            {sourceMeetingId ? (
              <Button
                variant="ghost"
                onClick={handleRegenerate}
                disabled={busy}
                title="Regerar o resumo e as seções a partir da transcrição"
                className="mr-auto"
              >
                {regenerate.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : (
                  <RefreshCw className="h-4 w-4 mr-2" />
                )}
                Regenerar
              </Button>
            ) : null}
            <Button variant="outline" onClick={persistDraft} disabled={busy}>
              {upsert.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : (
                <Save className="h-4 w-4 mr-2" />
              )}
              Salvar rascunho
            </Button>
            <Button onClick={handleApprove} disabled={busy}>
              {sign.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : (
                <CheckCircle2 className="h-4 w-4 mr-2" />
              )}
              Aprovar
            </Button>
          </>
        )}
      </div>
      ) : null}
    </div>
  );
}
