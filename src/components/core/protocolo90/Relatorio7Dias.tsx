import { useMemo, useState, type ReactNode } from "react";
import { Download } from "lucide-react";
import { Cartao, EstadoVazio, Etiqueta } from "@/components/core/cliente/ds";
import {
  INDICADORES,
  MOTIVOS,
  agendouPorPessoa,
  agregarPeriodo,
  calcularDia,
  estadoDoIndicador,
  fmtCurta,
  fmtData,
  formatarValor,
  hojeIso,
  leituraDaSemana,
  linhasCsv,
  nomeDoDiaDaSemana,
  paraCsv,
  pessoasDoProtocolo,
  resumoDaSemana,
  valorDoIndicador,
  veredito,
  type Config,
  type DiaLancado,
} from "@/lib/core/protocolo90/modelo";
import { cn } from "@/lib/utils";
import { Barras, BotaoCopiar, CampoSelecao, CartaoDeVeredito, Eyebrow, Funil, Kpi, Pilula, Tabela, Td, Th } from "./basicos";

export function Relatorio7Dias({ config, empresa, salvos }: { config: Config; empresa: string | null; salvos: DiaLancado[] }) {
  const dias = useMemo(() => salvos.map((d) => d.data), [salvos]);
  const [fim, setFim] = useState<string>("");
  const dataFinal = fim && dias.includes(fim) ? fim : dias[dias.length - 1] ?? "";
  const lista = useMemo(() => salvos.filter((d) => d.data <= dataFinal).slice(-7), [salvos, dataFinal]);
  const [csvStatus, setCsvStatus] = useState("");

  function baixarCsv() {
    if (!salvos.length) {
      setCsvStatus("Nenhum dia salvo ainda.");
      return;
    }
    const nome = `Reporte_${(empresa ?? "Protocolo90s").replace(/\s+/g, "_")}_todos_os_dias_${hojeIso()}.csv`;
    const blob = new Blob([paraCsv(linhasCsv(salvos, config))], { type: "text/csv;charset=utf-8" });
    try {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = nome;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setCsvStatus(`${salvos.length} dia(s) na planilha.`);
    } catch {
      setCsvStatus("Não foi possível baixar.");
    }
  }

  return (
    <div className="space-y-5">
      <div className="space-y-3">
        <div className="max-w-3xl space-y-1">
          <Eyebrow>Relatório consolidado</Eyebrow>
          <h2 className="text-[22px] font-semibold leading-tight tracking-tight sm:text-[26px]">Resultados dos 7 dias</h2>
          <p className="text-[14px] text-muted-foreground">Pega os 7 últimos dias lançados até a data final escolhida. Na implantação, use o Dia 7 como data final.</p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <CampoSelecao rotulo="Data final" valor={dataFinal} onChange={setFim} opcoes={dias.length ? [...dias].reverse().map((d) => ({ valor: d, rotulo: fmtData(d) })) : [{ valor: "", rotulo: "Nenhum dia lançado" }]} className="min-w-[170px]" />
          <button type="button" onClick={baixarCsv} className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-[13px] font-semibold hover:border-core-brand"><Download className="h-4 w-4" aria-hidden />Baixar planilha de todos os dias (CSV)</button>
          {csvStatus ? <span className="text-xs text-muted-foreground">{csvStatus}</span> : null}
        </div>
      </div>

      {lista.length === 0 ? (
        <EstadoVazio titulo="Nenhum dia lançado ainda.">O relatório aparece aqui a partir do primeiro dia salvo em Lançar o dia.</EstadoVazio>
      ) : (
        <Corpo lista={lista} config={config} empresa={empresa} />
      )}
    </div>
  );
}

