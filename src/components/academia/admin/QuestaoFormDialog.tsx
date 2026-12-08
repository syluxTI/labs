import { useEffect, useState } from "react";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  INPUT_TYPES,
  INPUT_TYPE_LABELS,
  aceitaGabarito,
  configPadrao,
  validarQuestaoConfig,
  type InputType,
} from "@/lib/academia/questao-config";
import {
  descreverMinutagem,
  formatarMinutagem,
  mascararMinutagem,
  parseMinutagem,
} from "@/lib/academia/minutagem";
import { useSaveQuestao, type QuestaoAdmin } from "@/hooks/academia/useAcademiaAvaliacoes";

interface Opcao {
  id: string;
  label: string;
}

interface QuestaoFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  avaliacaoId: string;
  questao?: QuestaoAdmin | null;
  /**
   * Esta questão é uma das Perguntas do vídeo (scope='aula', kind='exercicio').
   *
   * Muda duas coisas, e as duas pelo mesmo motivo — ali não existe nota, existe
   * um momento da aula:
   *
   * - pede a MINUTAGEM em que a questão abre, que é o gatilho dela;
   * - esconde a pontuação, porque o aluno responde até acertar.
   *
   * Nas provas e atividades é o contrário: têm placar e não abrem sozinhas.
   */
  perguntasNoVideo?: boolean;
}

/** Gera ids curtos e estáveis (a, b, c...) — é o que vai para o gabarito. */
function proximoId(existentes: Opcao[]): string {
  const usados = new Set(existentes.map((o) => o.id));
  for (let i = 0; i < 26; i++) {
    const c = String.fromCharCode(97 + i);
    if (!usados.has(c)) return c;
  }
  return `op${existentes.length + 1}`;
}

