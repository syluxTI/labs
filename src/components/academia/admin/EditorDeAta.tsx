import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { AtaConteudo } from "@/hooks/academia/useAcademiaAta";

/**
 * Editar a ata inteira.
 *
 * Antes daqui só o `resumo` era editável — `participantes`,
 * `areas_prioritarias` e `proximos_passos` saíam da IA e iam para o aluno sem
 * ninguém poder tocar. Numa ata escrita à mão, isso significaria três seções
 * permanentemente vazias.
 *
 * Dois dos quatro campos são LISTA, e é por isso que o editor do CORE não
 * serve de cópia: lá são sete textos livres, e uma tabela de `<Textarea>`
 * resolve. Aqui precisa de linhas que se somam e se removem.
 */

/** Uma lista de textos simples. */
function ListaDeTextos({
  rotulo,
  ajuda,
  itens,
  onChange,
  placeholder,
}: {
  rotulo: string;
  ajuda?: string;
  itens: string[];
  onChange: (itens: string[]) => void;
  placeholder?: string;
}) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs">{rotulo}</Label>
      {ajuda ? <p className="text-xs text-muted-foreground">{ajuda}</p> : null}
      <div className="space-y-1.5">
        {itens.map((item, i) => (
          <div key={i} className="flex gap-1.5">
            <Input
              value={item}
              placeholder={placeholder}
              onChange={(e) => {
                const novo = [...itens];
                novo[i] = e.target.value;
                onChange(novo);
              }}
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-9 w-9 shrink-0"
              title="Remover"
              onClick={() => onChange(itens.filter((_, j) => j !== i))}
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        ))}
      </div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => onChange([...itens, ""])}
      >
        <Plus className="mr-1.5 h-3.5 w-3.5" />
        Adicionar
      </Button>
    </div>
  );
}

export function EditorDeAta({
  ata,
  onChange,
}: {
  ata: AtaConteudo;
  onChange: (ata: AtaConteudo) => void;
}) {
  const passos = ata.proximos_passos ?? [];

  return (
    <div className="space-y-5">
      <div className="space-y-1.5">
        <Label htmlFor="ata-resumo" className="text-xs">Resumo</Label>
        {/* A instrução que a IA recebe está no schema da edge function: um
            parágrafo escrito PARA O ALUNO ler. Repetir aqui evita que uma
            correção humana mude o tom sem querer. */}
        <p className="text-xs text-muted-foreground">
          Um parágrafo escrito para o aluno ler, não para a equipe.
        </p>
        <Textarea
          id="ata-resumo"
          rows={7}
          className="resize-none text-sm"
          value={ata.resumo ?? ""}
          onChange={(e) => onChange({ ...ata, resumo: e.target.value })}
        />
      </div>

      <ListaDeTextos
        rotulo="Participantes"
        itens={ata.participantes ?? []}
        placeholder="Nome de quem participou"
        onChange={(participantes) => onChange({ ...ata, participantes })}
      />

      <ListaDeTextos
        rotulo="Áreas prioritárias"
        ajuda="Aparecem numeradas, na ordem em que estiverem aqui."
        itens={ata.areas_prioritarias ?? []}
        placeholder="Vendas, Financeiro…"
        onChange={(areas_prioritarias) => onChange({ ...ata, areas_prioritarias })}
      />

      <div className="space-y-1.5">
        <Label className="text-xs">Combinados</Label>
        <p className="text-xs text-muted-foreground">
          O prazo é opcional; a ação, não — sem ela a linha não é gravada.
        </p>
        <div className="space-y-1.5">
          {passos.map((p, i) => (
            <div key={i} className="flex gap-1.5">
              <Input
                className="flex-1"
                placeholder="O que ficou combinado"
                value={p.acao ?? ""}
                onChange={(e) => {
                  const novo = [...passos];
                  novo[i] = { ...novo[i], acao: e.target.value };
                  onChange({ ...ata, proximos_passos: novo });
                }}
              />
              <Input
                className="w-32 shrink-0"
                placeholder="Prazo"
                value={p.prazo ?? ""}
                onChange={(e) => {
                  const novo = [...passos];
                  novo[i] = { ...novo[i], prazo: e.target.value };
                  onChange({ ...ata, proximos_passos: novo });
                }}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-9 w-9 shrink-0"
                title="Remover"
                onClick={() =>
                  onChange({ ...ata, proximos_passos: passos.filter((_, j) => j !== i) })
                }
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          ))}
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => onChange({ ...ata, proximos_passos: [...passos, { acao: "" }] })}
        >
          <Plus className="mr-1.5 h-3.5 w-3.5" />
          Adicionar
        </Button>
      </div>
    </div>
  );
}
