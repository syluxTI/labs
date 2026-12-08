import { useState } from "react";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Download, FileImage, FileText, FolderOpen, Loader2, Plus, Trash2 } from "lucide-react";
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
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { CoreEmptyState } from "@/components/core/ui/CorePanel";
import { SkeletonRows } from "@/components/shared/Skeletons";
import {
  EXTERNAL_DOC_ACCEPT,
  EXTERNAL_DOC_MAX_BYTES,
  abrirDocumentoExterno,
  useAddExternalDocument,
  useDeleteExternalDocument,
  useExternalDocuments,
  type ExternalDocument,
} from "@/hooks/core/useExternalDocuments";

/**
 * Aba "Documentos externos" da página da empresa (visão da equipe): atas de
 * reuniões feitas fora da plataforma. O consultor envia o arquivo com título,
 * data da reunião e uma observação; a equipe baixa e exclui. O cliente não vê.
 */

interface EmpresaDocumentosExternosTabProps {
  companyId: string;
  /** Acompanhamento e ciclo ativos — guardados como contexto do documento. */
  engagementId: string | null;
  cycleId: string | null;
}

function formatarTamanho(bytes: number | null): string | null {
  if (bytes == null) return null;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
}

const dataBr = (iso: string) => format(parseISO(iso), "dd/MM/yyyy", { locale: ptBR });

export function EmpresaDocumentosExternosTab({
  companyId,
  engagementId,
  cycleId,
}: EmpresaDocumentosExternosTabProps) {
  const { data: docs = [], isLoading } = useExternalDocuments(companyId);
  const remover = useDeleteExternalDocument();
  const [adicionando, setAdicionando] = useState(false);
  const [excluindo, setExcluindo] = useState<ExternalDocument | null>(null);

  return (
    <div className="space-y-3 pt-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          Atas e documentos de reuniões feitas fora da plataforma. Só a equipe BRL vê.
        </p>
        <Button onClick={() => setAdicionando(true)}>
          <Plus className="h-4 w-4 mr-1.5" /> Adicionar documento
        </Button>
      </div>

      {isLoading ? (
        <SkeletonRows rows={3} rowClassName="h-[68px] rounded-xl" label="Carregando documentos externos" />
      ) : docs.length === 0 ? (
        <CoreEmptyState icon={FolderOpen} title="Nenhum documento externo">
          Reunião por telefone, presencial ou em outra ferramenta não gera ata na plataforma. Adicione aqui o
          arquivo da ata para ela ficar junto do histórico da empresa.
        </CoreEmptyState>
      ) : (
        <ul className="space-y-3" aria-label="Documentos externos">
          {docs.map((doc) => {
            const imagem = doc.mime_type?.startsWith("image/");
            const Icone = imagem ? FileImage : FileText;
            const detalhes = [doc.file_name, formatarTamanho(doc.size_bytes)].filter(Boolean).join(" · ");
            return (
              <li
                key={doc.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3"
              >
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Icone className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{doc.title}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Reunião em {dataBr(doc.meeting_date)} · {detalhes}
                    </p>
                    {doc.notes ? (
                      <p className="mt-1 line-clamp-2 whitespace-pre-line text-xs text-muted-foreground">{doc.notes}</p>
                    ) : null}
                    <p className="mt-1 text-[11px] text-muted-foreground/80">
                      Adicionado{doc.uploaded_by_name ? ` por ${doc.uploaded_by_name}` : ""} em{" "}
                      {dataBr(doc.created_at)}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Button variant="outline" size="sm" onClick={() => abrirDocumentoExterno(doc.file_path)}>
                    <Download className="h-3.5 w-3.5 mr-1.5" /> Baixar
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Excluir ${doc.title}`}
                    onClick={() => setExcluindo(doc)}
                    className="text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <AdicionarDocumentoDialog
        open={adicionando}
        onOpenChange={setAdicionando}
        companyId={companyId}
        engagementId={engagementId}
        cycleId={cycleId}
      />

      <AlertDialog open={!!excluindo} onOpenChange={(o) => !o && setExcluindo(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir documento?</AlertDialogTitle>
            <AlertDialogDescription>
              "{excluindo?.title}" e o arquivo saem do CORE para toda a equipe. Não dá para desfazer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (excluindo) remover.mutate(excluindo);
                setExcluindo(null);
              }}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function AdicionarDocumentoDialog({
  open,
  onOpenChange,
  companyId,
  engagementId,
  cycleId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
} & EmpresaDocumentosExternosTabProps) {
  const adicionar = useAddExternalDocument();
  const hoje = format(new Date(), "yyyy-MM-dd");
  const [titulo, setTitulo] = useState("");
  const [data, setData] = useState(hoje);
  const [observacao, setObservacao] = useState("");
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  function limpar() {
    setTitulo("");
    setData(format(new Date(), "yyyy-MM-dd"));
    setObservacao("");
    setArquivo(null);
    setErro(null);
  }

  function fechar(o: boolean) {
    if (adicionar.isPending) return;
    if (!o) limpar();
    onOpenChange(o);
  }

  async function enviar() {
    if (titulo.trim().length < 3) return setErro("Dê um título ao documento (pelo menos 3 letras).");
    if (!data) return setErro("Informe a data da reunião.");
    if (!arquivo) return setErro("Escolha o arquivo do documento.");
    if (arquivo.size > EXTERNAL_DOC_MAX_BYTES) return setErro("O arquivo passa de 25 MB. Envie uma versão menor.");
    setErro(null);
    try {
      await adicionar.mutateAsync({
        companyId,
        engagementId,
        cycleId,
        title: titulo,
        meetingDate: data,
        notes: observacao,
        file: arquivo,
      });
    } catch {
      return; // o toast do hook já explicou
    }
    limpar();
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={fechar}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Adicionar documento externo</DialogTitle>
          <DialogDescription>
            Ata ou documento de uma reunião feita fora da plataforma. PDF, Word ou imagem, até 25 MB.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="doc-externo-titulo">Título</Label>
            <Input
              id="doc-externo-titulo"
              value={titulo}
              maxLength={200}
              onChange={(e) => setTitulo(e.target.value)}
              placeholder="Ex.: Ata — reunião presencial com a diretoria"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="doc-externo-data">Data da reunião</Label>
            <Input
              id="doc-externo-data"
              type="date"
              value={data}
              max={hoje}
              onChange={(e) => setData(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="doc-externo-arquivo">Arquivo</Label>
            <Input
              id="doc-externo-arquivo"
              type="file"
              accept={EXTERNAL_DOC_ACCEPT}
              onChange={(e) => setArquivo(e.target.files?.[0] ?? null)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="doc-externo-observacao">
              Observação <span className="font-normal text-muted-foreground">(opcional)</span>
            </Label>
            <Textarea
              id="doc-externo-observacao"
              value={observacao}
              maxLength={2000}
              rows={3}
              onChange={(e) => setObservacao(e.target.value)}
              placeholder="Quem participou, decisões principais…"
            />
          </div>
          {erro ? (
            <p role="alert" className="text-sm text-destructive">
              {erro}
            </p>
          ) : null}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => fechar(false)} disabled={adicionar.isPending}>
            Cancelar
          </Button>
          <Button onClick={enviar} disabled={adicionar.isPending}>
            {adicionar.isPending ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : null}
            Adicionar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
