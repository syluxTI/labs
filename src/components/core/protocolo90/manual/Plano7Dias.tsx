import { Check } from "lucide-react";
import { Cartao, Etiqueta } from "@/components/core/cliente/ds";
import { PLANO_7_DIAS, texto, type Config, type Nomes } from "@/lib/core/protocolo90/modelo";
import { cn } from "@/lib/utils";
import { CabecalhoDaAba } from "../basicos";

export function Plano7Dias({ nomes, config, onMarcarDia }: { nomes: Nomes; config: Config; onMarcarDia: (dia: number, feito: boolean) => void }) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <CabecalhoDaAba eyebrow="Implantação" titulo="Sete dias de operação para o protocolo rodar sozinho">
          Cada dia tem tarefas com dono e um critério de "pronto". Se o critério não foi cumprido, o dia seguinte começa por ele. Contar dias úteis: o Dia 1 é o primeiro dia de operação depois da aprovação de {nomes.gestor}.
        </CabecalhoDaAba>
        <Etiqueta tom={config.plano_feito.length === 7 ? "sucesso" : "marca"}>{config.plano_feito.length}/7 dias concluídos</Etiqueta>
      </div>

      <ol className="space-y-3">
        {PLANO_7_DIAS.map((d, i) => {
          const feito = config.plano_feito.includes(i + 1);
          return (
            <li key={d.titulo}>
              <Cartao as="article" className={cn("grid gap-4 p-4 sm:grid-cols-[92px_minmax(0,1fr)] sm:p-5", feito && "border-core-success/50 bg-core-success-soft/40")}>
                <button
                  type="button"
                  aria-pressed={feito}
                  aria-label={`Dia ${i + 1} concluído`}
                  onClick={() => onMarcarDia(i + 1, !feito)}
                  className={cn("flex h-16 w-full items-center gap-2 rounded-xl border px-3 text-left sm:h-auto sm:flex-col sm:items-start sm:justify-start sm:gap-0.5 sm:border-0 sm:bg-transparent sm:px-0", feito ? "border-core-success" : "border-border")}
                >
                  <span className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">Dia</span>
                  <span className={cn("font-mono text-[2rem] font-bold leading-none", feito ? "text-core-success" : "text-core-brand-ink")}>{i + 1}</span>
                  <span className={cn("ml-auto flex h-6 w-6 items-center justify-center rounded-full border sm:ml-0 sm:mt-2", feito ? "border-core-success bg-core-success text-primary-foreground" : "border-border")} aria-hidden>
                    {feito ? <Check className="h-3.5 w-3.5" /> : null}
                  </span>
                </button>
                <div className="min-w-0 space-y-3">
                  <h3 className="text-lg font-semibold leading-tight">{d.titulo}</h3>
                  <ul className="space-y-2">
                    {d.tarefas.map(([quem, o]) => (
                      <li key={o} className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-2.5 text-[13px] leading-relaxed">
                        <span className="mt-0.5 whitespace-nowrap rounded-md bg-core-subtle px-1.5 py-0.5 font-mono text-[10.5px] font-bold">{texto(quem, nomes)}</span>
                        <span>{texto(o, nomes)}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="border-t border-dashed border-border pt-2.5 text-[13px] text-muted-foreground"><b className="font-semibold text-foreground">Pronto quando:</b> {texto(d.pronto, nomes)}</p>
                </div>
              </Cartao>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
