import { Cartao } from "@/components/core/cliente/ds";
import { DIAGNOSTICO, METAS_SEMANA_1, REGRAS, texto, type Nomes } from "@/lib/core/protocolo90/modelo";
import { CabecalhoDaAba, Eyebrow, Tabela, Td, Th } from "../basicos";

export function VisaoGeral({ nomes }: { nomes: Nomes }) {
  return (
    <div className="space-y-8">
      <CabecalhoDaAba eyebrow="Diagnóstico" titulo="Muita gente atendendo, nenhum dono para o lead">
        Hoje quem chama {nomes.empresa === "a empresa" ? "a empresa" : nomes.empresa} no WhatsApp pode esperar horas. Uma IA genérica responde primeiro, sem saber o nome, o motivo ou a condição de pagamento da pessoa. Ninguém tem a responsabilidade clara de assumir a conversa, então todo mundo acha que outro vai responder. O problema não é falta de gente. É falta de regra de posse, de tempo e de etapa.
      </CabecalhoDaAba>

      <Cartao className="grid overflow-hidden p-0 sm:grid-cols-2 lg:grid-cols-4" aria-label="Diagnóstico">
        {DIAGNOSTICO.map((d) => (
          <div key={d.titulo} className="grid content-start gap-1 border-b border-border p-4 last:border-b-0 sm:border-r sm:[&:nth-child(2n)]:border-r-0 lg:border-b-0 lg:[&:nth-child(2n)]:border-r lg:last:border-r-0">
            <span className={d.k === "IA" ? "font-mono text-[1.6rem] font-bold text-core-brand-ink" : "font-mono text-[1.6rem] font-bold text-core-danger"}>{d.k}</span>
            <b className="text-[14px] font-semibold">{d.titulo}</b>
            <span className="text-[13px] text-muted-foreground">{d.texto}</span>
          </div>
        ))}
      </Cartao>

      <div className="space-y-4">
        <div className="space-y-1">
          <Eyebrow>A nova regra do jogo</Eyebrow>
          <h2 className="text-[22px] font-semibold leading-tight tracking-tight">Seis regras que valem a partir do Dia 1</h2>
        </div>
        <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {REGRAS.map((r, i) => (
            <li key={r.titulo}>
              <Cartao className="h-full p-4">
                <p className="text-[15px] font-semibold leading-snug">{i + 1}. {r.titulo}</p>
                <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">{texto(r.texto, nomes)}</p>
              </Cartao>
            </li>
          ))}
        </ol>
      </div>

      <div className="space-y-4">
        <div className="max-w-3xl space-y-1">
          <Eyebrow>Metas da semana 1</Eyebrow>
          <h2 className="text-[22px] font-semibold leading-tight tracking-tight">O que vamos medir</h2>
          <p className="text-[14px] text-muted-foreground">Metas iniciais. Depois do Dia 7, {nomes.gestor} ajusta com base nos números reais da primeira semana.</p>
        </div>
        <Tabela rotulo="Metas da semana 1">
          <thead>
            <tr>
              <Th>Indicador</Th>
              <Th>Como medir</Th>
              <Th>Meta</Th>
            </tr>
          </thead>
          <tbody>
            {METAS_SEMANA_1.map((m) => (
              <tr key={m.indicador}>
                <Td className="font-semibold">{texto(m.indicador, nomes)}</Td>
                <Td className="text-muted-foreground">{texto(m.como, nomes)}</Td>
                <Td mono>{m.meta}</Td>
              </tr>
            ))}
          </tbody>
        </Tabela>
      </div>
    </div>
  );
}
