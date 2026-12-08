/**
 * A prova de execução de uma tarefa do Plano — os diálogos que o quadro abre:
 *
 *   ProveTaskButton         o líder responsável envia/edita a prova
 *   ViewEvidenceDialog      o consultor revisa e aprova ou rejeita
 *   RejectionHistoryDialog  o histórico de rejeições (leitura, para todos)
 *
 * Saíram do `KanbanPage` para que o quadro do staff e o do cliente
 * (`components/core/cliente/PlanoDoCliente`) abram os mesmos diálogos.
 */
import { useEffect, useState } from "react";
import {
  useSubmitTaskEvidence,
  useReviewTaskEvidence,
  type PlanActionProgress,
  type EvidenceRejection,
} from "@/hooks/core/usePlanProgress";
import { useAuthContext } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  AlertCircle,
  AlertTriangle,
  Ban,
  Check,
  Eye,
  FileText,
  History,
  Link2,
  Loader2,
  Paperclip,
  Send,
  ShieldCheck,
  Upload,
  X,
} from "lucide-react";
import { PILAR_LABELS, type Pilar } from "@/lib/core-methodology";
import { estadoDaProva } from "@/lib/core/tarefas-do-plano";
import { EVIDENCE_STATUS_META } from "./evidenceStatusMeta";
import { cn } from "@/lib/utils";
import {
  uploadCoreFile,
  getCoreDocumentSignedUrl,
} from "@/lib/core-document-upload";

// Tipos e limite aceitos no upload de prova de execução (mesmo conjunto
// usado nos demais uploads de evidência do app).
const EVIDENCE_ACCEPTED_TYPES = [
  "application/pdf",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "image/jpeg",
  "image/png",
  "image/webp",
];
const EVIDENCE_MAX_FILE_SIZE = 50 * 1024 * 1024; // 50MB

function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDateTime(iso: string | null | undefined) {
  if (!iso) return null;
  return new Date(iso).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * Resolve uma signed URL fresca para um arquivo gravado no bucket
 * `core-documents` (path em `evidence_file_paths`). Retorna null enquanto
 * carrega ou quando não há path.
 */
function useSignedFileUrl(path: string | null | undefined) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    if (path) {
      getCoreDocumentSignedUrl(path).then((u) => {
        if (active) setUrl(u);
      });
    } else {
      setUrl(null);
    }
    return () => {
      active = false;
    };
  }, [path]);
  return url;
}

/** Um link "Ver arquivo N" para um path de prova, com signed URL fresca. */
function EvidenceFileLink({
  path,
  index,
}: {
  path: string;
  index: number;
}) {
  const url = useSignedFileUrl(path);
  if (!url) {
    return (
      <span className="inline-flex items-center gap-1 text-muted-foreground">
        <Loader2 className="h-3 w-3 animate-spin" /> Carregando arquivo…
      </span>
    );
  }
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-1 text-emerald-400 hover:underline"
    >
      <FileText className="h-3 w-3" /> Ver arquivo {index + 1}
    </a>
  );
}

/**
 * Linha de um arquivo de prova já salvo, dentro do dialog de envio —
 * mostra um link "Ver" (signed URL) e um botão para removê-lo.
 */
function ExistingFileRow({
  path,
  index,
  onRemove,
  disabled,
}: {
  path: string;
  index: number;
  onRemove: () => void;
  disabled: boolean;
}) {
  const url = useSignedFileUrl(path);
  return (
    <div className="flex items-center gap-2 rounded-md border bg-muted/40 p-2.5">
      <Paperclip className="h-4 w-4 text-primary shrink-0" />
      <div className="min-w-0 flex-1">
        {url ? (
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            className="block truncate text-sm text-primary hover:underline"
          >
            Arquivo {index + 1}
          </a>
        ) : (
          <span className="inline-flex items-center gap-1 text-sm text-muted-foreground">
            <Loader2 className="h-3 w-3 animate-spin" /> Carregando…
          </span>
        )}
      </div>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="h-7 text-xs text-destructive hover:text-destructive shrink-0"
        disabled={disabled}
        onClick={onRemove}
      >
        <X className="h-3 w-3 mr-1" /> Remover
      </Button>
    </div>
  );
}

/**
 * Histórico de rejeições da tarefa — cada entrada é o snapshot da prova
 * como estava quando o consultor rejeitou (gravado por trigger no banco).
 * Somente leitura: dono, líder e staff (incl. CS) podem abrir.
 */
