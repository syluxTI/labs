import { useRef, useState } from "react";
import { AlertCircle, FileText, Loader2, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { TAMANHO_MAXIMO_PDF, useCriarImportacao } from "@/hooks/academia/useImportacaoDiagnostico";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ImportarDiagnosticoDialog({ open, onOpenChange }: Props) {
  const criar = useCriarImportacao();
  const [arrastando, setArrastando] = useState(false);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const escolher = (f: File | undefined) => {
    if (!f) return;
    setErro(null);
    if (f.type !== "application/pdf") {
      setErro("Só arquivos PDF são aceitos. Se o questionário está em Word, exporte para PDF antes.");
      return;
    }
    // A checagem tem que ser aqui: o bucket aceita 100 MB, então o upload
    // passaria e só a leitura falharia, minutos depois.
    if (f.size > TAMANHO_MAXIMO_PDF) {
      setErro(
        `O arquivo tem ${(f.size / 1024 / 1024).toFixed(1)} MB e o limite é 24 MB. ` +
          "Divida o PDF e importe em partes.",
      );
      return;
    }
    setArquivo(f);
  };

  const fechar = () => {
    if (criar.isPending) return;
    setArquivo(null);
    setErro(null);
    onOpenChange(false);
  };

  const enviar = async () => {
    if (!arquivo) return;
    try {
      await criar.mutateAsync(arquivo);
      setArquivo(null);
      onOpenChange(false);
    } catch {
      // o hook já mostrou o toast
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => (v ? onOpenChange(true) : fechar())}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Importar perguntas de um PDF</DialogTitle>
          <DialogDescription>
            As perguntas do PDF viram uma proposta de blocos e perguntas, que você revisa na
            tela anterior antes de aplicar. Nada entra no diagnóstico antes disso.
          </DialogDescription>
        </DialogHeader>

        {!arquivo ? (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setArrastando(true);
            }}
            onDragLeave={() => setArrastando(false)}
            onDrop={(e) => {
              e.preventDefault();
              setArrastando(false);
              escolher(e.dataTransfer.files?.[0]);
            }}
            className={cn(
              "flex w-full flex-col items-center gap-2 rounded-lg border-2 border-dashed p-8 text-center transition-colors",
              arrastando ? "border-primary bg-primary/5" : "border-muted-foreground/25 hover:border-primary/50",
            )}
          >
            <Upload className="h-8 w-8 text-muted-foreground" />
            <span className="text-sm font-medium">Arraste o PDF aqui ou clique para escolher</span>
            <span className="text-xs text-muted-foreground">PDF de até 24 MB</span>
          </button>
        ) : (
          <div className="flex items-center gap-3 rounded-lg border p-3">
            <FileText className="h-5 w-5 shrink-0 text-muted-foreground" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{arquivo.name}</p>
              <p className="text-xs text-muted-foreground">
                {(arquivo.size / 1024 / 1024).toFixed(1)} MB
              </p>
            </div>
            {!criar.isPending && (
              <Button variant="ghost" size="icon" onClick={() => setArquivo(null)}>
                <X className="h-4 w-4" />
              </Button>
            )}
          </div>
        )}

        <input
          ref={inputRef}
          type="file"
          accept="application/pdf,.pdf"
          className="hidden"
          onChange={(e) => escolher(e.target.files?.[0])}
        />

        {erro && (
          <p className="flex items-start gap-2 text-sm text-destructive">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            {erro}
          </p>
        )}

        <p className="text-xs text-muted-foreground">
          PDF digitalizado (foto de papel) funciona, mas a transcrição sai menos fiel — se
          houver a versão em texto, prefira ela.
        </p>

        <DialogFooter>
          <Button variant="outline" onClick={fechar} disabled={criar.isPending}>
            Cancelar
          </Button>
          <Button onClick={enviar} disabled={!arquivo || criar.isPending}>
            {criar.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Extrair perguntas
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
