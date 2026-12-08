import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Award, Download, Eye, FileText, Loader2, Trash2, Upload } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuthContext } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { baixarBytes, carimbarNome, POSICAO_PADRAO, type PosicaoNome } from "@/lib/academia/certificado";
import { PosicionadorNome } from "./PosicionadorNome";
import { ACADEMIA_KEY, academiaTable } from "@/hooks/academia/academiaDb";

/**
 * A arte do certificado, e onde o nome do aluno cai nela.
 *
 * O PDF subido aqui é o FUNDO: no download, o sistema escreve por cima o nome
 * completo de quem concluiu — o do perfil na plataforma, não o da empresa. Por
 * isso a arte deve vir com a linha do nome EM BRANCO.
 *
 * A altura dessa linha muda de desenho para desenho, então é ajuste e não
 * constante no código. "Ver como fica" gera o PDF com um nome de exemplo: é
 * olhando o resultado que se acerta a posição, não adivinhando o número.
 *
 * Sem arquivo cadastrado o aluno não vê botão nenhum — melhor não entregar do
 * que entregar um modelo provisório.
 */

const BUCKET = "academia-certificados";
const CERT_KEY = [ACADEMIA_KEY, "certificado-modelo"];
const NOME_EXEMPLO = "Maria Aparecida de Souza";

interface Modelo {
  file_path: string;
  file_name: string;
  uploaded_at: string;
  nome_topo_pct: number;
  nome_x_pct: number;
  nome_tamanho: number;
}

function useModelo() {
  return useQuery({
    queryKey: CERT_KEY,
    queryFn: async (): Promise<Modelo | null> => {
      const { data, error } = await academiaTable("certificado_modelo")
        .select("file_path, file_name, uploaded_at, nome_topo_pct, nome_x_pct, nome_tamanho")
        .maybeSingle();
      if (error) throw error;
      return (data as Modelo) ?? null;
    },
  });
}