export function QuestaoFormDialog({
  open,
  onOpenChange,
  avaliacaoId,
  questao,
  perguntasNoVideo = false,
}: QuestaoFormDialogProps) {
  const [text, setText] = useState("");
  const [description, setDescription] = useState("");
  const [inputType, setInputType] = useState<InputType>("radio");
  const [points, setPoints] = useState("1");
  const [isRequired, setIsRequired] = useState(true);
  const [minutagem, setMinutagem] = useState("");
  const [respostaInput, setRespostaInput] = useState("");
  const [config, setConfig] = useState<Record<string, any>>(configPadrao("radio"));

  const saveQuestao = useSaveQuestao();

  useEffect(() => {
    if (!open) return;
    if (questao) {
      setText(questao.text);
      setDescription(questao.description ?? "");
      setInputType(questao.input_type as InputType);
      setPoints(String(questao.points));
      setIsRequired(questao.is_required);
      setMinutagem(formatarMinutagem(questao.trigger_at_seconds) || "");
      setConfig({ ...(questao.config as Record<string, any>) });
    } else {
      setText("");
      setDescription("");
      setInputType("radio");
      setPoints("1");
      setIsRequired(true);
      setMinutagem("");
      setConfig(configPadrao("radio"));
    }
  }, [open, questao]);

  // Trocar o tipo reseta o config: os formatos não são compatíveis entre si e
  // manter o antigo geraria um jsonb inválido para o novo tipo.
  const trocarTipo = (novo: InputType) => {
    setInputType(novo);
    setConfig(configPadrao(novo));
  };

  const opcoes: Opcao[] = Array.isArray(config.options) ? config.options : [];
  const temOpcoes = ["radio", "checkbox", "ordenar"].includes(inputType);

  const setOpcoes = (novas: Opcao[]) => {
    setConfig((c) => {
      const proximo: Record<string, any> = { ...c, options: novas };
      // Limpa gabaritos que apontam para opções removidas.
      const ids = new Set(novas.map((o) => o.id));
      if (typeof proximo.answer === "string" && !ids.has(proximo.answer)) {
        proximo.answer = null;
      }
      if (Array.isArray(proximo.answer)) {
        proximo.answer = proximo.answer.filter((a: string) => ids.has(a));
      }
      // Mesma limpeza para as explicações por opção: uma chave apontando para
      // opção removida reprova no schema e o admin não veria por quê.
      if (proximo.option_explanations && typeof proximo.option_explanations === "object") {
        proximo.option_explanations = Object.fromEntries(
          Object.entries(proximo.option_explanations as Record<string, string>).filter(([id]) =>
            ids.has(id),
          ),
        );
      }
      return proximo;
    });
  };

  const explicacoes = (config.option_explanations as Record<string, string>) ?? {};

  /**
   * Texto que o aluno vê no popup quando escolhe ESTA opção — certa ou errada.
   * Guardado num mapa {id: texto}, não dentro de cada `option`: é gabarito
   * disfarçado e precisa sair da view do aluno por uma chave só
   * (`questoes_publicas` remove `option_explanations` inteiro).
   */
  const setExplicacaoOpcao = (id: string, texto: string) => {
    setConfig((c) => {
      const mapa = { ...((c.option_explanations as Record<string, string>) ?? {}) };
      if (texto.trim()) mapa[id] = texto;
      else delete mapa[id];
      return { ...c, option_explanations: mapa };
    });
  };

  const segundosDoGatilho = parseMinutagem(minutagem);

  const handleSave = () => {
    if (!text.trim()) {
      toast.error("Escreva o enunciado da questão.");
      return;
    }

    // Obrigatória nas Perguntas: sem minutagem a questão não tem quando abrir,
    // e o aluno só a encontraria no fim do vídeo — onde ela já não ajuda.
    if (perguntasNoVideo && segundosDoGatilho == null) {
      toast.error("Informe em que minuto do vídeo esta questão aparece (ex.: 2:00).");
      return;
    }

    // Sem campo de pontuação não há o que validar: a questão vale 1 e o placar
    // dessas Perguntas é binário (acertou / responde de novo).
    let pontos = 1;
    if (!perguntasNoVideo) {
      const valorPontos = String(points).trim();
      if (!valorPontos || !/^(\d+([,.]\d*)?|\d*[,.]\d+)$/.test(valorPontos)) {
        toast.error("A pontuação precisa ser um número maior que zero.");
        return;
      }

      pontos = Number(valorPontos.replace(/\./g, "").replace(",", "."));
      if (!Number.isFinite(pontos) || pontos <= 0) {
        toast.error("A pontuação precisa ser um número maior que zero.");
        return;
      }
    } else {
      pontos = Number(questao?.points) > 0 ? Number(questao.points) : 1;
    }

    // Remove chaves vazias antes de validar — um `answer: ""` faria a questão
    // parecer auto-corrigível com gabarito vazio.
    const limpo: Record<string, any> = { ...config };
    if (limpo.answer === "" || limpo.answer === null) delete limpo.answer;
    if (Array.isArray(limpo.answer) && limpo.answer.length === 0) delete limpo.answer;
    if (
      !limpo.option_explanations ||
      Object.keys(limpo.option_explanations as Record<string, string>).length === 0
    ) {
      delete limpo.option_explanations;
    }

    const validacao = validarQuestaoConfig(inputType, limpo);
    if (!validacao.ok) {
      toast.error(validacao.erro);
      return;
    }

    saveQuestao.mutate(
      {
        id: questao?.id,
        avaliacao_id: avaliacaoId,
        text: text.trim(),
        description: description.trim() || null,
        input_type: inputType,
        config: limpo,
        points: pontos,
        is_required: isRequired,
        // O gatilho é DESTA questão: numa mesma aula, uma pergunta entra aos
        // 2:00 e outra aos 5:00. Fora das Perguntas do vídeo não existe gatilho
        // — prova e atividade não abrem sozinhas.
        trigger_at_seconds: perguntasNoVideo ? segundosDoGatilho : null,
      },
      { onSuccess: () => onOpenChange(false) },
    );
  };

  const autocorrigivel = aceitaGabarito(inputType);
  const unidadeSelecionada = (config.unit as string) ?? "R$";

  const formatarRespostaInput = (valor: number | string | null | undefined, unidade: string) => {
    if (valor === null || valor === undefined || valor === "") return "";

    const numero = Number(String(valor).replace(/\./g, "").replace(",", "."));
    if (!Number.isFinite(numero)) return "";

    if (unidade === "UN") return String(Math.trunc(numero));

    if (unidade === "R$") {
      return `R$ ${numero.toLocaleString("pt-BR", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`;
    }

    const maxDecimais = unidade === "%" ? 6 : 2;
    return numero.toLocaleString("pt-BR", {
      minimumFractionDigits: 0,
      maximumFractionDigits: maxDecimais,
    });
  };

  const formatarValorDigitado = (valor: string, unidade: string) => {
    const entrada = valor.replace(/[^\d,\.]/g, "");
    if (!entrada) return "";

    if (unidade === "UN") return entrada.replace(/[^\d]/g, "");

    const semVirgulaExtra = entrada.includes(",")
      ? entrada.slice(0, entrada.lastIndexOf(",") + 1) + entrada.slice(entrada.lastIndexOf(",") + 1).replace(/,/g, "")
      : entrada.replace(/,/g, "");

    const [parteInteiraRaw = "", parteDecimalRaw = ""] = semVirgulaExtra.split(",");
    const parteInteira = (parteInteiraRaw || "0").replace(/\./g, "").replace(/^0+(?=\d)/, "") || "0";
    const decimalMax = unidade === "%" ? 6 : 2;
    const parteDecimal = parteDecimalRaw.replace(/\./g, "").slice(0, decimalMax);

    const inteiraFormatada = Number(parteInteira || 0).toLocaleString("pt-BR");

    if (semVirgulaExtra.endsWith(",") && !parteDecimal) {
      return `R$ ${inteiraFormatada},`;
    }

    if (parteDecimal) {
      return `R$ ${inteiraFormatada},${parteDecimal}`;
    }

    return `R$ ${inteiraFormatada}`;
  };

  const handleRespostaNumero = (valor: string) => {
    const entrada = valor.replace(/[^\d,\.]/g, "");
    if (!entrada) {
      setRespostaInput("");
      setConfig((c) => ({ ...c, answer: null }));
      return;
    }

    if (unidadeSelecionada === "UN") {
      const inteiro = entrada.replace(/[^\d]/g, "");
      setRespostaInput(inteiro);
      setConfig((c) => ({ ...c, answer: inteiro ? Number(inteiro) : null }));
      return;
    }

    const formatado = formatarValorDigitado(entrada, unidadeSelecionada);
    setRespostaInput(formatado);

    const valorNumero = formatado.replace(/^R\$\s*/, "").replace(/\./g, "").replace(",", ".");
    const numero = Number(valorNumero);
    setConfig((c) => ({ ...c, answer: Number.isFinite(numero) ? numero : null }));
  };

  useEffect(() => {
    if (inputType !== "numero") {
      setRespostaInput("");
      return;
    }

    if (config.answer === null || config.answer === undefined || config.answer === "") {
      setRespostaInput("");
      return;
    }

    setRespostaInput(formatarRespostaInput(config.answer as number | string | null | undefined, unidadeSelecionada));
  }, [inputType, unidadeSelecionada, config.answer, open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{questao ? "Editar questão" : "Nova questão"}</DialogTitle>
          <DialogDescription>
            {autocorrigivel
              ? "Defina o gabarito para a questão ser corrigida automaticamente. Sem gabarito, ela cai na correção manual."
              : "Questão dissertativa: a correção é sempre manual."}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {perguntasNoVideo && (
            <div className="space-y-1.5 rounded-lg border border-brl-primary/40 bg-brl-primary/[0.04] p-3">
              <Label htmlFor="q-minutagem">Aparece em (min:seg)</Label>
              <Input
                id="q-minutagem"
                // `type="text"` com máscara, e não `type="number"`: o campo é
                // "2:00", não um número.
                type="text"
                inputMode="numeric"
                placeholder="2:00"
                className="bg-background"
                value={minutagem}
                onChange={(e) => setMinutagem(mascararMinutagem(e.target.value))}
                onBlur={() => setMinutagem(formatarMinutagem(parseMinutagem(minutagem)))}
              />
              <p className="text-xs text-muted-foreground">
                {segundosDoGatilho == null
                  ? "Minuto e segundo exatos em que o vídeo para e esta questão aparece. Digite só os números: 200 vira 2:00."
                  : `O vídeo para aos ${descreverMinutagem(segundosDoGatilho)} e mostra esta questão.`}
              </p>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="q-text">Enunciado</Label>
            <Textarea
              id="q-text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={2}
              className="resize-none"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="q-desc">Orientação (opcional)</Label>
            <Input
              id="q-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Texto de apoio mostrado abaixo do enunciado"
            />
          </div>

          <div className={perguntasNoVideo ? "space-y-1.5" : "grid gap-4 sm:grid-cols-2"}>
            <div className="space-y-1.5">
              <Label>Tipo</Label>
              <Select value={inputType} onValueChange={(v) => trocarTipo(v as InputType)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {INPUT_TYPES.map((t) => (
                    <SelectItem key={t} value={t}>
                      {INPUT_TYPE_LABELS[t]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {!perguntasNoVideo && (
              <div className="space-y-1.5">
                <Label htmlFor="q-points">Pontuação</Label>
                <Input
                  id="q-points"
                  type="text"
                  inputMode="decimal"
                  value={points}
                  onChange={(e) => {
                    const valor = e.target.value.replace(/[^0-9,.-]/g, "").replace(/-/g, "");
                    if (!valor || /^(\d+([,.]\d*)?|\d*[,.]\d+)$/.test(valor)) {
                      setPoints(valor);
                    }
                  }}
                />
              </div>
            )}
          </div>

          {temOpcoes && (
            <div className="space-y-2 rounded-lg border border-border p-3">
              <div className="flex items-center justify-between">
                <Label>Opções</Label>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 gap-1.5"
                  onClick={() => setOpcoes([...opcoes, { id: proximoId(opcoes), label: "" }])}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Opção
                </Button>
              </div>

              {inputType !== "ordenar" && (
                <p className="text-xs text-muted-foreground">
                  A explicação de cada alternativa é o que o aluno lê ao escolher aquela — por
                  que está errada, ou por que está certa. Ela não desce para o navegador junto
                  com a questão: chega uma a uma, na resposta.
                </p>
              )}

              {inputType === "radio" && (
                <RadioGroup
                  value={(config.answer as string) ?? ""}
                  onValueChange={(v) => setConfig((c) => ({ ...c, answer: v }))}
                >
                  {opcoes.map((op, i) => {
                    const ehGabarito = config.answer === op.id;
                    return (
                      <div key={op.id} className="space-y-1.5 rounded-md bg-muted/40 p-2">
                        <div className="flex items-center gap-2">
                          <RadioGroupItem
                            value={op.id}
                            id={`op-${op.id}`}
                            aria-label={`Gabarito ${op.id}`}
                          />
                          <Input
                            value={op.label}
                            placeholder={`Opção ${op.id.toUpperCase()}`}
                            onChange={(e) => {
                              const novas = [...opcoes];
                              novas[i] = { ...op, label: e.target.value };
                              setOpcoes(novas);
                            }}
                          />
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8 shrink-0 text-destructive"
                            aria-label={`Remover opção ${op.id}`}
                            onClick={() => setOpcoes(opcoes.filter((o) => o.id !== op.id))}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                        <Textarea
                          rows={2}
                          className="ml-6 resize-none bg-background text-sm"
                          aria-label={`Explicação da opção ${op.id.toUpperCase()}`}
                          placeholder={
                            ehGabarito
                              ? "Por que esta é a certa (o aluno lê ao acertar)"
                              : "Por que esta está errada (o aluno lê ao errar)"
                          }
                          value={explicacoes[op.id] ?? ""}
                          onChange={(e) => setExplicacaoOpcao(op.id, e.target.value)}
                        />
                      </div>
                    );
                  })}
                </RadioGroup>
              )}

              {inputType === "checkbox" && (
                <div className="space-y-2">
                  {opcoes.map((op, i) => {
                    const marcadas: string[] = Array.isArray(config.answer) ? config.answer : [];
                    return (
                      <div key={op.id} className="space-y-1.5 rounded-md bg-muted/40 p-2">
                        <div className="flex items-center gap-2">
                          <Checkbox
                            checked={marcadas.includes(op.id)}
                            aria-label={`Gabarito ${op.id}`}
                            onCheckedChange={(v) =>
                              setConfig((c) => {
                                const atuais: string[] = Array.isArray(c.answer) ? c.answer : [];
                                return {
                                  ...c,
                                  answer: v
                                    ? [...atuais, op.id]
                                    : atuais.filter((a) => a !== op.id),
                                };
                              })
                            }
                          />
                          <Input
                            value={op.label}
                            placeholder={`Opção ${op.id.toUpperCase()}`}
                            onChange={(e) => {
                              const novas = [...opcoes];
                              novas[i] = { ...op, label: e.target.value };
                              setOpcoes(novas);
                            }}
                          />
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8 shrink-0 text-destructive"
                            aria-label={`Remover opção ${op.id}`}
                            onClick={() => setOpcoes(opcoes.filter((o) => o.id !== op.id))}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                        <Textarea
                          rows={2}
                          className="ml-6 resize-none bg-background text-sm"
                          aria-label={`Explicação da opção ${op.id.toUpperCase()}`}
                          placeholder={
                            marcadas.includes(op.id)
                              ? "Por que esta é uma das certas (o aluno lê ao marcá-la)"
                              : "Por que esta está errada (o aluno lê ao marcá-la)"
                          }
                          value={explicacoes[op.id] ?? ""}
                          onChange={(e) => setExplicacaoOpcao(op.id, e.target.value)}
                        />
                      </div>
                    );
                  })}
                  <label className="flex items-center gap-2 pt-1 text-xs text-muted-foreground">
                    <Checkbox
                      checked={config.partial_credit !== false}
                      onCheckedChange={(v) =>
                        setConfig((c) => ({ ...c, partial_credit: v === true }))
                      }
                    />
                    Dar crédito parcial por acerto (marcação errada desconta)
                  </label>
                </div>
              )}

              {inputType === "ordenar" && (
                <div className="space-y-2">
                  <p className="text-xs text-muted-foreground">
                    A ordem em que as opções aparecem abaixo é o gabarito. O aluno recebe embaralhado.
                  </p>
                  {opcoes.map((op, i) => (
                    <div key={op.id} className="flex items-center gap-2">
                      <span className="w-5 shrink-0 text-xs text-muted-foreground">{i + 1}º</span>
                      <Input
                        value={op.label}
                        placeholder={`Item ${i + 1}`}
                        onChange={(e) => {
                          const novas = [...opcoes];
                          novas[i] = { ...op, label: e.target.value };
                          setOpcoes(novas);
                          setConfig((c) => ({ ...c, answer: novas.map((o) => o.id) }));
                        }}
                      />
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 shrink-0 text-destructive"
                        aria-label={`Remover item ${i + 1}`}
                        onClick={() => {
                          const novas = opcoes.filter((o) => o.id !== op.id);
                          setOpcoes(novas);
                          setConfig((c) => ({ ...c, answer: novas.map((o) => o.id) }));
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {inputType === "numero" && (
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="q-unit">Unidade</Label>
                <Select
                  value={unidadeSelecionada}
                  onValueChange={(v) => {
                    setRespostaInput("");
                    setConfig((c) => ({
                      ...c,
                      unit: v,
                      answer: null,
                      prefix: v === "R$" ? "R$" : null,
                      suffix: v === "%" ? "%" : null,
                      format: v === "R$" ? "brl" : v === "%" ? "percent" : "plain",
                    }));
                  }}
                >
                  <SelectTrigger id="q-unit">
                    <SelectValue placeholder="Selecione" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="R$">R$</SelectItem>
                    <SelectItem value="%">%</SelectItem>
                    <SelectItem value="UN">UN</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="q-answer">Resposta</Label>
                <Input
                  id="q-answer"
                  type="text"
                  inputMode="decimal"
                  value={respostaInput}
                  onChange={(e) => handleRespostaNumero(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="q-tol">Tolerância</Label>
                <Input
                  id="q-tol"
                  type="number"
                  min="0"
                  value={(config.tolerance as number) ?? 0}
                  onChange={(e) => setConfig((c) => ({ ...c, tolerance: Number(e.target.value) }))}
                />
              </div>
            </div>
          )}

          {(inputType === "rating" || inputType === "escala") && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="q-min">Mínimo</Label>
                <Input
                  id="q-min"
                  type="number"
                  value={(config.min as number) ?? 1}
                  onChange={(e) => setConfig((c) => ({ ...c, min: Number(e.target.value) }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="q-max">Máximo</Label>
                <Input
                  id="q-max"
                  type="number"
                  value={(config.max as number) ?? (inputType === "rating" ? 5 : 10)}
                  onChange={(e) => setConfig((c) => ({ ...c, max: Number(e.target.value) }))}
                />
              </div>
            </div>
          )}

          {inputType === "textarea" && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="q-minchars">Mínimo de caracteres</Label>
                <Input
                  id="q-minchars"
                  type="number"
                  min="0"
                  value={(config.min_chars as number) ?? 0}
                  onChange={(e) => setConfig((c) => ({ ...c, min_chars: Number(e.target.value) }))}
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="q-rubric">Critério de correção (só o admin vê)</Label>
                <Textarea
                  id="q-rubric"
                  rows={2}
                  className="resize-none"
                  value={(config.rubric as string) ?? ""}
                  onChange={(e) => setConfig((c) => ({ ...c, rubric: e.target.value || null }))}
                />
              </div>
            </div>
          )}

          {autocorrigivel && (
            <div className="space-y-1.5">
              <Label htmlFor="q-expl">
                {temOpcoes && inputType !== "ordenar"
                  ? "Explicação geral da questão (usada quando a alternativa não tem a sua)"
                  : "Explicação da resposta (mostrada no feedback)"}
              </Label>
              <Textarea
                id="q-expl"
                rows={2}
                className="resize-none"
                value={(config.explanation as string) ?? ""}
                onChange={(e) => setConfig((c) => ({ ...c, explanation: e.target.value || null }))}
              />
            </div>
          )}

          <div className="flex items-center justify-between rounded-lg border border-border px-3 py-2.5">
            <Label htmlFor="q-required" className="text-sm">
              Obrigatória
            </Label>
            <Switch id="q-required" checked={isRequired} onCheckedChange={setIsRequired} />
          </div>
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={saveQuestao.isPending}
          >
            Cancelar
          </Button>
          <Button onClick={handleSave} disabled={saveQuestao.isPending}>
            {saveQuestao.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Salvar questão
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
