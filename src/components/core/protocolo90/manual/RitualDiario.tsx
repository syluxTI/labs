import { Cartao } from "@/components/core/cliente/ds";
import { RITUAL_DIARIO, texto, type Nomes } from "@/lib/core/protocolo90/modelo";
import { BotaoCopiar, CabecalhoDaAba } from "../basicos";

export function RitualDiario({ nomes }: { nomes: Nomes }) {
  return (
    <div className="space-y-6">
      <CabecalhoDaAba eyebrow="Gestão à vista" titulo="Rotina das lideranças e reunião de sexta">
        Na rotina da operação não cabe reunião diária com a equipe. O alinhamento do dia acontece por mensagem no grupo e no fechamento entre {nomes.gestor} e {nomes.coord}. A equipe toda se reúne uma vez por semana, na sexta.
      </CabecalhoDaAba>

      <ol className="space-y-3">
        {RITUAL_DIARIO.map((b) => {
          const modelo = b.modelo ? texto(b.modelo, nomes) : null;
          return (
            <li key={b.hora}>
              <Cartao as="article" className="grid gap-3 p-4 sm:grid-cols-[110px_minmax(0,1fr)] sm:gap-5 sm:p-5">
                <div>
                  <p className="font-mono text-[1.5rem] font-bold leading-none text-core-brand-ink">{b.hora}</p>
                  <p className="mt-1 font-mono text-[11px] text-muted-foreground">{texto(b.duracao, nomes)}</p>
                </div>
                <div className="min-w-0 space-y-2">
                  <h3 className="text-lg font-semibold leading-tight">{b.titulo}</h3>
                  <p className="text-[13px] text-muted-foreground">{texto(b.conduz, nomes)}</p>
                  {b.itens ? (
                    <ul className="grid gap-1.5 pl-4 text-[13px] leading-relaxed marker:text-core-brand-ink">
                      {b.itens.map((i) => (
                        <li key={i} className="list-disc">{texto(i, nomes)}</li>
                      ))}
                    </ul>
                  ) : null}
                  {modelo ? (
                    <>
                      <pre className="whitespace-pre-wrap rounded-xl bg-core-subtle p-3.5 font-mono text-xs leading-relaxed">{modelo}</pre>
                      <BotaoCopiar texto={modelo} rotulo="Copiar modelo" />
                    </>
                  ) : null}
                </div>
              </Cartao>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