function Corpo({ lista, config, empresa }: { lista: DiaLancado[]; config: Config; empresa: string | null }) {
  const agg = useMemo(() => agregarPeriodo(lista, config), [lista, config]);
  const c = agg.c;
  const v = veredito(c, "semana");
  const primeiro = useMemo(() => calcularDia(lista[0], config.rituais), [lista, config.rituais]);
  const ultimo = useMemo(() => calcularDia(lista[lista.length - 1], config.rituais), [lista, config.rituais]);
  const leitura = useMemo(() => leituraDaSemana(lista, agg, config), [lista, agg, config]);
  const resumo = useMemo(() => resumoDaSemana(lista, agg, leitura, empresa), [lista, agg, leitura, empresa]);
  const pessoas = pessoasDoProtocolo(config);
  const porDia = useMemo(() => lista.map((o) => ({ o, c: calcularDia(o, config.rituais) })), [lista, config.rituais]);
  const pendentesDoUltimo = lista[lista.length - 1].pendentes;
  const perdas = MOTIVOS.map((m) => [m, agg.soma.perdas[m] || 0] as [string, number]).filter((r) => r[1] > 0).sort((a, b) => b[1] - a[1]);
  const rituais = agg.rituais.map((r) => [r.ritual.nome, Math.round((r.feitos / r.dias) * 100)] as [string, number]).sort((a, b) => a[1] - b[1]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b-2 border-core-brand pb-3">
        <div className="space-y-1">
          <Eyebrow>{empresa ? `${empresa} · ` : ""}Relatório consolidado de atendimento</Eyebrow>
          <h2 className="text-[22px] font-semibold leading-tight tracking-tight">{fmtData(lista[0].data)} a {fmtData(lista[lista.length - 1].data)}</h2>
        </div>
        <Etiqueta>{lista.length} de 7 dias lançados</Etiqueta>
      </div>

      <CartaoDeVeredito v={v} apoio={`${c.total} leads, ${agg.soma.f_ag} agendamentos (${c.agend == null ? "–" : `${c.agend}%`}), ${agg.soma.compareceram} clientes atendidos e ${agg.soma.f_perd} perdidos no período.`} />

      <div className="grid gap-2.5 [grid-template-columns:repeat(auto-fill,minmax(160px,1fr))]" aria-label="Indicadores do período">
        {INDICADORES.map((ind) => {
          const a = valorDoIndicador(primeiro, ind.id);
          const b = valorDoIndicador(ultimo, ind.id);
          let delta: ReactNode = null;
          if (a != null && b != null && lista.length > 1) {
            const dd = b - a;
            const melhor = ind.menorMelhor ? dd < 0 : dd > 0;
            delta = <span className={cn("font-mono text-[11px] font-bold", dd === 0 ? "text-muted-foreground" : melhor ? "text-core-success" : "text-core-danger")}>{dd > 0 ? "+" : ""}{dd}{ind.unidade === "%" ? " p.p." : "s"} do 1º ao último dia</span>;
          }
          const valor = valorDoIndicador(c, ind.id);
          return <Kpi key={ind.id} ind={ind} valor={valor} estado={estadoDoIndicador(ind, valor)} delta={delta} />;
        })}
      </div>

      <Cartao className="space-y-3 p-4">
        <h3 className="text-[15px] font-semibold">Dia a dia</h3>
        <ul className="flex flex-wrap gap-3 text-xs text-muted-foreground" aria-label="Legenda">
          <li className="flex items-center gap-1.5"><span aria-hidden className="h-2.5 w-2.5 rounded-sm bg-secondary ring-1 ring-border" />Leads</li>
          <li className="flex items-center gap-1.5"><span aria-hidden className="h-2.5 w-2.5 rounded-sm bg-core-brand" />Agendados</li>
          <li className="flex items-center gap-1.5"><span aria-hidden className="h-2.5 w-2.5 rounded-full bg-core-danger" />Pessoa em até 3 min (%)</li>
        </ul>
        <GraficoDiaADia porDia={porDia} />
      </Cartao>

      <Tabela rotulo="Dia a dia" minWidth={860}>
        <thead>
          <tr>
            <Th>Dia</Th><Th alinhar="right">Leads</Th><Th>≤ 3 min</Th><Th alinhar="right">Tempo</Th><Th alinhar="right">Agend.</Th><Th>Taxa</Th><Th>Quentes</Th><Th>D-1</Th><Th>Comparec.</Th><Th>Rituais</Th><Th>Status</Th>
          </tr>
        </thead>
        <tbody>
          {porDia.map(({ o, c: x }) => {
            const vv = veredito(x, "dia");
            const p = (id: string) => {
              const ind = INDICADORES.find((z) => z.id === id)!;
              const valor = valorDoIndicador(x, id);
              return <Td><Pilula estado={estadoDoIndicador(ind, valor)}>{formatarValor(ind, valor)}</Pilula></Td>;
            };
            return (
              <tr key={o.data}>
                <Td mono className="whitespace-nowrap"><b>{fmtCurta(o.data)}</b> <span className="text-muted-foreground">{nomeDoDiaDaSemana(o.data).slice(0, 3)}</span></Td>
                <Td mono alinhar="right">{x.total}</Td>
                {p("sla")}
                <Td mono alinhar="right">{x.tpr == null ? "–" : `${x.tpr}s`}</Td>
                <Td mono alinhar="right">{o.f_ag}</Td>
                {p("agend")}{p("quentes")}{p("d1")}{p("comp")}{p("rit")}
                <Td><Pilula estado={vv.estado}>{vv.rotulo.replace("Dia ", "")}</Pilula></Td>
              </tr>
            );
          })}
        </tbody>
      </Tabela>

      <div className="grid gap-4 md:grid-cols-2">
        <Cartao className="space-y-3 p-4">
          <h3 className="text-[15px] font-semibold">Funil acumulado</h3>
          <Funil etapas={[["Leads", c.total], ["Qualificados", agg.soma.f_qual], ["Horário ofertado", agg.soma.f_ofer], ["Agendados", agg.soma.f_ag], ["Compareceram", agg.soma.compareceram]]} />
        </Cartao>
        <Cartao className="space-y-3 p-4">
          <h3 className="text-[15px] font-semibold">Temperatura no período</h3>
          <Barras rotulo="Temperatura no período" tom="alerta" linhas={[["Quentes", agg.soma.t_q], ["Quentes agendados", agg.soma.t_qa], ["Mornos", agg.soma.t_m], ["Frios", agg.soma.t_f]]} />
          <p className="text-xs text-muted-foreground">Origem: WhatsApp {agg.soma.in_wpp} · Telefone {agg.soma.in_tel} · Site {agg.soma.in_site} · Presencial {agg.soma.in_out}</p>
        </Cartao>
        <Cartao className="space-y-3 p-4">
          <h3 className="text-[15px] font-semibold">Agendamentos por pessoa</h3>
          <Barras rotulo="Agendamentos por pessoa" linhas={pessoas.map((p) => [p, agendouPorPessoa(agg.soma, p)] as [string, number]).sort((a, b) => b[1] - a[1])} />
          {pessoas.length ? (
            <p className="text-xs text-muted-foreground">
              {pessoas.map((p) => {
                const x = agg.soma.pessoas[p];
                return `${p} ${x?.leads ? `${Math.round((x.ag / x.leads) * 100)}%` : "–"}`;
              }).join(" · ")} de conversão sobre os leads atendidos
            </p>
          ) : null}
        </Cartao>
        <Cartao className="space-y-3 p-4">
          <h3 className="text-[15px] font-semibold">Perdas por motivo</h3>
          {agg.soma.f_perd && perdas.length ? <Barras rotulo="Perdas por motivo" tom="perigo" linhas={perdas} /> : <p className="text-sm text-muted-foreground">Nenhuma perda registrada.</p>}
        </Cartao>
      </div>

      <Cartao className="space-y-3 p-4">
        <h3 className="text-[15px] font-semibold">Cumprimento dos rituais</h3>
        {rituais.length ? <Barras rotulo="Rituais cumpridos" tom="sucesso" unidade="%" linhas={rituais} /> : <p className="text-sm text-muted-foreground">Nenhum ritual configurado no período.</p>}
        <p className="text-xs text-muted-foreground">Percentual de dias em que cada ritual foi cumprido. Ritual de um dia só conta só naquele dia.</p>
      </Cartao>

      <div className="grid gap-4 md:grid-cols-2">
        <Cartao className="space-y-3 p-4">
          <h3 className="text-[15px] font-semibold">O que avançou</h3>
          <ul className="grid gap-1.5 pl-5 text-[13px] leading-relaxed marker:text-core-success">
            {leitura.avancou.length ? leitura.avancou.map((x) => <li key={x} className="list-disc">{x}</li>) : <li className="list-disc text-muted-foreground">Nenhum indicador na meta ainda.</li>}
          </ul>
        </Cartao>
        <Cartao className="space-y-3 p-4">
          <h3 className="text-[15px] font-semibold">Pontos de atenção</h3>
          <ul className="grid gap-1.5 pl-5 text-[13px] leading-relaxed marker:text-core-warning">
            {leitura.atencao.length ? leitura.atencao.map((x) => <li key={x} className="list-disc">{x}</li>) : <li className="list-disc text-muted-foreground">Nenhum indicador fora da meta.</li>}
          </ul>
        </Cartao>
      </div>

      <Cartao className="space-y-3 border-core-brand p-4">
        <h3 className="text-[15px] font-semibold">Recomendações para a semana 2</h3>
        <ul className="grid gap-1.5 pl-5 text-[13px] leading-relaxed marker:text-core-brand-ink">
          {leitura.recomendacoes.map((x) => <li key={x} className="list-disc">{x}</li>)}
        </ul>
      </Cartao>

      {pendentesDoUltimo.length ? (
        <div className="space-y-3">
          <h3 className="text-[15px] font-semibold">Pendentes em aberto no último dia</h3>
          <Tabela rotulo="Pendentes em aberto" minWidth={560}>
            <thead><tr><Th>Cliente</Th><Th>Temp.</Th><Th>Etapa</Th><Th>Próximo passo</Th><Th>Dono</Th></tr></thead>
            <tbody>
              {pendentesDoUltimo.map((p, i) => (
                <tr key={i}><Td className="font-semibold">{p.nome}</Td><Td>{p.temp}</Td><Td>{p.etapa}</Td><Td>{p.prox}</Td><Td>{p.dono}</Td></tr>
              ))}
            </tbody>
          </Tabela>
        </div>
      ) : null}

      <div>
        <BotaoCopiar texto={resumo} rotulo="Copiar resumo para o WhatsApp" variante="botao" />
      </div>
    </div>
  );
}

