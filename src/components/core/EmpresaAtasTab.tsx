import { useState } from "react";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SkeletonRows } from "@/components/shared/Skeletons";
import { Chip } from "@/components/core/ui/dense";
import { CoreEmptyState } from "@/components/core/ui/CorePanel";
import {
  Pencil,
  CheckCircle2,
  Clock,
  FileText,
  Loader2,
  PenLine,
  Plus,
  RefreshCw,
  Unlock,
} from "lucide-react";
import {
  useArtifacts,
  useCreateManualAta,
  useSignArtifact,
  useReopenArtifact,
  type Artifact,
} from "@/hooks/core/useArtifacts";
import { useRegenerateCoreAta } from "@/hooks/core/useRegenerateCoreAta";
import { useAuthContext } from "@/contexts/AuthContext";
import { CoreAtaReviewDialog } from "@/components/core/CoreAtaReviewDialog";
import type { AtaContent } from "@/components/core/CoreAtaEditor";
import { KIND_LABELS } from "@/lib/core/meeting-labels";

interface MeetingLike {
  id: string;
  kind: string;
  session_date: string;
  cycle_id: string | null;
  transcript_status?: string | null;
  status?: string | null;
}

interface EmpresaAtasTabProps {
  engagementId: string | undefined;
  cycleId: string | null;
  meetings: MeetingLike[];
}

/** Ata de reunião fora da plataforma: o tipo fica no content (não há core.meetings). */
type AtaContentExterna = AtaContent & { tipo_reuniao?: string };

function sourceMeetingId(ata: Artifact): string | null {
  const col = (ata as { source_meeting_id?: string | null }).source_meeting_id;
  if (col) return col;
  const content = ata.content as { source_meeting_id?: string } | null;
  return content?.source_meeting_id ?? null;
}

const TRANSCRIPT_LABELS: Record<string, string> = {
  processing: "Transcrição processando",
  not_available: "Sem transcrição",
  failed: "Falha ao buscar transcrição",
};

/**
 * Lista as reuniões do ciclo ainda sem ata. Para reunião passada cuja
 * transcrição não veio (not_available/failed), oferece escrever a ata
 * manualmente — o consultor registra o que aconteceu e aprova, sem depender
 * do pipeline de transcrição.
 */
