import { Cartao } from "@/components/core/cliente/ds";
import { TEMPERATURAS, texto, type Nomes } from "@/lib/core/protocolo90/modelo";
import { cn } from "@/lib/utils";
import { CabecalhoDaAba, Tabela, Td, Th } from "../basicos";

const BORDA: Record<string, string> = {
  quente: "border-t-core-danger",
  morno: "border-t-core-warning",
  frio: "border-t-core-info",
};
const TITULO: Record<string, string> = {
  quente: "text-core-danger",
  morno: "text-core-warning",
  frio: "text-core-info",
};
const REGRA: Record<string, string> = {
  quente: "bg-core-danger-soft",
  morno: "bg-core-warning-soft",
  frio: "bg-core-info-soft",
};
const CHIP: Record<string, string> = {
  quente: "bg-core-danger-soft text-core-danger",
  morno: "bg-core-warning-soft text-core-warning",
  frio: "bg-core-info-soft text-core-info",
};

export function Temperatura({ nomes }: { nomes: Nomes }) {
  return (
    <div className="space-y-8">
      <CabecalhoDaAba eyebrow="Classificação" titulo="Quente, morno ou frio em uma pergunta">
        Depois de entender o motivo, faça a pergunta-chave: <b className="font-semibold text-foreground">"Quer que eu já veja um horário para você?"</b> A resposta define a temperatura. Coloque a etiqueta na hora.
      </CabecalhoDaAba>

      <div className="grid gap-3 md:grid-cols-3">
        {TEMPERATURAS.map((t) => (
          <Cartao key={t.id} className={cn("space-y-3 border-t-[6px] p-5", BORDA[t.id])}>
            <h3 className={cn("text-lg font-semibold", TITULO[t.id])}>{t.rotulo}</h3>
            <p className={cn("rounded-lg px-3 py-2 text-[14px] font-semibold", REGRA[t.id])}>{t.frase}</p>
            <p className="text-[13px] leading-relaxed">{t.descricao}</p>
            <p className="text-[13px] leading-relaxed"><b className="font-semibold">O que fazer:</b> {texto(t.fazer, nomes)}</p>
          </Cartao>
        ))}
      </div>

      <Tabela rotulo="Temperaturas" minWidth={640}>
        <thead>
          <tr>
            <Th>Temperatura</Th>
            <Th>Em uma frase</Th>
            <Th>Próximo passo</Th>
            <Th>Muda quando</Th>
          </tr>
        </thead>
        <tbody>
          {TEMPERATURAS.map((t) => (
            <tr key={t.id}>
              <Td><span className={cn("rounded-full px-2 py-0.5 text-[11px] font-bold", CHIP[t.id])}>{t.rotulo}</span></Td>
              <Td>{t.emUmaFrase}</Td>
              <Td>{t.proximoPasso}</Td>
              <Td className="text-muted-foreground">{t.mudaQuando}</Td>
            </tr>
          ))}
        </tbody>
      </Tabela>
    </div>
  );
}
