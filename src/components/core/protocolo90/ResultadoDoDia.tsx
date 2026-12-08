import { useMemo, useState, type ReactNode } from "react";
import { Cartao, EstadoVazio, Etiqueta } from "@/components/core/cliente/ds";
import {
  CANAIS_DE_ENTRADA,
  INDICADORES,
  MOTIVOS,
  agendouPorPessoa,
  calcularDia,
  estadoDoIndicador,
  fmtCurta,
  fmtData,
  leituraDoDia,
  nomeDoDiaDaSemana,
  pessoasDoProtocolo,
  resumoDoDia,
  valorDoIndicador,
  veredito,
  type Config,
  type DiaLancado,
} from "@/lib/core/protocolo90/modelo";
import { cn } from "@/lib/utils";
import { Barras, BotaoCopiar, CartaoDeVeredito, Eyebrow, Funil, Kpi, Tabela, Td, Th } from "./basicos";

export function ResultadoDoDia({
  config,
  empresa,
  rascunho,
  salvos,
  diaInicial,
}: {
  config: Config;
  empresa: string | null;
  rascunho: DiaLancado;
  salvos: DiaLancado[];
  diaInicial?: string | null;
}) {
  const [escolhido, setEscolhido] = useState<string | null>(diaInicial ?? null);
  const dia = escolhido ? salvos.find((d) => d.data === escolhido) ?? rascunho : rascunho;
  const emEdicao = !escolhido;
  const existe = salvos.some((d) => d.data === dia.data);
  const ultimos = useMemo(() => salvos.slice(-14).reverse(), [salvos]);
  const titulo = dia.data ? `${capitalizar(nomeDoDiaDaSemana(dia.data))}, ${fmtData(dia.data)}${emEdicao && !existe ? " · ainda não salvo" : ""}` : "Resultado";

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <Eyebrow>Resultado do dia</Eyebrow>
        <h2 className="text-[22px] font-semibold leading-tight tracking-tight sm:text-[26px]">{titulo}</h2>
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Escolher dia">
          <Chip ativo={emEdicao} onClick={() => setEscolhido(null)}>Em edição</Chip>
          {ultimos.map((d) => (
            <Chip key={d.data} ativo={escolhido === d.data} onClick={() => setEscolhido(d.data)}>{fmtCurta(d.data)}</Chip>
          ))}
        </div>
      </div>
      <RelatorioDoDia o={dia} config={config} empresa={empresa} />
    </div>
  );
}

function Chip({ ativo, onClick, children }: { ativo: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" role="radio" aria-checked={ativo} onClick={onClick} className={cn("h-8 rounded-lg border px-2.5 font-mono text-xs font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", ativo ? "border-core-brand bg-core-brand text-primary-foreground" : "border-border bg-card hover:border-core-brand")}>
      {children}
    </button>
  );
}

