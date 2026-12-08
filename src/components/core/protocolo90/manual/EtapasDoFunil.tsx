import { ETAPAS_DETALHE, MOTIVOS, texto, type Nomes } from "@/lib/core/protocolo90/modelo";
import { CabecalhoDaAba, Chamada, Tabela, Td, Th } from "../basicos";

export function EtapasDoFunil({ nomes }: { nomes: Nomes }) {
  return (
    <div className="space-y-8">
      <CabecalhoDaAba eyebrow="Funil de agendamento" titulo="Critério de entrada, de saída e tempo máximo em cada etapa">
        O lead só avança quando cumpre o critério de saída. Se passou do tempo máximo, aparece como pendente no reporte do dia com nome, dono e próximo passo.
      </CabecalhoDaAba>

      <Tabela rotulo="Etapas do funil" minWidth={760}>
        <thead>
          <tr>
            <Th>Etapa</Th>
            <Th>Entra quando</Th>
            <Th>Sai quando</Th>
            <Th>Tempo máx.</Th>
            <Th>Dono</Th>
          </tr>
        </thead>
        <tbody>
          {ETAPAS_DETALHE.map((e) => (
            <tr key={e.etapa}>
              <Td className="whitespace-nowrap font-semibold">{e.etapa}</Td>
              <Td className="text-muted-foreground">{e.entra}</Td>
              <Td className="text-muted-foreground">{e.sai}</Td>
              <Td mono className="whitespace-nowrap">{e.tempo}</Td>
              <Td>{texto(e.dono, nomes)}</Td>
            </tr>
          ))}
        </tbody>
      </Tabela>

      <Chamada>
        <b className="font-semibold">Motivos de perda padronizados:</b> {MOTIVOS.map((m) => m.toLowerCase()).join(" · ")}. Ter a lista fechada é o que permite ver o padrão no histórico.
      </Chamada>
    </div>
  );
}