export function RejectionHistoryDialog({
  row,
  rejections,
  trigger,
}: {
  row: PlanActionProgress;
  rejections: EvidenceRejection[];
  trigger?: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button
            size="sm"
            variant="ghost"
            className="w-full h-7 text-xs text-muted-foreground hover:text-foreground"
          >
            <History className="h-3 w-3 mr-1.5" /> Histórico de rejeições (
            {rejections.length})
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Histórico de rejeições</DialogTitle>
          <DialogDescription>
            Provas desta tarefa que o consultor rejeitou, da mais recente para
            a mais antiga.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 pt-2 min-w-0">
          <div className="rounded-md border bg-muted/40 p-3 text-xs">
            <p className="font-medium">{row.title}</p>
            <p className="text-muted-foreground mt-0.5">
              {PILAR_LABELS[row.pilar as Pilar]} · Semana {row.week_number}
            </p>
          </div>

          <ol className="space-y-3">
            {rejections.map((r) => (
              <li
                key={r.id}
                className="rounded-md border border-red-500/20 p-3 space-y-2.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 font-medium ${EVIDENCE_STATUS_META.rejected.badge}`}
                  >
                    <AlertTriangle className="h-3 w-3" /> Rejeitada
                  </span>
                  <span className="text-muted-foreground">
                    {formatDateTime(r.rejected_at)}
                    {r.rejected_by_name ? ` · ${r.rejected_by_name}` : ""}
                  </span>
                </div>

                <div>
                  <p className="font-semibold text-red-400">
                    Motivo da rejeição
                  </p>
                  <p className="text-red-400/90 whitespace-pre-wrap break-words">
                    {r.rejection_reason}
                  </p>
                </div>

                <div className="rounded-md bg-muted/40 p-2.5 space-y-2">
                  <p className="font-semibold text-muted-foreground">
                    Prova enviada
                    {r.evidence_submitted_at
                      ? ` em ${formatDateTime(r.evidence_submitted_at)}`
                      : ""}
                  </p>
                  {r.evidence_note ? (
                    <p className="whitespace-pre-wrap break-words">
                      {r.evidence_note}
                    </p>
                  ) : (
                    <p className="italic text-muted-foreground">
                      Sem descrição.
                    </p>
                  )}
                  {(r.evidence_file_paths ?? []).length > 0 ? (
                    <div className="flex flex-col gap-1">
                      {(r.evidence_file_paths ?? []).map((p, i) => (
                        <EvidenceFileLink key={p} path={p} index={i} />
                      ))}
                    </div>
                  ) : null}
                  {r.evidence_url ? (
                    <a
                      href={r.evidence_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-primary hover:underline break-all"
                    >
                      <Link2 className="h-3 w-3 shrink-0" /> {r.evidence_url}
                    </a>
                  ) : null}
                </div>
              </li>
            ))}
          </ol>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Link compacto "Já rejeitada Nx — ver histórico" usado dentro dos dialogs
 * de prova (consultor e líder) para abrir o RejectionHistoryDialog.
 */
function RejectionHistoryInlineLink({
  row,
  rejections,
}: {
  row: PlanActionProgress;
  rejections: EvidenceRejection[];
}) {
  if (rejections.length === 0) return null;
  return (
    <RejectionHistoryDialog
      row={row}
      rejections={rejections}
      trigger={
        <button
          type="button"
          className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground underline-offset-2 hover:underline"
        >
          <History className="h-3 w-3" /> Já rejeitada{" "}
          {rejections.length === 1 ? "1 vez" : `${rejections.length} vezes`} —
          ver histórico
        </button>
      }
    />
  );
}

/**
 * Botão + popup que o consultor abre no card para revisar a prova enviada
 * pelo responsável do pilar: o que ele escreveu, os arquivos e o link.
 * Todos os formatos de prova aparecem juntos, antes de mover p/ Concluído.
 */
export function ViewEvidenceDialog({
  row,
  rejections,
}: {
  row: PlanActionProgress;
  rejections: EvidenceRejection[];
}) {
  const [open, setOpen] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const review = useReviewTaskEvidence();
  const files = row.evidence_file_paths ?? [];
  const status = estadoDaProva(row);
  const meta = status ? EVIDENCE_STATUS_META[status] : null;

  async function decide(decision: "approved" | "rejected") {
    if (decision === "rejected" && !reason.trim()) return;
    await review.mutateAsync({
      id: row.id,
      decision,
      reason: decision === "rejected" ? reason : null,
    });
    setRejecting(false);
    setReason("");
    setOpen(false);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (v) {
          setRejecting(false);
          setReason("");
        }
        if (!review.isPending) setOpen(v);
      }}
    >
      <DialogTrigger asChild>
        <Button size="sm" variant="outline" className="w-full h-8 text-xs">
          <Eye className="h-3 w-3 mr-1.5" /> Ver prova enviada
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Prova de execução</DialogTitle>
          <DialogDescription>
            Enviada pelo responsável do pilar para validação.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 pt-2 min-w-0">
          <div className="rounded-md border bg-muted/40 p-3 text-xs">
            <div className="flex items-start justify-between gap-2">
              <p className="font-medium">{row.title}</p>
              {meta ? (
                <span
                  className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-1.5 py-0.5 text-[11px] font-medium ${meta.badge}`}
                >
                  <meta.Icon className="h-3 w-3" /> {meta.label}
                </span>
              ) : null}
            </div>
            <p className="text-muted-foreground mt-0.5">
              {PILAR_LABELS[row.pilar as Pilar]} · Semana {row.week_number}
            </p>
          </div>

          <RejectionHistoryInlineLink row={row} rejections={rejections} />

          {status === "rejected" && row.evidence_rejection_reason ? (
            <div className="flex items-start gap-2 rounded-md border border-red-500/30 bg-red-500/10 p-2.5">
              <AlertTriangle className="h-4 w-4 text-red-400 mt-0.5 shrink-0" />
              <div className="text-xs">
                <p className="font-medium text-red-400">
                  Você rejeitou esta prova
                </p>
                <p className="text-red-400/90 whitespace-pre-wrap break-words">
                  {row.evidence_rejection_reason}
                </p>
              </div>
            </div>
          ) : null}

          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-muted-foreground">
              O que foi feito
            </p>
            {row.evidence_note ? (
              <p className="text-sm leading-snug whitespace-pre-wrap break-words">
                {row.evidence_note}
              </p>
            ) : (
              <p className="text-sm italic text-muted-foreground">
                Sem descrição.
              </p>
            )}
          </div>

          {files.length > 0 ? (
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-muted-foreground">
                Arquivos ({files.length})
              </p>
              <div className="flex flex-col gap-1.5">
                {files.map((p, i) => (
                  <EvidenceFileLink key={p} path={p} index={i} />
                ))}
              </div>
            </div>
          ) : null}

          {row.evidence_url ? (
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-muted-foreground">
                Link
              </p>
              <a
                href={row.evidence_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-sm text-primary hover:underline break-all"
              >
                <Link2 className="h-3.5 w-3.5 shrink-0" /> {row.evidence_url}
              </a>
            </div>
          ) : null}

          {/* Justificativa da rejeição (revelada ao clicar em Rejeitar). */}
          {rejecting ? (
            <div className="space-y-2">
              <Label htmlFor="reject-reason">
                Motivo da rejeição (o líder vê isto)
              </Label>
              <Textarea
                id="reject-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows={3}
                placeholder="Explique o que precisa ser ajustado para aprovar."
                disabled={review.isPending}
              />
            </div>
          ) : null}
        </div>

        <DialogFooter className="gap-2 sm:gap-2">
          {rejecting ? (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setRejecting(false);
                  setReason("");
                }}
                disabled={review.isPending}
              >
                Voltar
              </Button>
              <Button
                type="button"
                variant="destructive"
                onClick={() => decide("rejected")}
                disabled={review.isPending || !reason.trim()}
              >
                {review.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : (
                  <Ban className="h-4 w-4 mr-2" />
                )}
                Confirmar rejeição
              </Button>
            </>
          ) : (
            <>
              <Button
                type="button"
                variant="outline"
                className="text-destructive hover:text-destructive"
                onClick={() => setRejecting(true)}
                disabled={review.isPending}
              >
                <Ban className="h-4 w-4 mr-2" /> Rejeitar
              </Button>
              <Button
                type="button"
                onClick={() => decide("approved")}
                disabled={review.isPending}
              >
                {review.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : (
                  <Check className="h-4 w-4 mr-2" />
                )}
                Aprovar
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * "Enviar prova" button + dialog. Owner / responsible leader uses this
 * to attach the proof of execution. Per CORE methodology the action
 * does NOT move the card — only the consultor does.
 */
export function ProveTaskButton({
  engagementId,
  row,
  rejections,
}: {
  engagementId: string | undefined;
  row: PlanActionProgress;
  rejections: EvidenceRejection[];
}) {
  const { user } = useAuthContext();
  const submit = useSubmitTaskEvidence();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState(row.evidence_note ?? "");
  // Link externo e arquivos são independentes — todos podem coexistir.
  const [url, setUrl] = useState(row.evidence_url ?? "");
  // Arquivos já salvos (paths no bucket); o líder pode mantê-los ou removê-los.
  // `files` são uploads novos que serão somados aos existentes.
  const [existingFilePaths, setExistingFilePaths] = useState<string[]>(
    row.evidence_file_paths ?? [],
  );
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  function addFiles(list: FileList | null) {
    if (!list || list.length === 0) return;
    const accepted: File[] = [];
    for (const f of Array.from(list)) {
      if (!EVIDENCE_ACCEPTED_TYPES.includes(f.type)) {
        setError(
          `"${f.name}": tipo não suportado. Use PDF, Excel, Word, PowerPoint ou imagens.`,
        );
        return;
      }
      if (f.size > EVIDENCE_MAX_FILE_SIZE) {
        setError(`"${f.name}": arquivo muito grande. O limite é 50MB.`);
        return;
      }
      accepted.push(f);
    }
    setError(null);
    setFiles((prev) => [...prev, ...accepted]);
  }

  // `targetStatus` define o destino: rascunho (não vai p/ avaliação) ou
  // enviar para avaliação do consultor.
  async function submitWith(targetStatus: "draft" | "submitted") {
    setError(null);
    setUploading(true);
    try {
      // Mantém os arquivos existentes (menos os removidos) e soma os novos.
      const uploadedPaths: string[] = [];
      if (files.length > 0) {
        if (!user?.id || !engagementId) {
          throw new Error(
            "Sessão inválida. Recarregue a página e tente novamente.",
          );
        }
        for (const f of files) {
          const safeName =
            f.name
              .normalize("NFKD")
              .replace(/[^\w.-]+/g, "_")
              .replace(/^_+|_+$/g, "")
              .slice(0, 80) || "arquivo";
          // 1ª pasta = auth.uid() (gate de RLS do bucket core-documents).
          const path = `${user.id}/${engagementId}/plan-evidence/${row.id}/${Date.now()}-${safeName}`;
          const { path: stored } = await uploadCoreFile(f, path);
          uploadedPaths.push(stored);
        }
      }

      const finalPaths = [...existingFilePaths, ...uploadedPaths];
      await submit.mutateAsync({
        id: row.id,
        evidence_note: note.trim() || null,
        evidence_url: url.trim() || null,
        evidence_file_paths: finalPaths.length > 0 ? finalPaths : null,
        evidence_status: targetStatus,
      });
      setExistingFilePaths(finalPaths);
      setFiles([]);
      setOpen(false);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Erro ao salvar a prova. Tente novamente.",
      );
    } finally {
      setUploading(false);
    }
  }

  const evStatus = estadoDaProva(row);
  const isRejected = evStatus === "rejected";
  const isApproved = evStatus === "approved";
  const canSubmit =
    !!note.trim() ||
    !!url.trim() ||
    files.length > 0 ||
    existingFilePaths.length > 0;

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (v) {
          setNote(row.evidence_note ?? "");
          setUrl(row.evidence_url ?? "");
          setExistingFilePaths(row.evidence_file_paths ?? []);
          setFiles([]);
          setError(null);
        }
        if (!uploading) setOpen(v);
      }}
    >
      <DialogTrigger asChild>
        <Button
          size="sm"
          variant={isRejected ? "destructive" : evStatus ? "outline" : "default"}
          className="w-full h-8 text-xs"
        >
          {isRejected ? (
            <>
              <AlertTriangle className="h-3 w-3 mr-1.5" /> Revisar e reenviar
            </>
          ) : (
            <>
              <ShieldCheck className="h-3 w-3 mr-1.5" />{" "}
              {evStatus ? "Editar prova" : "Enviar prova"}
            </>
          )}
        </Button>
      </DialogTrigger>
      <DialogContent
        onInteractOutside={(e) => {
          // Não fechar o dialog ao abrir o seletor nativo de arquivos.
          if ((e.target as HTMLElement)?.closest?.('input[type="file"]')) {
            e.preventDefault();
          }
        }}
      >
        <DialogHeader>
          <DialogTitle>Enviar prova de execução</DialogTitle>
          <DialogDescription>
            Envie um ou mais arquivos (e/ou um link) com a evidência do que
            foi feito. O consultor valida e move a tarefa para "Concluído".
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => e.preventDefault()}
          className="space-y-4 pt-2 min-w-0"
        >
          <div className="rounded-md border bg-muted/40 p-3 text-xs">
            <p className="font-medium">{row.title}</p>
            <p className="text-muted-foreground mt-0.5">
              {PILAR_LABELS[row.pilar as Pilar]} · Semana {row.week_number}
            </p>
          </div>

          <RejectionHistoryInlineLink row={row} rejections={rejections} />

          {/* Aviso de rejeição: o líder vê o motivo e reenvia. */}
          {isRejected && row.evidence_rejection_reason ? (
            <div className="flex items-start gap-2 rounded-md border border-red-500/30 bg-red-500/10 p-2.5">
              <AlertTriangle className="h-4 w-4 text-red-400 mt-0.5 shrink-0" />
              <div className="text-xs">
                <p className="font-medium text-red-400">
                  Prova rejeitada pelo consultor
                </p>
                <p className="text-red-400/90 whitespace-pre-wrap break-words">
                  {row.evidence_rejection_reason}
                </p>
              </div>
            </div>
          ) : null}

          {isApproved ? (
            <div className="flex items-start gap-2 rounded-md border border-emerald-500/30 bg-emerald-500/10 p-2.5">
              <ShieldCheck className="h-4 w-4 text-emerald-400 mt-0.5 shrink-0" />
              <p className="text-xs text-emerald-400">
                Prova aprovada pelo consultor. Reenviar substitui a prova e
                volta para avaliação.
              </p>
            </div>
          ) : null}

          <div className="space-y-2">
            <Label htmlFor="evidence-note">O que foi feito?</Label>
            <Textarea
              id="evidence-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={4}
              placeholder="Descreva brevemente a entrega — o consultor lê isso na revisão."
            />
          </div>

          {/* Upload dos arquivos de prova (vários) */}
          <div className="space-y-2">
            <Label>Arquivos da prova</Label>

            {/* Arquivos já enviados — ficam salvos até serem removidos. */}
            {existingFilePaths.length > 0 ? (
              <div className="space-y-1.5">
                {existingFilePaths.map((p, i) => (
                  <ExistingFileRow
                    key={p}
                    path={p}
                    index={i}
                    disabled={uploading}
                    onRemove={() =>
                      setExistingFilePaths((prev) =>
                        prev.filter((x) => x !== p),
                      )
                    }
                  />
                ))}
              </div>
            ) : null}

            {/* Novos arquivos selecionados (ainda não enviados). */}
            {files.length > 0 ? (
              <div className="space-y-1.5">
                {files.map((f, i) => (
                  <div
                    key={`${f.name}-${i}`}
                    className="flex items-center gap-2 rounded-md border border-primary/40 bg-primary/5 p-2.5"
                  >
                    <FileText className="h-4 w-4 text-primary shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{f.name}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {formatFileSize(f.size)}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 text-xs text-destructive hover:text-destructive shrink-0"
                      disabled={uploading}
                      onClick={() =>
                        setFiles((prev) => prev.filter((_, idx) => idx !== i))
                      }
                    >
                      <X className="h-3 w-3 mr-1" /> Remover
                    </Button>
                  </div>
                ))}
              </div>
            ) : null}

            <div
              className={cn(
                "relative border-2 border-dashed rounded-lg p-5 text-center transition-colors",
                "border-border hover:border-primary/50 hover:bg-muted/40",
              )}
            >
              <input
                type="file"
                multiple
                accept={EVIDENCE_ACCEPTED_TYPES.join(",")}
                onChange={(e) => {
                  addFiles(e.target.files);
                  // Permite re-selecionar o mesmo arquivo depois de remover.
                  e.target.value = "";
                }}
                disabled={uploading}
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
              />
              <div className="flex flex-col items-center gap-1 pointer-events-none">
                <Upload className="h-5 w-5 text-muted-foreground" />
                <p className="text-sm text-muted-foreground">
                  Arraste ou clique para adicionar arquivos
                </p>
                <p className="text-[10px] text-muted-foreground">
                  PDF, Excel, Word, PowerPoint ou imagens (máx. 50MB cada)
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="evidence-url">
              Link da evidência (opcional)
            </Label>
            <Input
              id="evidence-url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://drive.google.com/..."
              disabled={uploading}
            />
          </div>

          {error ? (
            <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 p-2.5">
              <AlertCircle className="h-4 w-4 text-destructive mt-0.5 shrink-0" />
              <p className="text-xs text-destructive">{error}</p>
            </div>
          ) : null}

          <DialogFooter className="gap-2 sm:gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => submitWith("draft")}
              disabled={uploading || !canSubmit}
            >
              {uploading ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : (
                <FileText className="h-4 w-4 mr-2" />
              )}
              Salvar rascunho
            </Button>
            <Button
              type="button"
              onClick={() => submitWith("submitted")}
              disabled={uploading || !canSubmit}
            >
              {uploading ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : (
                <Send className="h-4 w-4 mr-2" />
              )}
              Enviar para avaliação
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
