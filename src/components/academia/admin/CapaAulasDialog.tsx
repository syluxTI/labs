import { useEffect, useMemo, useRef, useState } from "react";
import { ImagePlus, Loader2, Trash2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useAplicarCapa, useRemoverCapa } from "@/hooks/academia/useAcademiaCapas";
import {
  alvosDoEscopo,
  capaDaAula,
  resumirAplicacao,
  type EscopoDaCapa,
  type ModoDeAplicacao,
} from "@/lib/academia/capa-aula";
import { plural } from "@/lib/academia/plural";
import type { AdminModulo } from "@/hooks/academia/useAcademiaAdmin";

/**
 * Definir a capa das aulas — de uma, de um módulo inteiro ou de uma disciplina.
 *
 * Um diálogo só para os três escopos, e não três parecidos: o que muda entre
 * eles é o TEXTO e a existência da pergunta de conflito. A mecânica — escolher
 * arquivo, ver o corte, confirmar — é a mesma, e três cópias divergiriam na
 * primeira correção.
 */

export interface AlvoDaCapa {
  escopo: EscopoDaCapa;
  /** Aparece entre aspas no título. */
  titulo: string;
}

export function CapaAulasDialog({
  alvo,
  modulos,
  onOpenChange,
}: {
  alvo: AlvoDaCapa | null;
  modulos: AdminModulo[];
  onOpenChange: (aberto: boolean) => void;
}) {
  const aplicar = useAplicarCapa();
  const remover = useRemoverCapa();
  const inputRef = useRef<HTMLInputElement>(null);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [modo, setModo] = useState<ModoDeAplicacao>("preservar");

  const emLote = alvo ? alvo.escopo.tipo !== "aula" : false;
  const { aulas, moduloIds } = useMemo(
    () => (alvo ? alvosDoEscopo(alvo.escopo, modulos) : { aulas: [], moduloIds: [] }),
    [alvo, modulos],
  );
  const resumo = resumirAplicacao(aulas, emLote ? modo : "substituir");
  const capaAtual = !emLote && aulas[0] ? capaDaAula(aulas[0]) : null;
  const temCapaPropria = !emLote && !!aulas[0]?.capa_url;

  // O preview vem do arquivo escolhido, não de um upload — a equipe precisa ver
  // o CORTE antes de gravar em dezenas de aulas. `revokeObjectURL` no cleanup
  // porque cada escolha cria uma URL nova e elas não se limpam sozinhas.
  const [preview, setPreview] = useState<string | null>(null);
  useEffect(() => {
    if (!arquivo) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(arquivo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [arquivo]);

  // Reabrir com outro alvo não pode herdar a escolha anterior.
  useEffect(() => {
    if (alvo) {
      setArquivo(null);
      setModo("preservar");
    }
  }, [alvo]);

  const ocupado = aplicar.isPending || remover.isPending;
  // Em "preservar" com todas as aulas já cobertas, não há o que escrever. Sem
  // esta trava o botão gravaria em zero linhas — que é exatamente o retorno que
  // o hook trata como falta de permissão.
  const nadaAFazer = emLote && resumo.seraoAfetadas === 0;

  const confirmar = () => {
    if (!alvo || !arquivo) return;
    aplicar.mutate(
      { arquivo, escopo: alvo.escopo, moduloIds, modo: emLote ? modo : undefined },
      { onSuccess: () => onOpenChange(false) },
    );
  };

  return (
    <Dialog open={!!alvo} onOpenChange={(aberto) => !ocupado && onOpenChange(aberto)}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {emLote ? "Capa das aulas" : "Capa da aula"} — «{alvo?.titulo}»
          </DialogTitle>
          <DialogDescription>
            {emLote
              ? `A mesma imagem vai para as aulas ${
                  alvo?.escopo.tipo === "disciplina" ? "da disciplina" : "do módulo"
                }. Cada aula pode ser trocada depois, uma a uma.`
              : "Substitui a imagem que o Panda escolheu sozinho para esta aula."}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* O quadro é 16:9 com `object-cover`, o mesmo da trilha: é aqui que
              a equipe vê que uma imagem quadrada vai perder topo e base. */}
          <div className="overflow-hidden rounded-lg border border-border bg-muted">
            {preview || capaAtual ? (
              <img
                src={preview ?? capaAtual ?? ""}
                alt=""
                className="aspect-video w-full object-cover"
              />
            ) : (
              <div className="flex aspect-video w-full items-center justify-center text-sm text-muted-foreground">
                Nenhuma imagem escolhida
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={inputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => setArquivo(e.target.files?.[0] ?? null)}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-2"
              onClick={() => inputRef.current?.click()}
              disabled={ocupado}
            >
              <ImagePlus className="h-4 w-4" />
              {arquivo ? "Trocar imagem" : "Escolher imagem"}
            </Button>
            {arquivo && (
              <span className="truncate text-xs text-muted-foreground">{arquivo.name}</span>
            )}

            {temCapaPropria && !arquivo && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="ml-auto gap-2 text-destructive"
                disabled={ocupado}
                onClick={() =>
                  alvo?.escopo.tipo === "aula" &&
                  remover.mutate(alvo.escopo.id, { onSuccess: () => onOpenChange(false) })
                }
              >
                <Trash2 className="h-3.5 w-3.5" />
                Remover capa
              </Button>
            )}
          </div>

          <p className="text-xs text-muted-foreground">
            JPG, PNG ou WebP, até 5 MB. A imagem é reduzida para 1280px antes de subir.{" "}
            {/* Um bucket público serve pelo CDN: esconder a linha da aula não
                esconde o arquivo. É a lição que o vazamento de gabarito deixou. */}
            A capa fica acessível por link — não use print de prova ou gabarito.
          </p>

          {/* A PERGUNTA DE CONFLITO. Aparece toda vez que há o que preservar, e
              não existe "não perguntar de novo": aplicar em lote é destrutivo o
              suficiente para merecer a escolha explícita a cada vez. */}
          {emLote && resumo.comCapaPropria > 0 && (
            <div className="rounded-lg border border-border p-3">
              <p className="mb-2 text-sm">
                {plural(resumo.total, "aula", "aulas")} no escopo, e{" "}
                <strong>{resumo.comCapaPropria}</strong> já{" "}
                {resumo.comCapaPropria === 1 ? "tem capa própria" : "têm capa própria"}.
              </p>
              <RadioGroup
                value={modo}
                onValueChange={(v) => setModo(v as ModoDeAplicacao)}
                className="gap-2"
              >
                <div className="flex items-start gap-2">
                  <RadioGroupItem value="preservar" id="capa-preservar" className="mt-0.5" />
                  <Label htmlFor="capa-preservar" className="text-sm font-normal">
                    Preservar as que já têm — escreve em {resumo.total - resumo.comCapaPropria}
                  </Label>
                </div>
                <div className="flex items-start gap-2">
                  <RadioGroupItem value="substituir" id="capa-substituir" className="mt-0.5" />
                  <Label htmlFor="capa-substituir" className="text-sm font-normal">
                    Substituir todas — troca também as {resumo.comCapaPropria} já enviadas
                  </Label>
                </div>
              </RadioGroup>
            </div>
          )}

          {emLote && resumo.comCapaPropria === 0 && (
            // Sem conflito não há escolha a fazer: oferecer as duas opções seria
            // uma pergunta com uma resposta só.
            <p className="text-sm text-muted-foreground">
              Vai aplicar em {plural(resumo.total, "aula", "aulas")}.
            </p>
          )}
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={ocupado}>
            Cancelar
          </Button>
          <Button onClick={confirmar} disabled={!arquivo || ocupado || nadaAFazer}>
            {aplicar.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {nadaAFazer
              ? "Nada a aplicar"
              : emLote
                ? `Aplicar em ${plural(resumo.seraoAfetadas, "aula", "aulas")}`
                : "Aplicar capa"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
