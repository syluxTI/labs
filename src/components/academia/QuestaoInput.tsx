import { useEffect, useMemo, useState } from "react";
import { Star } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { lerNumeroPtBr } from "@/lib/academia/numero-ptbr";
import type { QuestaoPublica } from "@/hooks/academia/useAcademiaAvaliacoes";
import { UploadComprovacao, type ArquivoEnviado } from "./UploadComprovacao";

interface Opcao {
  id: string;
  label: string;
}

interface QuestaoInputProps {
  questao: QuestaoPublica;
  value: unknown;
  onChange: (value: unknown) => void;
  disabled?: boolean;
  /**
   * Prefixa cada alternativa com a sua letra (A, B, C, D…).
   *
   * Opt-in porque só faz sentido onde o aluno precisa se referir a uma
   * alternativa pela letra — a pergunta que interrompe o vídeo, cuja explicação
   * vem escrita em cima delas. Na prova e na atividade a lista se basta.
   */
  letrasNasOpcoes?: boolean;
}

/** A, B, C… Z, e depois AA, AB — o Excel resolveu isto antes de nós. */
function letraDaOpcao(indice: number): string {
  let n = indice;
  let letra = "";
  do {
    letra = String.fromCharCode(65 + (n % 26)) + letra;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return letra;
}

/**
 * Renderiza o campo de resposta conforme o input_type.
 *
 * A questão vem de `academia.questoes_publicas`, ou seja, SEM `answer`. Este
 * componente nunca vê o gabarito — a correção acontece no servidor.
 */
export function QuestaoInput({
  questao,
  value,
  onChange,
  disabled,
  letrasNasOpcoes,
}: QuestaoInputProps) {
  const config = (questao.config ?? {}) as Record<string, any>;
  const opcoes: Opcao[] = Array.isArray(config.options) ? config.options : [];

  // Embaralha uma vez por questão: reordenar a cada render faria as opções
  // pularem enquanto o aluno lê.
  const opcoesOrdenar = useMemo(() => {
    if (questao.input_type !== "ordenar") return opcoes;
    return [...opcoes].sort((a, b) => a.id.localeCompare(b.id)).reverse();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [questao.id]);

  switch (questao.input_type) {
    case "radio":
      return (
        <RadioGroup
          value={typeof value === "string" ? value : ""}
          onValueChange={onChange}
          disabled={disabled}
          className="space-y-2"
        >
          {opcoes.map((op, i) => (
            <label
              key={op.id}
              className="flex cursor-pointer items-center gap-3 rounded-lg border border-border p-3 transition-colors hover:bg-muted/50"
            >
              <RadioGroupItem value={op.id} />
              <span className="text-sm">
                {letrasNasOpcoes && (
                  <span className="mr-1.5 font-semibold">{letraDaOpcao(i)})</span>
                )}
                {op.label}
              </span>
            </label>
          ))}
        </RadioGroup>
      );

    case "checkbox": {
      const marcadas: string[] = Array.isArray(value) ? value : [];
      return (
        <div className="space-y-2">
          {opcoes.map((op, i) => (
            <label
              key={op.id}
              className="flex cursor-pointer items-center gap-3 rounded-lg border border-border p-3 transition-colors hover:bg-muted/50"
            >
              <Checkbox
                checked={marcadas.includes(op.id)}
                disabled={disabled}
                onCheckedChange={(v) =>
                  onChange(v ? [...marcadas, op.id] : marcadas.filter((m) => m !== op.id))
                }
              />
              <span className="text-sm">
                {letrasNasOpcoes && (
                  <span className="mr-1.5 font-semibold">{letraDaOpcao(i)})</span>
                )}
                {op.label}
              </span>
            </label>
          ))}
        </div>
      );
    }

    case "ordenar": {
      // Sem drag aqui: o aluno numera. É acessível e não exige ponteiro.
      const ordem: string[] = Array.isArray(value) ? value : [];
      return (
        <div className="space-y-2">
          <p className="text-xs text-muted-foreground">
            Clique na ordem certa, do primeiro ao último.
          </p>
          {opcoesOrdenar.map((op) => {
            const pos = ordem.indexOf(op.id);
            return (
              <button
                key={op.id}
                type="button"
                disabled={disabled}
                onClick={() =>
                  onChange(pos >= 0 ? ordem.filter((o) => o !== op.id) : [...ordem, op.id])
                }
                className={cn(
                  "flex w-full items-center gap-3 rounded-lg border p-3 text-left text-sm transition-colors",
                  pos >= 0
                    ? "border-brl-primary bg-brl-primary/5"
                    : "border-border hover:bg-muted/50",
                )}
              >
                <span
                  className={cn(
                    "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-medium",
                    pos >= 0 ? "bg-brl-primary text-white" : "bg-muted text-muted-foreground",
                  )}
                >
                  {pos >= 0 ? pos + 1 : "–"}
                </span>
                {op.label}
              </button>
            );
          })}
        </div>
      );
    }

    case "textarea": {
      const texto = typeof value === "string" ? value : "";
      const min = Number(config.min_chars ?? 0);
      return (
        <div className="space-y-1.5">
          <Textarea
            value={texto}
            onChange={(e) => onChange(e.target.value)}
            disabled={disabled}
            rows={6}
            maxLength={config.max_chars ?? undefined}
            placeholder={config.placeholder ?? "Escreva sua resposta"}
            className="resize-none"
          />
          {min > 0 && (
            <p
              className={cn(
                "text-xs",
                texto.length >= min ? "text-muted-foreground" : "text-amber-600",
              )}
            >
              {texto.length} / {min} caracteres mínimos
            </p>
          )}
        </div>
      );
    }

    case "textarea_multi": {
      const partes: Array<{ key: string; label: string; min_chars?: number }> = Array.isArray(
        config.parts,
      )
        ? config.parts
        : [];
      const atual = (value && typeof value === "object" ? value : {}) as Record<string, string>;
      return (
        <div className="space-y-4">
          {partes.map((p) => (
            <div key={p.key} className="space-y-1.5">
              <Label className="text-sm">{p.label}</Label>
              <Textarea
                value={atual[p.key] ?? ""}
                onChange={(e) => onChange({ ...atual, [p.key]: e.target.value })}
                disabled={disabled}
                rows={4}
                className="resize-none"
              />
            </div>
          ))}
        </div>
      );
    }

    case "rating": {
      const max = Number(config.max ?? 5);
      const nota = Number(value ?? 0);
      return (
        <div className="flex gap-1">
          {Array.from({ length: max }, (_, i) => i + 1).map((n) => (
            <button
              key={n}
              type="button"
              disabled={disabled}
              onClick={() => onChange(n)}
              aria-label={`Nota ${n}`}
              // Medido: com `p-0.5` o alvo dava 32px, e estrelas ficam
              // encostadas uma na outra — errar a nota por um pixel num
              // formulário é frustração barata de evitar. `p-2` leva o alvo a
              // 44px no celular, sem mudar o tamanho da estrela.
              className="p-2 sm:p-0.5"
            >
              <Star
                className={cn(
                  "h-7 w-7",
                  n <= nota ? "fill-yellow-400 text-yellow-400" : "text-muted-foreground",
                )}
              />
            </button>
          ))}
        </div>
      );
    }

    case "escala": {
      const min = Number(config.min ?? 1);
      const max = Number(config.max ?? 10);
      const atual = value === null || value === undefined ? null : Number(value);
      return (
        <div className="flex flex-wrap gap-1.5">
          {Array.from({ length: max - min + 1 }, (_, i) => min + i).map((n) => (
            <button
              key={n}
              type="button"
              disabled={disabled}
              onClick={() => onChange(n)}
              className={cn(
                "h-10 w-10 rounded-lg border text-sm transition-colors",
                atual === n
                  ? "border-brl-primary bg-brl-primary text-white"
                  : "border-border hover:bg-muted/50",
              )}
            >
              {n}
            </button>
          ))}
        </div>
      );
    }

    case "numero":
      return (
        <CampoNumero
          value={value}
          onChange={onChange}
          disabled={disabled}
          prefixo={config.prefix ?? null}
          sufixo={config.suffix ?? config.unit ?? null}
        />
      );

    case "upload":
      return (
        <UploadComprovacao
          value={value as { arquivos?: ArquivoEnviado[] } | null}
          onChange={onChange}
          disabled={disabled}
          accept={config.accept ?? undefined}
          maxFiles={Number(config.max_files ?? 3)}
        />
      );

    default:
      return (
        <p className="text-sm text-destructive">
          Tipo de questão não suportado: {questao.input_type}
        </p>
      );
  }
}