function capitalizar(s: string) {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

export function RelatorioDoDia({ o, config, empresa }: { o: DiaLancado; config: Config; empresa: string | null }) {
  const c = useMemo(() => calcularDia(o, config.rituais), [o, config.rituais]);
  const v = veredito(c, "dia");
  const leitura = useMemo(() => leituraDoDia(o, c, config.rituais, config), [o, c, config]);
  const resumo = useMemo(() => resumoDoDia(o, c, config, empresa), [o, c, config, empresa]);
  const pessoas = pessoasDoProtocolo(config);

  if (!c.total) {
    return (
      <EstadoVazio titulo="Sem números para este dia.">Lance a entrada de leads na aba Lançar o dia.</EstadoVazio>
    );
  }

  const perdas = MOTIVOS.map((m) => [m, o.perdas[m] || 0] as [string, number]).filter((r) => r[1] > 0);

  return (
    <div className="space-y-5">
      <CartaoDeVeredito v={v} apoio={`${v.naMeta} na meta · ${v.atencao} em atenção · ${v.fora} fora da meta. ${c.total} leads e ${o.f_ag} agendamentos.`} />

      <div className="grid gap-2.5 [grid-template-columns:repeat(auto-fill,minmax(160px,1fr))]" aria-label="Indicadores do dia">
        {INDICADORES.map((ind) => {
          const valor = valorDoIndicador(c, ind.id);
          const extra = ind.id === "tpr" && c.amN ? `${c.amOk} de ${c.amN} amostras ≤ 3 min` : ind.id === "rit" ? `${c.ritD} de ${c.ritN}` : undefined;
          return <Kpi key={ind.id} ind={ind} valor={valor} estado={estadoDoIndicador(ind, valor)} extra={extra} />;
        })}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Cartao className="space-y-3 p-4">
          <h3 className="text-[15px] font-semibold">Funil do dia</h3>
          <Funil etapas={[["Leads", c.total], ["Qualificados", o.f_qual], ["Horário ofertado", o.f_ofer], ["Agendados", o.f_ag]]} />
        </Cartao>
        <Cartao className="space-y-4 p-4">
          <h3 className="text-[15px] font-semibold">Origem e temperatura</h3>
          <Barras rotulo="Leads por canal" linhas={CANAIS_DE_ENTRADA.map((canal) => [canal.curto, o[canal.id]] as [string, number])} />
          <Barras rotulo="Leads por temperatura" tom="alerta" linhas={[["Quentes", o.t_q], ["Mornos", o.t_m], ["Frios", o.t_f]]} />
        </Cartao>
        <Cartao className="space-y-3 p-4">
          <h3 className="text-[15px] font-semibold">Agendamentos por pessoa</h3>
          <Barras rotulo="Agendamentos por pessoa" linhas={pessoas.map((p) => [p, agendouPorPessoa(o, p)] as [string, number])} />
        </Cartao>
        <Cartao className="space-y-3 p-4">
          <h3 className="text-[15px] font-semibold">Perdas por motivo</h3>
          {o.f_perd && perdas.length ? <Barras rotulo="Perdas por motivo" tom="perigo" linhas={perdas} /> : <p className="text-sm text-muted-foreground">Nenhuma perda registrada.</p>}
        </Cartao>
      </div>

      <Cartao className="space-y-3 p-4">
        <h3 className="text-[15px] font-semibold">Leitura do dia</h3>
        <ul className="grid gap-1.5 pl-5 text-[13px] leading-relaxed marker:text-core-brand-ink">
          {leitura.map((l) => <li key={l} className="list-disc">{l}</li>)}
          {o.gargalo ? <li className="list-disc"><b className="font-semibold">Gargalo:</b> {o.gargalo}</li> : null}
          {o.acoes ? <li className="list-disc whitespace-pre-line"><b className="font-semibold">Ações para amanhã:</b> {o.acoes}</li> : null}
        </ul>
      </Cartao>

      {o.pendentes.length ? (
        <div className="space-y-3">
          <h3 className="text-[15px] font-semibold">Pendentes para o fechamento ({o.pendentes.length})</h3>
          <Tabela rotulo="Pendentes" minWidth={640}>
            <thead>
              <tr><Th>Cliente</Th><Th>Temp.</Th><Th>Etapa</Th><Th>Próximo passo</Th><Th>Dono</Th><Th>Prazo</Th></tr>
            </thead>
            <tbody>
              {o.pendentes.map((p, i) => (
                <tr key={i}>
                  <Td className="font-semibold">{p.nome}</Td>
                  <Td><Etiqueta tom={p.temp === "Quente" ? "perigo" : "alerta"}>{p.temp}</Etiqueta></Td>
                  <Td>{p.etapa}</Td>
                  <Td>{p.prox}</Td>
                  <Td>{p.dono}</Td>
                  <Td>{p.prazo}</Td>
                </tr>
              ))}
            </tbody>
          </Tabela>
        </div>
      ) : null}

      <Cartao className="space-y-2 p-4">
        <h3 className="text-[15px] font-semibold">Conferência de {config.gestor.trim() || "gestão"}</h3>
        <p className="flex flex-wrap items-center gap-2 text-[13px]">
          {o.conferido === "ok" ? <Etiqueta tom="sucesso">Conferido, sem divergência</Etiqueta> : o.conferido === "div" ? <Etiqueta tom="perigo">Conferido, com divergência</Etiqueta> : <Etiqueta>Pendente</Etiqueta>}
          {o.aud_qtd ? <span>· {o.aud_qtd} conversas auditadas, nota média {o.aud_nota} de 8</span> : null}
        </p>
        {o.parecer ? <p className="text-[13px] leading-relaxed">{o.parecer}</p> : null}
      </Cartao>

      <div>
        <BotaoCopiar texto={resumo} rotulo="Copiar resumo para o WhatsApp" variante="botao" />
      </div>
    </div>
  );
}
