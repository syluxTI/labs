/**
 * O dropdown de filtro por data que fica ao lado da busca da aba
 * "Excluir módulos". Regras e tipos em filtro-data.ts.
 */
import { useMemo } from "react";
import { CalendarDays, Check, ChevronDown } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import {
  FAIXAS_EM_DIAS,
  FILTRO_QUALQUER,
  mesDe,
  passaNoFiltro,
  rotuloDeMes,
  rotuloDoFiltro,
  type FiltroData,
} from "./filtro-data";

export function FiltroDeData({
  valor,
  onChange,
  datas,
}: {
  valor: FiltroData;
  onChange: (f: FiltroData) => void;
  /** `created_at` dos clientes que a busca por texto já deixou passar. */
  datas: Array<string | null | undefined>;
}) {
  // Contagens e meses saem do recorte atual da busca: o menu mostra o que de
  // fato existe ali, igual ao dropdown de dia da aba Usuários › Evento.
  const { porFaixa, meses } = useMemo(() => {
    const porFaixa = new Map<number, number>(FAIXAS_EM_DIAS.map((d) => [d, 0]));
    const porMes = new Map<string, number>();
    for (const iso of datas) {
      for (const d of FAIXAS_EM_DIAS) {
        if (passaNoFiltro({ tipo: "dias", dias: d }, iso)) {
          porFaixa.set(d, (porFaixa.get(d) ?? 0) + 1);
        }
      }
      const mes = mesDe(iso);
      if (mes) porMes.set(mes, (porMes.get(mes) ?? 0) + 1);
    }
    return {
      porFaixa,
      meses: [...porMes.entries()].sort((a, b) => b[0].localeCompare(a[0])),
    };
  }, [datas]);

  const ativo = valor.tipo !== "qualquer";

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          title="Filtrar por data de cadastro do cliente"
          className={cn(
            "inline-flex h-10 flex-shrink-0 items-center gap-1.5 rounded-md border px-3 text-[12px] transition-colors",
            ativo
              ? "border-primary/50 bg-primary/10 text-foreground"
              : "border-border text-muted-foreground hover:border-primary/50 hover:text-foreground",
          )}
        >
          <CalendarDays className="h-3.5 w-3.5" />
          {rotuloDoFiltro(valor)}
          <ChevronDown className="h-3 w-3 opacity-70" />
        </button>
      </DropdownMenuTrigger>

      {/* Portal no <body>, fora do core-theme do Hub — tema explícito p/ não
          cair na paleta clara do Vanguard. */}
      <DropdownMenuContent
        align="end"
        className="core-theme dark max-h-[60vh] w-[260px] overflow-y-auto"
      >
        <DropdownMenuLabel className="text-[11px] font-normal text-muted-foreground">
          Data de cadastro do cliente
        </DropdownMenuLabel>
        <DropdownMenuSeparator />

        <Opcao
          rotulo="Qualquer data"
          contagem={datas.length}
          ativo={valor.tipo === "qualquer"}
          onSelect={() => onChange(FILTRO_QUALQUER)}
        />
        {FAIXAS_EM_DIAS.map((d) => (
          <Opcao
            key={d}
            rotulo={`Últimos ${d} dias`}
            contagem={porFaixa.get(d) ?? 0}
            ativo={valor.tipo === "dias" && valor.dias === d}
            onSelect={() => onChange({ tipo: "dias", dias: d })}
          />
        ))}

        {meses.length > 0 && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="text-[11px] font-normal text-muted-foreground">
              Por mês
            </DropdownMenuLabel>
            {meses.map(([mes, n]) => (
              <Opcao
                key={mes}
                rotulo={rotuloDeMes(mes)}
                contagem={n}
                ativo={valor.tipo === "mes" && valor.mes === mes}
                onSelect={() => onChange({ tipo: "mes", mes })}
              />
            ))}
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function Opcao({
  rotulo,
  contagem,
  ativo,
  onSelect,
}: {
  rotulo: string;
  contagem: number;
  ativo: boolean;
  onSelect: () => void;
}) {
  return (
    <DropdownMenuItem onSelect={onSelect} className="gap-2">
      <Check className={cn("h-3.5 w-3.5", ativo ? "opacity-100" : "opacity-0")} />
      <span className="flex-1 truncate text-[12px]">{rotulo}</span>
      <span className="flex-shrink-0 text-[10px] text-muted-foreground">{contagem}</span>
    </DropdownMenuItem>
  );
}
