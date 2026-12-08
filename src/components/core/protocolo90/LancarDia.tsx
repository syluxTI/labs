import { useMemo } from "react";
import { AlertTriangle, CheckCircle2, Plus, Trash2 } from "lucide-react";
import { Cartao } from "@/components/core/cliente/ds";
import {
  CANAIS_DE_ENTRADA,
  ETAPAS_PENDENTE,
  INDICADORES,
  MOTIVOS,
  QTD_AMOSTRAS,
  TEMPERATURAS_PENDENTE,
  conferencias,
  estadoDoIndicador,
  formatarValor,
  hojeIso,
  nomeDoDiaDaSemana,
  pessoasDoProtocolo,
  responsaveisDoDia,
  rituaisDoDia,
  valorDoIndicador,
  veredito,
  type Config,
  type DiaLancado,
  type Metricas,
  type Nomes,
  type Pendente,
} from "@/lib/core/protocolo90/modelo";
import { cn } from "@/lib/utils";
import { Bloco, CampoArea, CampoNumero, CampoSelecao, CampoTexto, Campos, CartaoDeVeredito, Pilula, Rotulo } from "./basicos";
import { ConfigurarProtocolo } from "./ConfigurarProtocolo";
import { useFixaNoTopo } from "./fixar";

const CAMPO_LINHA = "h-9 w-full min-w-0 rounded-lg border border-border bg-background px-2.5 text-[13px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export function LancarDia({
  config,
  nomes,
  rascunho,
  onMudar,
  jaLancado,
  metricas,
  configAberta,
  onConfigAberta,
  salvandoConfig,
  onSalvarConfig,
}: {
  config: Config;
  nomes: Nomes;
  rascunho: DiaLancado;
  onMudar: (mudanca: Partial<DiaLancado>) => void;
  jaLancado: boolean;
  metricas: Metricas;
  configAberta: boolean;
  onConfigAberta: (aberta: boolean) => void;
  salvandoConfig: boolean;
  onSalvarConfig: (config: Config) => void;
}) {
  const o = rascunho;
  const c = metricas;
  const hoje = hojeIso();
  const diaSemana = useMemo(() => diaDaSemanaDe(o.data), [o.data]);
  const rituaisDeHoje = useMemo(() => rituaisDoDia(config.rituais, o.data), [config.rituais, o.data]);
  const idsDeHoje = useMemo(() => new Set(rituaisDeHoje.map((r) => r.id)), [rituaisDeHoje]);
  const pessoas = pessoasDoProtocolo(config);
  const responsaveis = responsaveisDoDia(config);
  const opcoesDeResponsavel = [...(o.responsavel && !responsaveis.includes(o.responsavel) ? [o.responsavel] : []), ...responsaveis];
  const checks = useMemo(() => conferencias(o, c, config), [o, c, config]);
  const v = veredito(c, "dia");
  const lateral = useFixaNoTopo(16);

  function num(k: keyof DiaLancado) {
    return (v: number) => onMudar({ [k]: v } as Partial<DiaLancado>);
  }
  function txt(k: keyof DiaLancado) {
    return (v: string) => onMudar({ [k]: v } as Partial<DiaLancado>);
  }
  function mudarAmostra(i: number, valor: string) {
    const lista = [...o.amostras];
    while (lista.length <= i) lista.push(0);
    const n = parseInt(valor, 10);
    lista[i] = Number.isFinite(n) ? Math.max(0, n) : 0;
    while (lista.length && !lista[lista.length - 1]) lista.pop();
    onMudar({ amostras: lista.slice(0, QTD_AMOSTRAS) });
  }
  function mudarPendente(i: number, mudanca: Partial<Pendente>) {
    onMudar({ pendentes: o.pendentes.map((p, k) => (k === i ? { ...p, ...mudanca } : p)) });
  }
  function novoPendente() {
    onMudar({ pendentes: [...o.pendentes, { nome: "", temp: "Quente", etapa: ETAPAS_PENDENTE[0], prox: "", dono: pessoas[0] ?? "", prazo: "" }] });
  }
  function mudarPessoa(nome: string, campo: "leads" | "ag", valor: number) {
    const atual = o.pessoas[nome] ?? { leads: 0, ag: 0 };
    onMudar({ pessoas: { ...o.pessoas, [nome]: { ...atual, [campo]: valor } } });
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="min-w-0 space-y-4">
      <ConfigurarProtocolo aberto={configAberta} onAbertoChange={onConfigAberta} config={config} salvando={salvandoConfig} onSalvar={onSalvarConfig} />
      <form className="min-w-0 space-y-4" autoComplete="off" onSubmit={(e) => e.preventDefault()} aria-label="Lançar o dia">
        <Bloco numero="01" titulo="Dia">
          <Campos>
            <div className="grid content-end gap-1">
              <Rotulo htmlFor="p90-data">Data</Rotulo>
              <input id="p90-data" type="date" value={o.data} max={hoje} required onChange={(e) => e.target.value && onMudar({ data: e.target.value })} className="h-10 w-full rounded-lg border border-border bg-background px-3 text-[15px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
            </div>
            {opcoesDeResponsavel.length ? (
              <CampoSelecao rotulo="Responsável" valor={o.responsavel} onChange={txt("responsavel")} opcoes={[...(o.responsavel ? [] : [{ valor: "", rotulo: "Escolher" }]), ...opcoesDeResponsavel.map((n) => ({ valor: n, rotulo: n }))]} />
            ) : (
              <CampoTexto rotulo="Responsável" valor={o.responsavel} onChange={txt("responsavel")} placeholder="Quem lança" maxLength={60} />
            )}
            <CampoNumero rotulo="Meta de agendamentos" valor={o.meta} onChange={num("meta")} max={10000} />
            <CampoTexto rotulo="Ausências e quem cobriu" valor={o.ausencias} onChange={txt("ausencias")} placeholder="Ex.: ninguém faltou · fulano saiu 16h, coordenação cobriu" maxLength={400} className="sm:col-span-2" />
          </Campos>
          <p className="text-xs text-muted-foreground">{diaSemana}{jaLancado ? " · já lançado, você está editando" : ""}</p>
        </Bloco>

        <Bloco numero="02" titulo="Rituais do dia" dica={config.rituais.length ? "Marque o que foi cumprido. Ritual de um dia só aparece apagado nos outros dias." : "Nenhum ritual configurado. Crie os da sua rotina em Configurar; eles aparecem aqui para marcar."}>
          {config.rituais.length ? (
            <ul className="overflow-hidden rounded-xl border border-border" aria-label="Rituais do dia">
              {config.rituais.map((r) => {
                const hojeVale = idsDeHoje.has(r.id);
                const feito = hojeVale && !!o.rituais[r.id];
                return (
                  <li key={r.id} className={cn("border-b border-border last:border-b-0", feito && "bg-core-brand-soft", !hojeVale && "opacity-45")}>
                    <label className="grid cursor-pointer grid-cols-[20px_76px_minmax(0,1fr)] items-center gap-2.5 px-3 py-2.5">
                      <input type="checkbox" checked={feito} disabled={!hojeVale} onChange={(e) => onMudar({ rituais: { ...o.rituais, [r.id]: e.target.checked } })} className="h-5 w-5 accent-core-brand" aria-label={r.nome} />
                      <span className="font-mono text-[11px] font-bold text-core-brand-ink">{r.hora}</span>
                      <span className="text-[14px] font-semibold leading-tight">
                        {r.nome}
                        {r.detalhe ? <small className="block text-xs font-normal text-muted-foreground">{r.detalhe}</small> : null}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </Bloco>

        <Bloco numero="03" titulo="Entrada de leads">
          <Campos>
            {CANAIS_DE_ENTRADA.map((canal) => (
              <CampoNumero key={canal.id} rotulo={canal.rotulo} valor={o[canal.id]} onChange={num(canal.id)} />
            ))}
          </Campos>
        </Bloco>

        <Bloco numero="04" titulo="Velocidade">
          <Campos>
            <CampoNumero rotulo="Pessoa assumiu em até 3 min" valor={o.sla_ok} onChange={num("sla_ok")} />
            <CampoNumero rotulo={`Chegaram a ${nomes.coord} (mais de 5 min)`} valor={o.esp5} onChange={num("esp5")} />
            <CampoNumero rotulo="Ligações perdidas" valor={o.lig_p} onChange={num("lig_p")} />
            <CampoNumero rotulo="Retornadas em até 5 min" valor={o.lig_r} onChange={num("lig_r")} />
          </Campos>
          <div className="space-y-2">
            <p className="text-xs text-muted-foreground"><b className="font-semibold text-foreground">Amostras cronometradas</b> (segundos do lead chegar até uma pessoa assumir a conversa, uma por hora). O tempo médio é calculado daqui.</p>
            <div className="grid gap-2 [grid-template-columns:repeat(auto-fill,minmax(84px,1fr))]" aria-label="Amostras cronometradas">
              {Array.from({ length: QTD_AMOSTRAS }, (_, i) => (
                <label key={i} className="grid gap-1 font-mono text-[11px] font-bold text-muted-foreground">
                  #{i + 1}
                  <input type="number" min={0} inputMode="numeric" placeholder="seg" aria-label={`Amostra ${i + 1} em segundos`} value={o.amostras[i] || ""} onChange={(e) => mudarAmostra(i, e.target.value)} className="h-9 w-full rounded-lg border border-border bg-background px-2 text-[14px] font-bold tabular-nums text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
                </label>
              ))}
            </div>
          </div>
        </Bloco>

        <Bloco numero="05" titulo="Temperatura">
          <Campos>
            <CampoNumero rotulo="Quentes" tom="perigo" valor={o.t_q} onChange={num("t_q")} />
            <CampoNumero rotulo="Mornos" tom="alerta" valor={o.t_m} onChange={num("t_m")} />
            <CampoNumero rotulo="Frios" tom="info" valor={o.t_f} onChange={num("t_f")} />
            <CampoNumero rotulo="Quentes agendados" valor={o.t_qa} onChange={num("t_qa")} />
          </Campos>
        </Bloco>

        <Bloco numero="06" titulo="Funil">
          <Campos>
            <CampoNumero rotulo="Qualificados" valor={o.f_qual} onChange={num("f_qual")} />
            <CampoNumero rotulo="Horário ofertado" valor={o.f_ofer} onChange={num("f_ofer")} />
            <CampoNumero rotulo="Agendados hoje" valor={o.f_ag} onChange={num("f_ag")} />
            <CampoNumero rotulo="Perdidos hoje" valor={o.f_perd} onChange={num("f_perd")} />
          </Campos>
          <p className="text-xs font-semibold">Perdidos por motivo</p>
          <Campos>
            {MOTIVOS.map((m) => (
              <CampoNumero key={m} rotulo={m} valor={o.perdas[m] || 0} onChange={(v) => onMudar({ perdas: { ...o.perdas, [m]: v } })} />
            ))}
          </Campos>
        </Bloco>

        <Bloco numero="07" titulo="Agenda e comparecimento">
          <Campos>
            <CampoNumero rotulo="Atendimentos de amanhã" valor={o.amanha_total} onChange={num("amanha_total")} />
            <CampoNumero rotulo="Confirmadas (D-1)" valor={o.amanha_confirmadas} onChange={num("amanha_confirmadas")} />
            <CampoNumero rotulo="Compareceram hoje" valor={o.compareceram} onChange={num("compareceram")} />
            <CampoNumero rotulo="Faltaram hoje" valor={o.faltaram} onChange={num("faltaram")} />
            <CampoNumero rotulo="Faltas reagendadas" valor={o.faltas_reagendadas} onChange={num("faltas_reagendadas")} />
          </Campos>
        </Bloco>

        <Bloco numero="08" titulo="Por pessoa" dica={pessoas.length ? undefined : "Cadastre a equipe em Configurar para lançar leads atendidos e agendamentos por pessoa."}>
          {pessoas.length ? (
            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="w-full min-w-[420px] text-[13px]" aria-label="Por pessoa">
                <thead>
                  <tr className="bg-core-subtle text-left font-mono text-[10.5px] uppercase tracking-wider text-muted-foreground">
                    <th className="px-3 py-2 font-bold">Pessoa</th>
                    <th className="px-3 py-2 font-bold">Leads atendidos</th>
                    <th className="px-3 py-2 font-bold">Agendou</th>
                  </tr>
                </thead>
                <tbody>
                  {pessoas.map((p) => (
                    <tr key={p} className="border-t border-border">
                      <td className="px-3 py-2 font-semibold">{p}</td>
                      <td className="px-3 py-2"><input type="number" min={0} inputMode="numeric" placeholder="0" aria-label={`Leads atendidos por ${p}`} value={o.pessoas[p]?.leads || ""} onChange={(e) => mudarPessoa(p, "leads", Math.max(0, parseInt(e.target.value, 10) || 0))} className={cn(CAMPO_LINHA, "font-mono font-bold tabular-nums")} /></td>
                      <td className="px-3 py-2"><input type="number" min={0} inputMode="numeric" placeholder="0" aria-label={`Agendamentos de ${p}`} value={o.pessoas[p]?.ag || ""} onChange={(e) => mudarPessoa(p, "ag", Math.max(0, parseInt(e.target.value, 10) || 0))} className={cn(CAMPO_LINHA, "font-mono font-bold tabular-nums")} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </Bloco>

        <Bloco numero="09" titulo="Quentes e mornos pendentes" dica="Todo lead quente ou morno que terminou o dia sem agendamento. É a pauta das 18h30.">
          <div className="hidden grid-cols-[1.4fr_.8fr_1.1fr_1.6fr_.9fr_.9fr_auto] gap-2 font-mono text-[10.5px] font-bold uppercase tracking-wider text-muted-foreground md:grid">
            <span>Cliente</span><span>Temp.</span><span>Etapa</span><span>Próximo passo</span><span>Dono</span><span>Prazo</span><span />
          </div>
          <ul className="space-y-2" aria-label="Pendentes">
            {o.pendentes.map((p, i) => (
              <li key={i} className="grid grid-cols-2 gap-2 rounded-xl border border-border p-2.5 md:grid-cols-[1.4fr_.8fr_1.1fr_1.6fr_.9fr_.9fr_auto] md:border-0 md:p-0">
                <input aria-label="Cliente" placeholder="Cliente" maxLength={80} value={p.nome} onChange={(e) => mudarPendente(i, { nome: e.target.value })} className={CAMPO_LINHA} />
                <select aria-label="Temperatura" value={p.temp} onChange={(e) => mudarPendente(i, { temp: e.target.value as Pendente["temp"] })} className={CAMPO_LINHA}>
                  {TEMPERATURAS_PENDENTE.map((t) => <option key={t}>{t}</option>)}
                </select>
                <select aria-label="Etapa" value={p.etapa} onChange={(e) => mudarPendente(i, { etapa: e.target.value })} className={CAMPO_LINHA}>
                  {ETAPAS_PENDENTE.map((t) => <option key={t}>{t}</option>)}
                </select>
                <input aria-label="Próximo passo" placeholder="Próximo passo" maxLength={200} value={p.prox} onChange={(e) => mudarPendente(i, { prox: e.target.value })} className={CAMPO_LINHA} />
                {pessoas.length ? (
                  <select aria-label="Dono" value={p.dono} onChange={(e) => mudarPendente(i, { dono: e.target.value })} className={CAMPO_LINHA}>
                    {!pessoas.includes(p.dono) ? <option value={p.dono}>{p.dono || "Dono"}</option> : null}
                    {pessoas.map((n) => <option key={n}>{n}</option>)}
                  </select>
                ) : (
                  <input aria-label="Dono" placeholder="Dono" maxLength={60} value={p.dono} onChange={(e) => mudarPendente(i, { dono: e.target.value })} className={CAMPO_LINHA} />
                )}
                <input aria-label="Prazo" placeholder="Amanhã 9h" maxLength={60} value={p.prazo} onChange={(e) => mudarPendente(i, { prazo: e.target.value })} className={CAMPO_LINHA} />
                <button type="button" aria-label={`Remover ${p.nome || "pendente"}`} onClick={() => onMudar({ pendentes: o.pendentes.filter((_, k) => k !== i) })} className="flex h-9 w-9 items-center justify-center justify-self-end rounded-lg border border-border text-muted-foreground hover:text-core-danger"><Trash2 className="h-4 w-4" /></button>
              </li>
            ))}
          </ul>
          <button type="button" onClick={novoPendente} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-[13px] font-semibold hover:border-core-brand"><Plus className="h-4 w-4" aria-hidden />Adicionar lead</button>
        </Bloco>

        <Bloco numero="10" titulo="Leitura do dia">
          <CampoArea rotulo="Principal gargalo" valor={o.gargalo} onChange={txt("gargalo")} placeholder="Ex.: fila acumulou entre 11h e 12h" maxLength={2000} />
          <CampoArea rotulo="O que funcionou" valor={o.funcionou} onChange={txt("funcionou")} maxLength={2000} />
          <CampoArea rotulo="3 ações para amanhã, com dono" valor={o.acoes} onChange={txt("acoes")} placeholder={"1. … (dono)\n2. … (dono)\n3. … (dono)"} maxLength={2000} />
        </Bloco>

        <Bloco numero="11" titulo={`Conferência de ${nomes.gestor}`}>
          <Campos>
            <CampoNumero rotulo="Conversas auditadas" valor={o.aud_qtd} onChange={num("aud_qtd")} />
            <CampoNumero rotulo="Nota média (de 8)" valor={o.aud_nota} onChange={num("aud_nota")} max={8} decimal />
            <CampoSelecao rotulo="Conferido" valor={o.conferido} onChange={(v) => onMudar({ conferido: v as DiaLancado["conferido"] })} opcoes={[{ valor: "", rotulo: "Pendente" }, { valor: "ok", rotulo: "Conferido, sem divergência" }, { valor: "div", rotulo: "Conferido, com divergência" }]} />
          </Campos>
          <CampoArea rotulo="Parecer e orientação para amanhã" valor={o.parecer} onChange={txt("parecer")} maxLength={2000} />
        </Bloco>
      </form>
      </div>

      <aside ref={lateral.ancora} className="hidden lg:block lg:self-start" aria-label="Placar do dia" style={lateral.reserva ? { height: lateral.reserva } : undefined}>
        <div className="space-y-3" style={lateral.estilo ? { ...lateral.estilo, maxHeight: "calc(100vh - 32px)", overflowY: "auto" } : undefined}>
        <Cartao className="space-y-3 p-4">
          <p className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-core-brand-ink">Placar ao vivo</p>
          <CartaoDeVeredito v={v} apoio="indicadores na meta" compacto />
          <ul className="space-y-1.5" aria-label="Indicadores do dia">
            <li className="flex items-center justify-between gap-2 text-[13px]"><span>Leads do dia</span><b className="font-mono tabular-nums">{c.total}</b></li>
            {INDICADORES.map((ind) => {
              const valor = valorDoIndicador(c, ind.id);
              return (
                <li key={ind.id} className="flex items-center justify-between gap-2 text-[13px]">
                  <span className="min-w-0 truncate">{ind.rotulo}</span>
                  <Pilula estado={estadoDoIndicador(ind, valor)}>{formatarValor(ind, valor)}</Pilula>
                </li>
              );
            })}
          </ul>
        </Cartao>
        <Cartao className="space-y-2 p-4">
          <p className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-core-brand-ink">Conferência automática</p>
          <ul className="space-y-1.5" aria-label="Conferência automática">
            {checks.map((k) => (
              <li key={k.texto} className={cn("flex items-start gap-2 rounded-lg px-2.5 py-2 text-[13px] leading-snug", k.ok ? "bg-core-success-soft" : "bg-core-warning-soft")}>
                {k.ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-core-success" aria-hidden /> : <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-core-warning" aria-hidden />}
                <span>{k.texto}</span>
              </li>
            ))}
          </ul>
        </Cartao>
        </div>
      </aside>
    </div>
  );
}

function diaDaSemanaDe(iso: string): string {
  if (!iso) return "";
  const n = nomeDoDiaDaSemana(iso);
  return n[0].toUpperCase() + n.slice(1);
}