/** true quando o valor conta como respondido (espelha o check da RPC de envio). */
export function respostaPreenchida(questao: QuestaoPublica, value: unknown): boolean {
  if (value === null || value === undefined) return false;
  const config = (questao.config ?? {}) as Record<string, any>;

  if (typeof value === "string") {
    const min = Number(config.min_chars ?? 0);
    return value.trim().length > 0 && value.trim().length >= min;
  }
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === "object") {
    // Upload vem antes do ramo de `textarea_multi`: a comprovação também é um
    // objeto, e sem este caso ela cairia na checagem de `parts` — que está
    // vazia numa questão de upload — e a questão jamais contaria como
    // respondida, travando o envio da prova.
    if (questao.input_type === "upload") {
      const arquivos = (value as { arquivos?: unknown[] }).arquivos;
      return Array.isArray(arquivos) && arquivos.length > 0;
    }
    const partes: Array<{ key: string }> = Array.isArray(config.parts) ? config.parts : [];
    const atual = value as Record<string, string>;
    return partes.length > 0 && partes.every((p) => (atual[p.key] ?? "").trim().length > 0);
  }
  return true;
}

/**
 * Campo de cálculo.
 *
 * Não é `<input type="number">`, e a diferença não é cosmética: com ele, o que
 * o aluno digita passa por `Number()`, e `Number("6,00")` é `NaN` — a resposta
 * certa seria enviada como vazia. O campo guarda o TEXTO digitado e devolve o
 * número lido por `lerNumeroPtBr`, que entende "6,00", "1.234,56", "R$ 6,00" e
 * também o "6.00" de quem usa o teclado numérico.
 *
 * O texto vive em estado local porque o número não serve para redigitar: se o
 * campo mostrasse sempre o valor já convertido, digitar "6," viraria "6" no
 * meio da digitação e o aluno perderia a vírgula a cada tecla.
 */
