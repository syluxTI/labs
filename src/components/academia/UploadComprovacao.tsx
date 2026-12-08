import { useRef, useState } from "react";
import { FileText, Loader2, Paperclip, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useMinhaMatriculaId } from "@/hooks/academia/useAcademiaMensagens";

/**
 * Envio da comprovação de aplicação prática (RN04).
 *
 * O valor da resposta é `{ arquivos: [{ path, name, size }] }`. O arquivo sobe
 * na hora do envio, e não na submissão da prova: assim o aluno vê o upload
 * falhar (arquivo grande, conexão ruim) enquanto ainda está na questão, e não
 * ao clicar em "enviar prova" depois de responder tudo.
 *
 * A primeira pasta do caminho é a matrícula, porque é o que a policy do bucket
 * confere. O nome do arquivo é UUID; o nome real fica no valor da resposta —
 * nome com acento e espaço o Storage rejeita ou escapa de forma surpreendente.
 */

const BUCKET = "academia-comprovacoes";

export interface ArquivoEnviado {
  path: string;
  name: string;
  size: number;
}

interface UploadComprovacaoProps {
  value: { arquivos?: ArquivoEnviado[] } | null | undefined;
  onChange: (v: { arquivos: ArquivoEnviado[] }) => void;
  disabled?: boolean;
  /** Vem de `config.accept` — extensões aceitas. */
  accept?: string;
  maxFiles?: number;
}

export function UploadComprovacao({
  value,
  onChange,
  disabled,
  accept,
  maxFiles = 3,
}: UploadComprovacaoProps) {
  const { data: matriculaId } = useMinhaMatriculaId();
  const [enviando, setEnviando] = useState(false);
  const [arrastando, setArrastando] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const arquivos = value?.arquivos ?? [];
  const cheio = arquivos.length >= maxFiles;

  async function enviar(lista: FileList | File[]) {
    if (!matriculaId) {
      toast.error("Matrícula não identificada.");
      return;
    }
    const escolhidos = Array.from(lista).slice(0, maxFiles - arquivos.length);
    if (escolhidos.length === 0) return;

    setEnviando(true);
    try {
      const novos: ArquivoEnviado[] = [];
      for (const file of escolhidos) {
        const ext = file.name.split(".").pop() ?? "bin";
        const path = `${matriculaId}/${crypto.randomUUID()}.${ext}`;
        const { error } = await supabase.storage
          .from(BUCKET)
          .upload(path, file, { contentType: file.type });
        if (error) throw error;
        novos.push({ path, name: file.name, size: file.size });
      }
      onChange({ arquivos: [...arquivos, ...novos] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível enviar o arquivo");
    } finally {
      setEnviando(false);
    }
  }

  async function remover(alvo: ArquivoEnviado) {
    // Tira do Storage também: arquivo órfão em bucket privado é lixo que
    // ninguém mais encontra para apagar depois.
    await supabase.storage.from(BUCKET).remove([alvo.path]);
    onChange({ arquivos: arquivos.filter((a) => a.path !== alvo.path) });
  }

  return (
    <div className="space-y-3">
      {arquivos.length > 0 && (
        <ul className="space-y-2">
          {arquivos.map((a) => (
            <li
              key={a.path}
              className="flex items-center gap-2 rounded-lg border border-border px-3 py-2"
            >
              <FileText className="h-4 w-4 shrink-0 text-brl-primary" />
              <span className="min-w-0 flex-1 truncate text-sm">{a.name}</span>
              <span className="shrink-0 text-xs text-muted-foreground">
                {(a.size / 1024).toFixed(0)} KB
              </span>
              {!disabled && (
                <button
                  type="button"
                  onClick={() => remover(a)}
                  className="shrink-0 text-muted-foreground hover:text-destructive"
                  aria-label={`Remover ${a.name}`}
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {!disabled && !cheio && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setArrastando(true);
          }}
          onDragLeave={() => setArrastando(false)}
          onDrop={(e) => {
            e.preventDefault();
            setArrastando(false);
            if (e.dataTransfer.files?.length) enviar(e.dataTransfer.files);
          }}
          className={cn(
            "rounded-lg border-2 border-dashed px-4 py-6 text-center transition-colors",
            arrastando ? "border-brl-primary bg-brl-primary/5" : "border-border",
          )}
        >
          <input
            ref={inputRef}
            type="file"
            multiple
            accept={accept ?? undefined}
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) enviar(e.target.files);
              e.target.value = "";
            }}
          />
          {enviando ? (
            <p className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Enviando…
            </p>
          ) : (
            <>
              <Paperclip className="mx-auto h-5 w-5 text-muted-foreground" />
              <p className="mt-2 text-sm text-muted-foreground">
                Arraste o arquivo aqui ou{" "}
                <Button
                  type="button"
                  variant="link"
                  className="h-auto p-0 text-sm"
                  onClick={() => inputRef.current?.click()}
                >
                  escolha do computador
                </Button>
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Até {maxFiles} arquivo{maxFiles > 1 ? "s" : ""}
                {accept ? ` · ${accept.replace(/\./g, "").toUpperCase()}` : ""}
              </p>
            </>
          )}
        </div>
      )}

      {cheio && !disabled && (
        <p className="text-xs text-muted-foreground">
          Limite de {maxFiles} arquivo{maxFiles > 1 ? "s" : ""} atingido. Remova um para trocar.
        </p>
      )}
    </div>
  );
}