function AwaitingMeetingsList({
  meetings,
  cycleId,
  onCreated,
}: {
  meetings: MeetingLike[];
  cycleId: string;
  onCreated: (ataId: string) => void;
}) {
  const createManual = useCreateManualAta();
  const todayIso = format(new Date(), "yyyy-MM-dd");

  if (meetings.length === 0) return null;

  return (
    <div className="space-y-2 pt-2">
      <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
        <Clock className="h-3.5 w-3.5" />
        {meetings.length} reunião(ões) ainda sem ata
      </p>
      <ul className="divide-y divide-border rounded-xl border border-border bg-card">
        {meetings.map((m) => {
          const isPast = m.session_date < todayIso;
          // Transcrição ainda pode chegar (futura, processando ou aguardando
          // primeiro poll) → só espera. Sem perspectiva de transcrição
          // (not_available/failed em reunião passada) → ata manual.
          const canWriteManual =
            isPast &&
            m.transcript_status !== "ready" &&
            m.transcript_status !== "processing";
          const statusLabel = m.transcript_status
            ? TRANSCRIPT_LABELS[m.transcript_status] ?? null
            : isPast
              ? "Aguardando transcrição"
              : null;
          return (
            <li
              key={m.id}
              className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5"
            >
              <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                <span className="font-medium">
                  {KIND_LABELS[m.kind] ?? "Reunião"}
                </span>{" "}
                <span className="tabular-nums text-muted-foreground">
                  · {format(parseISO(m.session_date), "dd/MM/yyyy", { locale: ptBR })}
                </span>
                {statusLabel ? <Chip tone="neutral">{statusLabel}</Chip> : null}
              </div>
              {canWriteManual ? (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={createManual.isPending}
                  onClick={() =>
                    createManual.mutate(
                      {
                        cycle_id: cycleId,
                        meeting_id: m.id,
                        session_date: m.session_date,
                        kind_label: KIND_LABELS[m.kind],
                      },
                      { onSuccess: (ata) => onCreated(ata.id) },
                    )
                  }
                  title="A transcrição não veio — escreva a ata manualmente e aprove para liberar ao cliente."
                >
                  <PenLine className="h-3.5 w-3.5 mr-1.5" />
                  Escrever ata manualmente
                </Button>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Tipos oferecidos ao adicionar a ata de uma reunião fora da plataforma. */
const TIPOS_ATA_EXTERNA = [
  "reuniao_quinzenal",
  "devolutiva",
  "consolidacao",
  "entrevista_dono",
  "entrevista_lider",
  "other",
] as const;

/**
 * Abre uma ata em branco para uma reunião feita fora da plataforma
 * (presencial, telefone, outra ferramenta) — sem linha em core.meetings. Só
 * pede tipo e data; o conteúdo é escrito no editor, que abre em seguida.
 */
function AdicionarAtaDialog({
  open,
  onOpenChange,
  cycleId,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  cycleId: string;
  onCreated: (ataId: string) => void;
}) {
  const createManual = useCreateManualAta();
  const hoje = format(new Date(), "yyyy-MM-dd");
  const [tipo, setTipo] = useState<string>("reuniao_quinzenal");
  const [data, setData] = useState(hoje);
  const [erro, setErro] = useState<string | null>(null);

  function fechar(o: boolean) {
    if (createManual.isPending) return;
    if (!o) {
      setTipo("reuniao_quinzenal");
      setData(format(new Date(), "yyyy-MM-dd"));
      setErro(null);
    }
    onOpenChange(o);
  }

  function criar() {
    if (!data) return setErro("Informe a data da reunião.");
    if (data > hoje) return setErro("A data da reunião não pode estar no futuro.");
    setErro(null);
    createManual.mutate(
      {
        cycle_id: cycleId,
        meeting_id: null,
        session_date: data,
        kind: tipo,
        kind_label: KIND_LABELS[tipo],
      },
      {
        onSuccess: (ata) => {
          fechar(false);
          onCreated(ata.id);
        },
      },
    );
  }

  return (
    <Dialog open={open} onOpenChange={fechar}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Adicionar ata</DialogTitle>
          <DialogDescription>
            Para reunião feita fora da plataforma. A ata abre em branco: escreva
            o que foi tratado e aprove para o cliente ver.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="ata-manual-tipo">Tipo da reunião</Label>
            <Select value={tipo} onValueChange={setTipo}>
              <SelectTrigger id="ata-manual-tipo">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TIPOS_ATA_EXTERNA.map((k) => (
                  <SelectItem key={k} value={k}>
                    {KIND_LABELS[k]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ata-manual-data">Data da reunião</Label>
            <Input
              id="ata-manual-data"
              type="date"
              value={data}
              max={hoje}
              onChange={(e) => setData(e.target.value)}
            />
          </div>
          {erro ? (
            <p role="alert" className="text-sm text-destructive">
              {erro}
            </p>
          ) : null}
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => fechar(false)}
            disabled={createManual.isPending}
          >
            Cancelar
          </Button>
          <Button onClick={criar} disabled={createManual.isPending}>
            {createManual.isPending ? (
              <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
            ) : (
              <PenLine className="h-4 w-4 mr-1.5" />
            )}
            Criar e escrever
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Atas tab for a company — lists the meeting ATAs of the active cycle so staff
 * can review, approve and reopen them. Most are drafted by the transcript
 * poller; "Adicionar ata" opens a blank one for a meeting held outside the
 * platform, and the awaiting list does the same for a meeting whose
 * transcript never came.
 */
export function EmpresaAtasTab({
  engagementId,
  cycleId,
  meetings,
}: EmpresaAtasTabProps) {
  const { data: atas, isLoading } = useArtifacts(cycleId ?? undefined, {
    artifact_type: "ata_quinzenal",
  });
  const sign = useSignArtifact();
  const reopen = useReopenArtifact();
  const regenerate = useRegenerateCoreAta(cycleId ?? undefined);
  const { isCS } = useAuthContext();
  const [reviewAtaId, setReviewAtaId] = useState<string | null>(null);
  const [adicionando, setAdicionando] = useState(false);
  // CS é somente-leitura no editor — abrir uma ata em branco não serviria.
  const canWrite = !isCS;

  if (!cycleId) {
    return (
      <CoreEmptyState icon={FileText} className="mt-4">
        Sem ciclo ativo — atas aparecem aqui assim que as reuniões tiverem
        transcrição.
      </CoreEmptyState>
    );
  }

  if (isLoading) {
    return (
      <SkeletonRows
        rows={4}
        className="space-y-3 pt-4"
        rowClassName="h-[68px] rounded-xl"
        label="Carregando atas"
      />
    );
  }

  const meetingsById = new Map(meetings.map((m) => [m.id, m]));
  const ataMeetingIds = new Set(
    (atas ?? []).map((a) => sourceMeetingId(a)).filter(Boolean) as string[],
  );
  // Data da reunião de cada ata: a da agenda, ou a escrita na própria ata
  // (reunião fora da plataforma). A lista vai da mais recente para a mais antiga.
  const dataDaAta = (ata: Artifact) => {
    const mid = sourceMeetingId(ata);
    return (
      (mid ? meetingsById.get(mid)?.session_date : null) ??
      (ata.content as Partial<AtaContentExterna> | null)?.data_reuniao ??
      null
    );
  };
  const atasList: Artifact[] = [...(atas ?? [])].sort((a, b) =>
    (dataDaAta(b) ?? "").localeCompare(dataDaAta(a) ?? ""),
  );

  // Cycle meetings still without an ata (transcript not ready yet) — surfaced
  // so staff can see the pipeline is pending.
  const awaiting = meetings.filter(
    (m) =>
      m.cycle_id === cycleId &&
      m.status !== "cancelled" &&
      !ataMeetingIds.has(m.id) &&
      m.transcript_status !== "ready",
  );

  return (
    <div className="space-y-3 pt-4">
      {canWrite ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            Reunião feita fora da plataforma? Adicione a ata e escreva o que foi
            tratado.
          </p>
          <Button onClick={() => setAdicionando(true)}>
            <Plus className="h-4 w-4 mr-1.5" /> Adicionar ata
          </Button>
        </div>
      ) : null}

      {atasList.length === 0 ? (
        <CoreEmptyState icon={FileText} title="Nenhuma ata ainda">
          As atas são geradas automaticamente quando a transcrição de cada
          reunião fica pronta.
        </CoreEmptyState>
      ) : (
        atasList.map((ata) => {
          const mid = sourceMeetingId(ata);
          const meeting = mid ? meetingsById.get(mid) : null;
          const externa = (ata.content as Partial<AtaContentExterna> | null)
            ?.tipo_reuniao;
          const isSigned = ata.status === "signed";
          const data = dataDaAta(ata);
          const dateStr = data
            ? format(parseISO(data), "dd/MM/yyyy", { locale: ptBR })
            : null;
          const origem = meeting
            ? `${KIND_LABELS[meeting.kind] ?? "Reunião"} · ${dateStr}`
            : externa && dateStr
              ? `${KIND_LABELS[externa] ?? "Reunião"} · ${dateStr} · fora da plataforma`
              : "Reunião de origem indisponível";

          return (
            <div
              key={ata.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3"
            >
              <div className="flex min-w-0 flex-1 items-start gap-3">
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                    isSigned
                      ? "bg-emerald-500/10 text-emerald-400"
                      : "bg-primary/10 text-primary"
                  }`}
                >
                  <FileText className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <div className="flex min-w-0 items-center gap-2">
                    <p className="truncate text-sm font-medium">{ata.title}</p>
                    {isSigned ? (
                      <Chip tone="green">Aprovada</Chip>
                    ) : (
                      <Chip tone="neutral">Rascunho</Chip>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">{origem}</p>
                </div>
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-2">
                {isSigned ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => reopen.mutate(ata.id)}
                    disabled={reopen.isPending}
                  >
                    <Unlock className="h-3.5 w-3.5 mr-1.5" /> Reabrir
                  </Button>
                ) : (
                  <>
                    {mid ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          regenerate.mutate({ meetingId: mid, ataId: ata.id })
                        }
                        disabled={regenerate.isPending}
                        title="Regenerar o rascunho a partir da transcrição"
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 mr-1.5 ${regenerate.isPending ? "animate-spin" : ""}`}
                        />
                        Regenerar
                      </Button>
                    ) : null}
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => sign.mutate(ata.id)}
                      disabled={sign.isPending}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 mr-1.5" /> Aprovar
                    </Button>
                  </>
                )}
                <Button size="sm" onClick={() => setReviewAtaId(ata.id)}>
                  <Pencil className="h-3.5 w-3.5 mr-1.5" /> Revisar
                </Button>
              </div>
            </div>
          );
        })
      )}

      <AwaitingMeetingsList
        meetings={awaiting}
        cycleId={cycleId}
        onCreated={setReviewAtaId}
      />

      {canWrite ? (
        <AdicionarAtaDialog
          open={adicionando}
          onOpenChange={setAdicionando}
          cycleId={cycleId}
          onCreated={setReviewAtaId}
        />
      ) : null}

      {reviewAtaId ? (
        <CoreAtaReviewDialog
          open
          onOpenChange={(o) => {
            if (!o) setReviewAtaId(null);
          }}
          ataId={reviewAtaId}
          engagementId={engagementId}
        />
      ) : null}
    </div>
  );
}