function CampoNumero({
  value,
  onChange,
  disabled,
  prefixo,
  sufixo,
}: {
  value: unknown;
  onChange: (value: unknown) => void;
  disabled?: boolean;
  prefixo?: string | null;
  sufixo?: string | null;
}) {
  const [texto, setTexto] = useState(() =>
    value === null || value === undefined ? "" : String(value).replace(".", ","),
  );

  // Só ressincroniza quando o valor de fora deixa de bater com o que está
  // escrito — por exemplo, ao retomar uma tentativa salva. Sem esta guarda, o
  // valor convertido sobrescreveria a digitação em curso.
  useEffect(() => {
    const lido = lerNumeroPtBr(texto);
    if (value === null || value === undefined) {
      if (texto !== "" && lido !== null) setTexto("");
      return;
    }
    if (lido !== value) setTexto(String(value).replace(".", ","));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  return (
    <div className="flex items-center gap-2">
      <div className="relative max-w-[14rem]">
        {prefixo && (
          <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm font-medium text-muted-foreground">
            {prefixo}
          </span>
        )}
        <Input
          // `decimal` abre o teclado numérico com vírgula no celular; `text`
          // é o que permite guardar a vírgula enquanto se digita.
          type="text"
          inputMode="decimal"
          value={texto}
          disabled={disabled}
          onChange={(e) => {
            setTexto(e.target.value);
            onChange(lerNumeroPtBr(e.target.value));
          }}
          className={cn(prefixo && "pl-10", sufixo && "pr-10")}
        />
        {sufixo && (
          <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm font-medium text-muted-foreground">
            {sufixo}
          </span>
        )}
      </div>
    </div>
  );
}