export function CertificadoPanel() {
  const { profile } = useAuthContext();
  const { data: modelo, isLoading } = useModelo();
  const qc = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const [enviando, setEnviando] = useState(false);
  const [previa, setPrevia] = useState(false);

  const [posicao, setPosicao] = useState<PosicaoNome>(POSICAO_PADRAO);
  const [pdfBytes, setPdfBytes] = useState<ArrayBuffer | null>(null);

  useEffect(() => {
    if (!modelo) return;
    setPosicao({
      topoPct: Number(modelo.nome_topo_pct),
      xPct: Number(modelo.nome_x_pct),
      tamanho: Number(modelo.nome_tamanho),
    });
  }, [modelo]);

  // Baixa a arte uma vez para desenhar na tela. Sem isto o posicionador não
  // teria o que mostrar, e voltaríamos a marcar posição no escuro.
  useEffect(() => {
    let cancelado = false;
    if (!modelo) {
      setPdfBytes(null);
      return;
    }
    (async () => {
      const { data } = await supabase.storage.from(BUCKET).download(modelo.file_path);
      if (!cancelado && data) setPdfBytes(await data.arrayBuffer());
    })();
    return () => {
      cancelado = true;
    };
  }, [modelo]);

  const salvarArquivo = useMutation({
    mutationFn: async (file: File) => {
      if (file.type !== "application/pdf") throw new Error("O certificado precisa ser um PDF.");
      // Caminho fixo: o arquivo é único do programa, e sobrescrever evita
      // deixar versões antigas no bucket sem ninguém saber qual vale.
      const path = "certificado.pdf";
      const { error: upErr } = await supabase.storage
        .from(BUCKET)
        .upload(path, file, { contentType: "application/pdf", upsert: true });
      if (upErr) throw upErr;

      const { error } = await academiaTable("certificado_modelo").upsert({
        id: true,
        file_path: path,
        file_name: file.name,
        uploaded_by: profile?.id ?? null,
        uploaded_at: new Date().toISOString(),
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: CERT_KEY });
      toast.success("Arte atualizada. Confira onde o nome cai com 'Ver como fica'.");
    },
    onError: (e: Error) => toast.error(e.message || "Não foi possível salvar"),
  });

  const salvarPosicao = useMutation({
    mutationFn: async () => {
      const { error } = await academiaTable("certificado_modelo")
        .update({
          nome_topo_pct: posicao.topoPct,
          nome_x_pct: posicao.xPct,
          nome_tamanho: posicao.tamanho,
        })
        .eq("id", true);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: CERT_KEY });
      toast.success("Posição do nome salva.");
    },
    onError: (e: Error) => toast.error(e.message || "Não foi possível salvar"),
  });

  const remover = useMutation({
    mutationFn: async () => {
      if (modelo) await supabase.storage.from(BUCKET).remove([modelo.file_path]);
      const { error } = await academiaTable("certificado_modelo").delete().eq("id", true);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: CERT_KEY });
      toast.info("Certificado removido. Ninguém consegue baixar até subir outro.");
    },
  });

  /**
   * Gera o certificado com um nome de exemplo, usando os valores que estão nos
   * campos AGORA — não os salvos. É o que permite tentar um número, olhar, e
   * só então salvar.
   */
  async function verComoFica() {
    if (!modelo) return;
    setPrevia(true);
    try {
      const { data, error } = await supabase.storage.from(BUCKET).download(modelo.file_path);
      if (error || !data) throw error ?? new Error("Arquivo indisponível");
      const bytes = await carimbarNome(await data.arrayBuffer(), NOME_EXEMPLO, posicao);
      baixarBytes(bytes, "previa-certificado.pdf");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível gerar a prévia");
    } finally {
      setPrevia(false);
    }
  }

  return (
    <section className="rounded-xl border border-border bg-card p-4">
      <header className="mb-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <Award className="h-4 w-4" />
          Certificado de conclusão
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Suba a arte em PDF <strong>com a linha do nome em branco</strong>. O sistema escreve
          por cima o nome completo de quem concluiu, do perfil na plataforma.
        </p>
      </header>

      {isLoading ? (
        <Skeleton className="h-24 w-full" />
      ) : modelo ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border px-3 py-2.5">
            <FileText className="h-4 w-4 shrink-0 text-brl-primary" />
            <span className="min-w-0 flex-1 truncate text-sm">{modelo.file_name}</span>
            <Button size="sm" variant="outline" onClick={() => inputRef.current?.click()}>
              Substituir
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="text-destructive"
              onClick={() => {
                if (
                  window.confirm(
                    "Remover o certificado? Ninguém conseguirá baixar até você subir outro.",
                  )
                ) {
                  remover.mutate();
                }
              }}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </div>

          <div className="space-y-3 rounded-lg border border-border p-3">
            <PosicionadorNome
              pdfBytes={pdfBytes}
              nomeExemplo={NOME_EXEMPLO}
              posicao={posicao}
              onChange={setPosicao}
            />

            <div className="flex flex-wrap items-end gap-3">
              <div className="w-44">
                <Label className="text-xs">Tamanho da fonte</Label>
                <Input
                  type="range"
                  min={10}
                  max={60}
                  value={posicao.tamanho}
                  onChange={(e) => setPosicao({ ...posicao, tamanho: Number(e.target.value) })}
                  className="h-8 cursor-pointer p-0"
                />
              </div>
              <span className="pb-1 text-xs tabular-nums text-muted-foreground">
                {posicao.tamanho} pt
              </span>

              {/* Continua existindo: a tela é uma aproximação, e o PDF de
                  verdade é o que vai ser impresso. Conferir uma vez antes de
                  liberar custa pouco. */}
              <Button size="sm" variant="outline" disabled={previa} onClick={verComoFica}>
                {previa ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Eye className="mr-1.5 h-3.5 w-3.5" />
                )}
                Baixar prévia
              </Button>
              <Button
                size="sm"
                disabled={salvarPosicao.isPending}
                onClick={() => salvarPosicao.mutate()}
              >
                Salvar posição
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              A prévia usa “{NOME_EXEMPLO}”. Nome que não couber na largura encolhe sozinho.
            </p>
          </div>
        </div>
      ) : (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/[0.07] px-3 py-3">
          <p className="text-sm">
            <strong>Nenhuma arte cadastrada.</strong> Quem concluir o programa não vai
            conseguir baixar nada até alguém subir o PDF aqui.
          </p>
          <Button
            size="sm"
            className="mt-3"
            disabled={enviando}
            onClick={() => inputRef.current?.click()}
          >
            {enviando ? (
              <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
            ) : (
              <Upload className="mr-1.5 h-4 w-4" />
            )}
            Subir a arte em PDF
          </Button>
        </div>
      )}

      <input
        ref={inputRef}
        type="file"
        accept="application/pdf"
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          setEnviando(true);
          try {
            await salvarArquivo.mutateAsync(f);
          } finally {
            setEnviando(false);
          }
        }}
      />
    </section>
  );
}
