import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Loader2, Plus, RotateCcw, Trash2, Undo2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import {
  DIAGNOSTICO_INPUT_LABELS,
  DIAGNOSTICO_INPUT_TYPES,
  TIPOS_PONTUAVEIS,
  type DiagnosticoInputType,
} from "@/lib/academia/diagnostico-input";
import {
  contarPerguntas,
  diffContraProposta,
  normalizarPayloadIA,
  slugify,
  validarRascunho,
  type BlocoRascunho,
  type PerguntaRascunho,
  type Rascunho,
} from "@/lib/academia/importacao-diagnostico";
import {
  useSalvarRascunho,
  type Importacao,
} from "@/hooks/academia/useImportacaoDiagnostico";

const AUTOSAVE_MS = 800;

function novoId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `tmp-${Math.random().toString(36).slice(2)}`;
}

interface Props {
  importacao: Importacao;
  aplicando: boolean;
  onAplicar: (rascunho: Rascunho) => void;
  onDescartar: () => void;
}

export function PreviaImportacaoEditor({
  importacao,
  aplicando,
  onAplicar,
  onDescartar,
}: Props) {
  const salvar = useSalvarRascunho();

  const [rascunho, setRascunho] = useState<Rascunho>(() =>
    importacao.rascunho ?? normalizarPayloadIA(importacao.resultado),
  );

  // Hidrata UMA VEZ, quando o id muda. Reagir ao objeto inteiro faria cada
  // refetch reescrever por cima do que o admin está digitando.
  const idHidratado = useRef(importacao.id);
  useEffect(() => {
    if (idHidratado.current === importacao.id) return;
    idHidratado.current = importacao.id;
    setRascunho(importacao.rascunho ?? normalizarPayloadIA(importacao.resultado));
  }, [importacao.id, importacao.rascunho, importacao.resultado]);

  // Autosave com debounce. O `pendente` guarda o último estado para o flush no
  // unmount e no "Confirmar" — a RPC lê o rascunho PERSISTIDO, então aplicar
  // sem flush importaria a versão anterior.
  const pendente = useRef<Rascunho | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const salvarRef = useRef(salvar);
  salvarRef.current = salvar;

  const flush = useCallback(() => {
    clearTimeout(timer.current);
    const r = pendente.current;
    if (!r) return;
    pendente.current = null;
    salvarRef.current.mutate({ id: importacao.id, rascunho: r });
  }, [importacao.id]);

  const editar = useCallback(
    (fn: (r: Rascunho) => Rascunho) => {
      setRascunho((atual) => {
        const proximo = fn(atual);
        pendente.current = proximo;
        clearTimeout(timer.current);
        timer.current = setTimeout(() => {
          const r = pendente.current;
          pendente.current = null;
          if (r) salvarRef.current.mutate({ id: importacao.id, rascunho: r });
        }, AUTOSAVE_MS);
        return proximo;
      });
    },
    [importacao.id],
  );

  useEffect(() => () => flush(), [flush]);

  const total = contarPerguntas(rascunho);
  const problemas = useMemo(() => validarRascunho(rascunho), [rascunho]);
  const diff = useMemo(
    () => diffContraProposta(rascunho, importacao.resultado ?? { blocos: [] }),
    [rascunho, importacao.resultado],
  );
  const pontuaveis = useMemo(
    () =>
      rascunho.blocos
        .filter((b) => !b.removido)
        .reduce(
          (n, b) =>
            n +
            b.perguntas.filter(
              (q) => !q.removida && TIPOS_PONTUAVEIS.includes(q.input_type),
            ).length,
          0,
        ),
    [rascunho],
  );

  const blocosAtivos = rascunho.blocos.filter((b) => !b.removido);

  // ---- mutadores ---------------------------------------------------------

  const mudarBloco = (id: string, campos: Partial<BlocoRascunho>) =>
    editar((r) => ({
      blocos: r.blocos.map((b) => (b.id === id ? { ...b, ...campos } : b)),
    }));

  const mudarPergunta = (
    blocoId: string,
    perguntaId: string,
    campos: Partial<PerguntaRascunho>,
  ) =>
    editar((r) => ({
      blocos: r.blocos.map((b) =>
        b.id !== blocoId
          ? b
          : {
              ...b,
              perguntas: b.perguntas.map((q) =>
                q.id === perguntaId ? { ...q, ...campos } : q,
              ),
            },
      ),
    }));

  const adicionarPergunta = (blocoId: string) =>
    editar((r) => ({
      blocos: r.blocos.map((b) =>
        b.id !== blocoId
          ? b
          : {
              ...b,
              perguntas: [
                ...b.perguntas,
                {
                  id: novoId(),
                  text: "",
                  description: null,
                  input_type: "escala" as DiagnosticoInputType,
                  config: {},
                  is_required: true,
                },
              ],
            },
      ),
    }));

  const adicionarBloco = () =>
    editar((r) => {
      const n = r.blocos.length + 1;
      return {
        blocos: [
          ...r.blocos,
          {
            id: novoId(),
            title: `Novo bloco ${n}`,
            slug: slugify(`novo-bloco-${n}`),
            description: null,
            perguntas: [
              {
                id: novoId(),
                text: "",
                description: null,
                input_type: "escala" as DiagnosticoInputType,
                config: {},
                is_required: true,
              },
            ],
          },
        ],
      };
    });

  /** Mover pergunta entre blocos é um Select, não drag: o SortableList é um
   * único SortableContext, e arrastar entre listas exigiria reescrevê-lo com
   * DndContext compartilhado. Com 80 itens o Select também é mais acessível. */
  const moverPergunta = (deId: string, perguntaId: string, paraId: string) => {
    if (deId === paraId) return;
    editar((r) => {
      const origem = r.blocos.find((b) => b.id === deId);
      const q = origem?.perguntas.find((p) => p.id === perguntaId);
      if (!q) return r;
      return {
        blocos: r.blocos.map((b) => {
          if (b.id === deId) return { ...b, perguntas: b.perguntas.filter((p) => p.id !== perguntaId) };
          if (b.id === paraId) return { ...b, perguntas: [...b.perguntas, q] };
          return b;
        }),
      };
    });
  };

  const restaurarProposta = () => {
    editar(() => normalizarPayloadIA(importacao.resultado));
  };

  const confirmar = () => {
    flush();
    onAplicar(rascunho);
  };

  // ---- render ------------------------------------------------------------

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-muted/30 px-3 py-2 text-sm">
        <span className="font-medium">
          {blocosAtivos.filter((b) => b.perguntas.some((q) => !q.removida)).length} bloco(s),{" "}
          {total} pergunta(s)
        </span>
        <Badge variant="secondary">{pontuaveis} pontuam a nota</Badge>
        {(diff.perguntasRemovidas > 0 ||
          diff.perguntasEditadas > 0 ||
          diff.tiposTrocados > 0 ||
          diff.blocosRemovidos > 0) && (
          <span className="text-xs text-muted-foreground">
            você ajustou:{" "}
            {[
              diff.blocosRemovidos && `${diff.blocosRemovidos} bloco(s) removido(s)`,
              diff.perguntasRemovidas && `${diff.perguntasRemovidas} pergunta(s) removida(s)`,
              diff.perguntasEditadas && `${diff.perguntasEditadas} reescrita(s)`,
              diff.tiposTrocados && `${diff.tiposTrocados} tipo(s) trocado(s)`,
            ]
              .filter(Boolean)
              .join(", ")}
          </span>
        )}
        <span className="ml-auto flex items-center gap-2 text-xs text-muted-foreground">
          {salvar.isPending ? (
            <>
              <Loader2 className="h-3 w-3 animate-spin" /> salvando…
            </>
          ) : (
            "alterações salvas"
          )}
        </span>
      </div>

      {problemas.length > 0 && (
        <ul className="space-y-1 rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          {problemas.slice(0, 5).map((p, i) => (
            <li key={i}>{p.mensagem}</li>
          ))}
          {problemas.length > 5 && <li>e mais {problemas.length - 5}…</li>}
        </ul>
      )}

      <div className="space-y-4">
        {rascunho.blocos.map((bloco) => (
          <div
            key={bloco.id}
            className={cn(
              "rounded-lg border p-3",
              bloco.removido && "border-dashed opacity-50",
            )}
          >
            <div className="flex items-start gap-2">
              <div className="grid flex-1 gap-2 sm:grid-cols-2">
                <div>
                  <Label className="text-xs">Título do bloco</Label>
                  <Input
                    value={bloco.title}
                    disabled={bloco.removido}
                    onChange={(e) =>
                      mudarBloco(bloco.id, {
                        title: e.target.value,
                        slug: slugify(e.target.value),
                      })
                    }
                  />
                </div>
                <div>
                  <Label className="text-xs">Subtítulo (opcional)</Label>
                  <Input
                    value={bloco.description ?? ""}
                    disabled={bloco.removido}
                    onChange={(e) =>
                      mudarBloco(bloco.id, { description: e.target.value || null })
                    }
                  />
                </div>
              </div>
              <Button
                variant="ghost"
                size="icon"
                title={bloco.removido ? "Restaurar bloco" : "Remover bloco"}
                onClick={() => mudarBloco(bloco.id, { removido: !bloco.removido })}
              >
                {bloco.removido ? <Undo2 className="h-4 w-4" /> : <Trash2 className="h-4 w-4" />}
              </Button>
            </div>

            {!bloco.removido && (
              <div className="mt-3 space-y-2">
                {bloco.perguntas.map((q, i) => (
                  <PerguntaLinha
                    key={q.id}
                    indice={i + 1}
                    pergunta={q}
                    blocos={blocosAtivos}
                    blocoId={bloco.id}
                    onMudar={(campos) => mudarPergunta(bloco.id, q.id, campos)}
                    onMover={(paraId) => moverPergunta(bloco.id, q.id, paraId)}
                  />
                ))}
                <Button variant="outline" size="sm" onClick={() => adicionarPergunta(bloco.id)}>
                  <Plus className="mr-1 h-3.5 w-3.5" /> Pergunta
                </Button>
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" onClick={adicionarBloco}>
          <Plus className="mr-1 h-3.5 w-3.5" /> Bloco
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={restaurarProposta}
          title="Volta ao que a leitura propôs, descartando suas edições"
        >
          <RotateCcw className="mr-1 h-3.5 w-3.5" /> Restaurar proposta original
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t pt-3">
        <Button onClick={confirmar} disabled={aplicando || problemas.length > 0 || total === 0}>
          {aplicando && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Importar {total} pergunta(s)
        </Button>
        <Button variant="ghost" onClick={onDescartar} disabled={aplicando}>
          Descartar importação
        </Button>
        <p className="text-xs text-muted-foreground">
          Os blocos entram <strong>despublicados</strong>, depois dos que já existem. Publique
          só quando estiverem revisados.
        </p>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------

function PerguntaLinha({
  indice,
  pergunta,
  blocos,
  blocoId,
  onMudar,
  onMover,
}: {
  indice: number;
  pergunta: PerguntaRascunho;
  blocos: BlocoRascunho[];
  blocoId: string;
  onMudar: (campos: Partial<PerguntaRascunho>) => void;
  onMover: (paraId: string) => void;
}) {
  const escolha =
    pergunta.input_type === "escolha_unica" || pergunta.input_type === "escolha_multipla";
  const opcoes = (pergunta.config?.opcoes as string[] | undefined) ?? [];

  return (
    <div
      className={cn(
        "rounded-md border bg-background p-2",
        pergunta.removida && "border-dashed opacity-50",
      )}
    >
      <div className="flex items-start gap-2">
        <span className="mt-2 w-6 shrink-0 text-right text-xs text-muted-foreground">
          {indice}.
        </span>
        <div className="flex-1 space-y-2">
          <Textarea
            value={pergunta.text}
            disabled={pergunta.removida}
            rows={2}
            placeholder="Enunciado da pergunta"
            onChange={(e) => onMudar({ text: e.target.value })}
          />

          {!pergunta.removida && (
            <div className="flex flex-wrap items-center gap-2">
              <Select
                value={pergunta.input_type}
                onValueChange={(v) =>
                  onMudar({
                    input_type: v as DiagnosticoInputType,
                    // Trocar de tipo carrega config incompatível junto: opções
                    // penduradas num `escala` não significam nada e reaparecem
                    // se o admin voltar atrás.
                    config:
                      v === "escolha_unica" || v === "escolha_multipla"
                        ? pergunta.config
                        : {},
                  })
                }
              >
                <SelectTrigger className="h-8 w-[190px] text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DIAGNOSTICO_INPUT_TYPES.map((t) => (
                    <SelectItem key={t} value={t} className="text-xs">
                      {DIAGNOSTICO_INPUT_LABELS[t]}
                      {TIPOS_PONTUAVEIS.includes(t) ? " ·  pontua" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {blocos.length > 1 && (
                <Select value={blocoId} onValueChange={onMover}>
                  <SelectTrigger className="h-8 w-[170px] text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {blocos.map((b) => (
                      <SelectItem key={b.id} value={b.id} className="text-xs">
                        {b.title || "(sem título)"}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}

              <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Switch
                  checked={pergunta.is_required}
                  onCheckedChange={(v) => onMudar({ is_required: v })}
                />
                obrigatória
              </label>

              {pergunta.pagina && (
                <span className="text-xs text-muted-foreground">p. {pergunta.pagina}</span>
              )}
            </div>
          )}

          {!pergunta.removida && escolha && (
            <div>
              <Label className="text-xs">Alternativas (uma por linha)</Label>
              <Textarea
                rows={3}
                value={opcoes.join("\n")}
                placeholder={"Opção 1\nOpção 2"}
                onChange={(e) =>
                  onMudar({
                    config: {
                      ...pergunta.config,
                      opcoes: e.target.value
                        .split("\n")
                        .map((s) => s.trim())
                        .filter(Boolean),
                    },
                  })
                }
              />
            </div>
          )}
        </div>

        <Button
          variant="ghost"
          size="icon"
          className="shrink-0"
          title={pergunta.removida ? "Restaurar pergunta" : "Remover pergunta"}
          onClick={() => onMudar({ removida: !pergunta.removida })}
        >
          {pergunta.removida ? <Undo2 className="h-4 w-4" /> : <Trash2 className="h-4 w-4" />}
        </Button>
      </div>
    </div>
  );
}