function GraficoDiaADia({ porDia }: { porDia: Array<{ o: DiaLancado; c: ReturnType<typeof calcularDia> }> }) {
  const W = 640;
  const H = 230;
  const pl = 34;
  const pr = 34;
  const pt = 16;
  const pb = 32;
  const n = porDia.length;
  const cw = (W - pl - pr) / n;
  const maxL = Math.ceil(Math.max(1, ...porDia.map((d) => d.c.total)) / 10) * 10;
  const y = (v: number) => pt + (H - pt - pb) * (1 - v / maxL);
  const yp = (p: number) => pt + (H - pt - pb) * (1 - p / 100);
  const bw = Math.min(22, cw * 0.32);
  const pontos = porDia.map((d, i) => ({ cx: pl + cw * i + cw / 2, sla: d.c.sla })).filter((p): p is { cx: number; sla: number } => p.sla != null).map((p) => ({ ...p, y: yp(Math.min(p.sla, 100)) }));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Leads, agendados e pessoa assumindo em até 3 min por dia" className="h-auto w-full">
      {[0, 0.5, 1].map((f) => {
        const v = Math.round(maxL * f);
        return (
          <g key={f}>
            <line x1={pl} x2={W - pr} y1={y(v)} y2={y(v)} className="stroke-border" strokeWidth="1" />
            <text x={pl - 6} y={y(v) + 4} textAnchor="end" fontSize="10" className="fill-muted-foreground" fontFamily="ui-monospace, monospace">{v}</text>
          </g>
        );
      })}
      {[0, 50, 100].map((p) => (
        <text key={p} x={W - pr + 6} y={yp(p) + 4} fontSize="10" className="fill-muted-foreground" fontFamily="ui-monospace, monospace">{p}%</text>
      ))}
      <line x1={pl} x2={W - pr} y1={yp(90)} y2={yp(90)} className="stroke-core-success" strokeWidth="1" strokeDasharray="4 4" />
      <text x={W - pr - 4} y={yp(90) - 5} textAnchor="end" fontSize="10" className="fill-core-success" fontFamily="ui-monospace, monospace">meta 90%</text>
      {porDia.map((d, i) => {
        const cx = pl + cw * i + cw / 2;
        return (
          <g key={d.o.data}>
            <rect x={cx - bw - 1} y={y(d.c.total)} width={bw} height={y(0) - y(d.c.total)} rx="2" className="fill-secondary stroke-border" />
            <rect x={cx + 1} y={y(d.o.f_ag)} width={bw} height={y(0) - y(d.o.f_ag)} rx="2" className="fill-core-brand" />
            <text x={cx} y={H - 12} textAnchor="middle" fontSize="10.5" className="fill-muted-foreground" fontFamily="ui-monospace, monospace">{fmtCurta(d.o.data)}</text>
          </g>
        );
      })}
      {pontos.length ? <polyline fill="none" className="stroke-core-danger" strokeWidth="2.2" points={pontos.map((p) => `${p.cx},${p.y}`).join(" ")} /> : null}
      {pontos.map((p, i) => {
        const extremo = i === 0 || i === pontos.length - 1;
        return (
          <g key={p.cx}>
            <circle cx={p.cx} cy={p.y} r={i === pontos.length - 1 ? 4.5 : 3} className="fill-core-danger stroke-card" strokeWidth="1.5" />
            {extremo ? <text x={p.cx} y={p.y - 9} textAnchor="middle" fontSize="10.5" fontWeight="700" className="fill-core-danger" fontFamily="ui-monospace, monospace">{p.sla}%</text> : null}
          </g>
        );
      })}
    </svg>
  );
}
