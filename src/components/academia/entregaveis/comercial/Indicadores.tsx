import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuthContext } from "@/contexts/AuthContext";
import * as E from "@/lib/academia/comercial/engine";
import { estadoDeExemplo, estadoVazio } from "@/lib/academia/comercial/exemplo";
import { Barras, Funil, Ritmo } from "./graficos";
import {
  useContagem,
  useEntradaDasLinhas,
  usePulsoDosCalculos,
  useRevelarSecoes,
} from "./animacoes";
import "./comercial.css";

const LINKS: [string, string][] = [
  ["inicio", "Como usar"],
  ["config", "Configurações"],
  ["lanc-sdr", "Lançamentos SDR"],
  ["lanc-closer", "Lançamentos Closer"],
  ["sdr", "Painel SDR"],
  ["closer", "Painel Closer"],
  ["geral", "Painel Geral"],
];

let sequencia = 0;
const novoId = (p: string) => `${p}${Date.now().toString(36)}${(sequencia += 1)}`;

function numero(texto: string): number {
  const limpo = texto.replace(/[^\d,.-]/g, "").replace(/\.(?=\d{3}\b)/g, "").replace(",", ".");
  const v = Number.parseFloat(limpo);
  return Number.isFinite(v) ? v : 0;
}

const Pill = ({ st, children }: { st: E.Situacao; children: React.ReactNode }) => (
  <span className={`pill s-${st}`}>{children}</span>
);

interface KpiProps {
  k: string;
  valor: number;
  fmt: (v: number) => string;
  d?: React.ReactNode;
  calc?: string;
}

function Kpi({ k, valor, fmt, d, calc }: KpiProps) {
  const ref = useContagem(valor, fmt);
  return (
    <div className="kpi">
      <div className="k">{k}</div>
      <div className="v" data-calc={calc}>
        <span ref={ref}>{fmt(valor)}</span>
      </div>
      {d && <div className="d">{d}</div>}
    </div>
  );
}

const Sh = ({
  eyebrow,
  titulo,
  children,
}: {
  eyebrow: string;
  titulo: string;
  children?: React.ReactNode;
}) => (
  <div className="sh">
    <div className="eyebrow">{eyebrow}</div>
    <h2>{titulo}</h2>
    {children && <p>{children}</p>}
  </div>
);

export default function Indicadores() {
  const { company } = useAuthContext();
  const [S, setS] = useState<E.Estado>(() => estadoDeExemplo());
  const [secaoAtiva, setSecaoAtiva] = useState("inicio");
  const [exemploVivo, setExemploVivo] = useState(true);

  const raiz = useRef<HTMLDivElement>(null);
  const palco = useRef<HTMLDivElement>(null);
  const tabelaSdr = useRef<HTMLTableSectionElement>(null);
  const tabelaCloser = useRef<HTMLTableSectionElement>(null);

  const c = useMemo(() => E.calcula(S), [S]);
  const serie = useMemo(() => E.serieDoRitmo(S, c.cal), [S, c.cal]);

  useRevelarSecoes(raiz, true);
  usePulsoDosCalculos(palco, c.valores);
  useEntradaDasLinhas(tabelaSdr, `${S.sdr.length}`);
  useEntradaDasLinhas(tabelaCloser, `${S.closer.length}`);

  useEffect(() => {
    const no = raiz.current;
    if (!no || typeof IntersectionObserver !== "function") return;
    const secoes = Array.from(no.querySelectorAll<HTMLElement>("section[id^='cx-']"));
    if (!secoes.length) return;

    const observador = new IntersectionObserver(
      (entradas) => {
        const visivel = entradas
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (visivel) setSecaoAtiva(visivel.target.id.replace("cx-", ""));
      },
      { root: no, rootMargin: "-20% 0px -60% 0px", threshold: [0.01, 0.25] },
    );
    for (const s of secoes) observador.observe(s);
    return () => observador.disconnect();
  }, []);

  const irPara = useCallback((id: string) => {
    raiz.current?.querySelector(`#cx-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  const muda = useCallback((f: (s: E.Estado) => E.Estado) => {
    setExemploVivo(false);
    setS(f);
  }, []);

  const mudaCfg = useCallback(
    (p: Partial<E.Configuracao>) => muda((s) => ({ ...s, cfg: { ...s.cfg, ...p } })),
    [muda],
  );

  const mudaPessoa = (tipo: "sdrs" | "closers", id: string, p: Partial<E.PessoaDoTime>) =>
    muda((s) => {
      const antes = s.cfg[tipo].find((x) => x.id === id);
      const lista = s.cfg[tipo].map((x) => (x.id === id ? { ...x, ...p } : x));
      const cfg: E.Configuracao =
        tipo === "sdrs" ? { ...s.cfg, sdrs: lista } : { ...s.cfg, closers: lista };

      const novoNome = p.nome;
      if (novoNome === undefined || !antes || antes.nome === novoNome) return { ...s, cfg };

      if (tipo === "sdrs") {
        const sdr = s.sdr.map((l) => (l.sdr === antes.nome ? { ...l, sdr: novoNome } : l));
        return { ...s, cfg, sdr };
      }
      const closer = s.closer.map((l) =>
        l.closer === antes.nome ? { ...l, closer: novoNome } : l,
      );
      return { ...s, cfg, closer };
    });

  const mudaLancSdr = (id: string, p: Partial<E.LancamentoSdr>) =>
    muda((s) => ({ ...s, sdr: s.sdr.map((l) => (l.id === id ? { ...l, ...p } : l)) }));

  const mudaLancCloser = (id: string, p: Partial<E.LancamentoCloser>) =>
    muda((s) => ({ ...s, closer: s.closer.map((l) => (l.id === id ? { ...l, ...p } : l)) }));

  const empresa = company?.name ?? "Sua empresa";
  const semTime = !S.cfg.sdrs.length && !S.cfg.closers.length;

  const kpiSdr = c.sdrTotal;
  const kpiCloser = c.closerTotal;
  const g = c.geral;

  const num = (valor: number, aoMudar: (v: number) => void, largura?: number) => (
    <input
      className="bin"
      type="number"
      min={0}
      step={1}
      value={Number.isFinite(valor) ? valor : 0}
      style={largura ? { width: largura } : undefined}
      onFocus={(e) => e.target.select()}
      onChange={(e) => aoMudar(Math.max(0, numero(e.target.value)))}
    />
  );

  return (
    <div className="cx-app" ref={raiz}>
      <header className="band">
        <span className="cx-aurora" aria-hidden>
          <i />
          <i />
          <i />
        </span>
        <div className="wrap">
          <div className="kicker">Entregável · Módulo Comercial</div>
          <h1>Indicadores Comerciais</h1>
          <div className="co">{empresa}</div>
          <p className="sub">
            Um playground do funil: você mexe nos lançamentos e nas metas, e cada indicador se
            recalcula na hora, com a conta à mostra.
          </p>
        </div>
      </header>

      <nav className="toc" aria-label="Seções">
        <div className="wrap">
          <div className="links">
            {LINKS.map(([id, rotulo]) => (
              <button
                key={id}
                type="button"
                aria-current={secaoAtiva === id ? "true" : undefined}
                onClick={() => irPara(id)}
              >
                {rotulo}
              </button>
            ))}
          </div>
          <div className="side">
            {exemploVivo && <span className="tag">Dados de exemplo</span>}
            <span className="mes">{E.rotuloDoMes(S.cfg.mes)}</span>
          </div>
        </div>
      </nav>

      <div className="wrap cx-palco" ref={palco}>
        <section id="cx-inicio" data-revelar>
          <Sh eyebrow="Instruções" titulo="Como usar">
            Esta página substitui a planilha de indicadores comerciais. Nada aqui é enviado: é um
            laboratório para entender como cada número nasce antes de levar o modelo para a operação.
          </Sh>
          <div className="card">
            <ol className="steps">
              <li>
                Em <b>Configurações</b>, escolha o mês, a meta de faturamento, os feriados e o time
                com as metas individuais.
              </li>
              <li>
                Em <b>Lançamentos</b>, cada linha é uma pessoa em um dia. O SDR lança leads,
                ligações, reuniões agendadas, comparecidas e as vendas que vieram das reuniões dele.
                O Closer lança reuniões realizadas, vendas e faturamento.
              </li>
              <li>
                Os três painéis se recalculam sozinhos. A <b>data de corte</b> é o que separa o que
                já aconteceu do que falta: mexa nela para simular o mês em qualquer ponto.
              </li>
            </ol>
            <div className="units">
              <span>
                Dias úteis: <b>segunda a sexta</b>, menos os feriados cadastrados
              </span>
              <span>
                Tendência: <b>realizado ÷ dias decorridos × dias do mês</b>
              </span>
              <span>Vendas no painel SDR: as fechadas nas reuniões que ele agendou</span>
            </div>
            <div className="bar" style={{ marginTop: 14 }}>
              <p className="note">
                O conteúdo é temporário: ao fechar o entregável, o preenchimento se perde. Para o
                acompanhamento do mês a mês, use o painel com a sua operação real.
              </p>
              <div className="btns">
                <button
                  className="btn"
                  type="button"
                  onClick={() => {
                    setS(estadoDeExemplo());
                    setExemploVivo(true);
                  }}
                >
                  Restaurar exemplo
                </button>
                <button
                  className="btn"
                  type="button"
                  onClick={() => {
                    setS(estadoVazio(S.cfg.mes));
                    setExemploVivo(false);
                  }}
                >
                  Começar do zero
                </button>
              </div>
            </div>
          </div>
        </section>

        <section id="cx-config" data-revelar>
          <Sh eyebrow="Base do cálculo" titulo="Configurações">
            Mês, meta e calendário. Tudo o que os painéis usam para transformar lançamento em
            indicador sai daqui.
          </Sh>

          <div className="card fields">
            <div className="fld">
              <label htmlFor="cx-mes">Mês de referência</label>
              <input
                id="cx-mes"
                type="month"
                value={S.cfg.mes}
                onChange={(e) => {
                  const mes = e.target.value || S.cfg.mes;
                  mudaCfg({ mes, corte: `${mes}-01` });
                }}
              />
            </div>
            <div className="fld">
              <label htmlFor="cx-meta">Meta de faturamento no mês</label>
              <input
                id="cx-meta"
                type="text"
                inputMode="decimal"
                value={S.cfg.metaFaturamento ? E.R$C(S.cfg.metaFaturamento) : ""}
                placeholder="R$ 0,00"
                onChange={(e) => mudaCfg({ metaFaturamento: numero(e.target.value) })}
              />
            </div>
            <div className="fld">
              <label htmlFor="cx-corte">Data de corte</label>
              <input
                id="cx-corte"
                type="date"
                value={c.cal.corte}
                min={c.cal.primeiro}
                max={c.cal.ultimo}
                onChange={(e) => mudaCfg({ corte: e.target.value || c.cal.corte })}
              />
            </div>
            <div className="fld">
              <label>Dias úteis</label>
              <div className="leitura">
                <b data-calc="cal.decorridos">{c.cal.decorridos}</b> decorridos de{" "}
                <b data-calc="cal.dias">{c.cal.diasNoMes}</b>
                <span>
                  {c.cal.restantes} {c.cal.restantes === 1 ? "dia restante" : "dias restantes"}
                </span>
              </div>
            </div>
          </div>

          <div className="trio">
            <div className="card">
              <h3>Feriados do mês</h3>
              <div className="chips">
                {S.cfg.feriados.length === 0 && <span className="note">Nenhum feriado.</span>}
                {[...S.cfg.feriados].sort().map((f) => (
                  <span className="chip" key={f}>
                    {E.dataCurta(f)}
                    <button
                      type="button"
                      aria-label={`Remover o feriado ${E.dataCurta(f)}`}
                      onClick={() =>
                        mudaCfg({ feriados: S.cfg.feriados.filter((x) => x !== f) })
                      }
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
              <input
                className="bin largo"
                type="date"
                min={c.cal.primeiro}
                max={c.cal.ultimo}
                value=""
                aria-label="Adicionar feriado"
                onChange={(e) => {
                  const d = e.target.value;
                  if (d && !S.cfg.feriados.includes(d)) {
                    mudaCfg({ feriados: [...S.cfg.feriados, d] });
                  }
                }}
              />
            </div>

            <div className="card">
              <h3>SDR · meta de reuniões comparecidas</h3>
              <ul className="time">
                {S.cfg.sdrs.map((p) => (
                  <li key={p.id}>
                    <input
                      type="text"
                      value={p.nome}
                      aria-label="Nome do SDR"
                      onChange={(e) => mudaPessoa("sdrs", p.id, { nome: e.target.value })}
                    />
                    {num(p.meta, (v) => mudaPessoa("sdrs", p.id, { meta: v }), 86)}
                    <button
                      className="x"
                      type="button"
                      aria-label={`Remover ${p.nome || "SDR"}`}
                      onClick={() =>
                        muda((s) => ({
                          ...s,
                          cfg: { ...s.cfg, sdrs: s.cfg.sdrs.filter((x) => x.id !== p.id) },
                        }))
                      }
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>
              <button
                className="btn sm"
                type="button"
                onClick={() =>
                  muda((s) => ({
                    ...s,
                    cfg: {
                      ...s.cfg,
                      sdrs: [...s.cfg.sdrs, { id: novoId("sdr"), nome: "", meta: 0 }],
                    },
                  }))
                }
              >
                Adicionar SDR
              </button>
            </div>

            <div className="card">
              <h3>Closer · meta de faturamento</h3>
              <ul className="time">
                {S.cfg.closers.map((p) => (
                  <li key={p.id}>
                    <input
                      type="text"
                      value={p.nome}
                      aria-label="Nome do Closer"
                      onChange={(e) => mudaPessoa("closers", p.id, { nome: e.target.value })}
                    />
                    <input
                      className="bin"
                      type="text"
                      inputMode="decimal"
                      style={{ width: 120 }}
                      value={p.meta ? E.R$(p.meta) : ""}
                      placeholder="R$ 0"
                      aria-label="Meta de faturamento"
                      onChange={(e) => mudaPessoa("closers", p.id, { meta: numero(e.target.value) })}
                    />
                    <button
                      className="x"
                      type="button"
                      aria-label={`Remover ${p.nome || "Closer"}`}
                      onClick={() =>
                        muda((s) => ({
                          ...s,
                          cfg: { ...s.cfg, closers: s.cfg.closers.filter((x) => x.id !== p.id) },
                        }))
                      }
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>
              <button
                className="btn sm"
                type="button"
                onClick={() =>
                  muda((s) => ({
                    ...s,
                    cfg: {
                      ...s.cfg,
                      closers: [...s.cfg.closers, { id: novoId("cl"), nome: "", meta: 0 }],
                    },
                  }))
                }
              >
                Adicionar Closer
              </button>
            </div>
          </div>
        </section>

        <section id="cx-lanc-sdr" data-revelar>
          <Sh eyebrow="Entrada de dados" titulo="Lançamentos SDR">
            Uma linha por SDR por dia. Só entram no painel os lançamentos dentro do mês de
            referência.
          </Sh>
          <div className="tw">
            <table className="ex">
              <thead>
                <tr>
                  <th className="l">Data</th>
                  <th className="l">SDR</th>
                  <th>
                    Leads<small>recebidos</small>
                  </th>
                  <th>
                    Ligações<small>realizadas</small>
                  </th>
                  <th>
                    Reuniões<small>agendadas</small>
                  </th>
                  <th>
                    Reuniões<small>comparecidas</small>
                  </th>
                  <th>
                    Vendas<small>das reuniões dele</small>
                  </th>
                  <th aria-label="Remover" />
                </tr>
              </thead>
              <tbody ref={tabelaSdr}>
                {S.sdr.map((l) => (
                  <tr key={l.id} data-linha className={l.data < c.cal.primeiro || l.data > c.cal.ultimo ? "fora" : undefined}>
                    <td className="l">
                      <input
                        className="bin data"
                        type="date"
                        value={l.data}
                        aria-label="Data do lançamento"
                        onChange={(e) => mudaLancSdr(l.id, { data: e.target.value })}
                      />
                    </td>
                    <td className="l">
                      <select
                        value={l.sdr}
                        aria-label="SDR"
                        onChange={(e) => mudaLancSdr(l.id, { sdr: e.target.value })}
                      >
                        <option value="">—</option>
                        {S.cfg.sdrs.map((p) => (
                          <option key={p.id} value={p.nome}>
                            {p.nome || "(sem nome)"}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>{num(l.leads, (v) => mudaLancSdr(l.id, { leads: v }), 78)}</td>
                    <td>{num(l.ligacoes, (v) => mudaLancSdr(l.id, { ligacoes: v }), 78)}</td>
                    <td>{num(l.agendadas, (v) => mudaLancSdr(l.id, { agendadas: v }), 78)}</td>
                    <td>{num(l.comparecidas, (v) => mudaLancSdr(l.id, { comparecidas: v }), 78)}</td>
                    <td>{num(l.vendas, (v) => mudaLancSdr(l.id, { vendas: v }), 78)}</td>
                    <td>
                      <button
                        className="x"
                        type="button"
                        aria-label="Remover lançamento"
                        onClick={() => muda((s) => ({ ...s, sdr: s.sdr.filter((o) => o.id !== l.id) }))}
                      >
                        ×
                      </button>
                    </td>
                  </tr>
                ))}
                {S.sdr.length === 0 && (
                  <tr>
                    <td className="l vazia" colSpan={8}>
                      Nenhum lançamento ainda.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="btns" style={{ marginTop: 12 }}>
            <button
              className="btn sm"
              type="button"
              onClick={() =>
                muda((s) => ({
                  ...s,
                  sdr: [
                    ...s.sdr,
                    {
                      id: novoId("s"),
                      data: s.sdr.at(-1)?.data ?? c.cal.corte,
                      sdr: s.cfg.sdrs[0]?.nome ?? "",
                      leads: 0,
                      ligacoes: 0,
                      agendadas: 0,
                      comparecidas: 0,
                      vendas: 0,
                    },
                  ],
                }))
              }
            >
              Adicionar lançamento
            </button>
          </div>
        </section>

        <section id="cx-lanc-closer" data-revelar>
          <Sh eyebrow="Entrada de dados" titulo="Lançamentos Closer">
            Uma linha por Closer por dia. O faturamento é a soma das vendas fechadas naquele dia.
          </Sh>
          <div className="tw">
            <table className="ex">
              <thead>
                <tr>
                  <th className="l">Data</th>
                  <th className="l">Closer</th>
                  <th>
                    Reuniões<small>realizadas</small>
                  </th>
                  <th>
                    Vendas<small>fechadas</small>
                  </th>
                  <th>Faturamento</th>
                  <th aria-label="Remover" />
                </tr>
              </thead>
              <tbody ref={tabelaCloser}>
                {S.closer.map((l) => (
                  <tr key={l.id} data-linha className={l.data < c.cal.primeiro || l.data > c.cal.ultimo ? "fora" : undefined}>
                    <td className="l">
                      <input
                        className="bin data"
                        type="date"
                        value={l.data}
                        aria-label="Data do lançamento"
                        onChange={(e) => mudaLancCloser(l.id, { data: e.target.value })}
                      />
                    </td>
                    <td className="l">
                      <select
                        value={l.closer}
                        aria-label="Closer"
                        onChange={(e) => mudaLancCloser(l.id, { closer: e.target.value })}
                      >
                        <option value="">—</option>
                        {S.cfg.closers.map((p) => (
                          <option key={p.id} value={p.nome}>
                            {p.nome || "(sem nome)"}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>{num(l.reunioes, (v) => mudaLancCloser(l.id, { reunioes: v }), 78)}</td>
                    <td>{num(l.vendas, (v) => mudaLancCloser(l.id, { vendas: v }), 78)}</td>
                    <td>
                      <input
                        className="bin"
                        type="text"
                        inputMode="decimal"
                        style={{ width: 120 }}
                        value={l.faturamento ? E.R$C(l.faturamento) : ""}
                        placeholder="R$ 0,00"
                        aria-label="Faturamento do dia"
                        onChange={(e) =>
                          mudaLancCloser(l.id, { faturamento: Math.max(0, numero(e.target.value)) })
                        }
                      />
                    </td>
                    <td>
                      <button
                        className="x"
                        type="button"
                        aria-label="Remover lançamento"
                        onClick={() =>
                          muda((s) => ({ ...s, closer: s.closer.filter((o) => o.id !== l.id) }))
                        }
                      >
                        ×
                      </button>
                    </td>
                  </tr>
                ))}
                {S.closer.length === 0 && (
                  <tr>
                    <td className="l vazia" colSpan={6}>
                      Nenhum lançamento ainda.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="btns" style={{ marginTop: 12 }}>
            <button
              className="btn sm"
              type="button"
              onClick={() =>
                muda((s) => ({
                  ...s,
                  closer: [
                    ...s.closer,
                    {
                      id: novoId("c"),
                      data: s.closer.at(-1)?.data ?? c.cal.corte,
                      closer: s.cfg.closers[0]?.nome ?? "",
                      reunioes: 0,
                      vendas: 0,
                      faturamento: 0,
                    },
                  ],
                }))
              }
            >
              Adicionar lançamento
            </button>
          </div>
        </section>

        <section id="cx-sdr" data-revelar>
          <Sh eyebrow="Painel automático" titulo="SDR">
            Cada taxa responde a uma pergunta diferente sobre o agendamento. As do time saem dos
            totais, não da média das pessoas.
          </Sh>

          <div className="kpis">
            <Kpi k="Reuniões comparecidas" valor={kpiSdr.comparecidas} fmt={E.N} calc="sdr.total.comparecidas" d={`Meta do time: ${E.N(kpiSdr.meta)}`} />
            <Kpi k="% da meta" valor={kpiSdr.pctMeta} fmt={E.PCT} calc="sdr.total.pctMeta" d={`Tendência: ${E.D1(kpiSdr.tendencia)}`} />
            <Kpi k="No-show" valor={kpiSdr.noShow} fmt={E.PCT} calc="sdr.total.noShow" d="Agendadas em que o cliente faltou" />
            <Kpi k="Ligações por dia útil" valor={kpiSdr.ligacoesPorDia} fmt={E.D1} d={`${E.N(kpiSdr.ligacoes)} no mês`} />
          </div>

          <div className="tw" style={{ marginTop: 18 }}>
            <table className="ex">
              <thead>
                <tr>
                  <th className="l">SDR</th>
                  <th>Leads</th>
                  <th>Ligações</th>
                  <th>
                    Lig.<small>por dia</small>
                  </th>
                  <th>Agendadas</th>
                  <th>Comparecidas</th>
                  <th>Vendas</th>
                  <th>
                    Lead →<small>agendamento</small>
                  </th>
                  <th>
                    Agend. →<small>comparecimento</small>
                  </th>
                  <th>No-show</th>
                  <th>
                    Compar. →<small>venda</small>
                  </th>
                  <th>
                    Lead →<small>venda</small>
                  </th>
                  <th>Meta</th>
                  <th>% da meta</th>
                  <th>Tendência</th>
                </tr>
              </thead>
              <tbody>
                {c.sdr.map((l) => (
                  <tr key={l.id}>
                    <td className="l in-name">{l.nome || "(sem nome)"}</td>
                    <td>{E.N(l.leads)}</td>
                    <td>{E.N(l.ligacoes)}</td>
                    <td>{E.D1(l.ligacoesPorDia)}</td>
                    <td>{E.N(l.agendadas)}</td>
                    <td data-calc={`sdr.${l.id}.comparecidas`}>{E.N(l.comparecidas)}</td>
                    <td>{E.N(l.vendas)}</td>
                    <td>{E.PCT(l.leadAgendamento)}</td>
                    <td>{E.PCT(l.agendamentoComparecimento)}</td>
                    <td data-calc={`sdr.${l.id}.noShow`}>{E.PCT(l.noShow)}</td>
                    <td>{E.PCT(l.comparecimentoVenda)}</td>
                    <td>{E.PCT(l.leadVenda)}</td>
                    <td>{E.N(l.meta)}</td>
                    <td data-calc={`sdr.${l.id}.pctMeta`}>
                      <Pill st={E.situacaoDaTaxa(l.pctMeta, 1, 0.85)}>{E.PCT(l.pctMeta)}</Pill>
                    </td>
                    <td data-calc={`sdr.${l.id}.tendencia`}>{E.D1(l.tendencia)}</td>
                  </tr>
                ))}
                {!c.sdr.length && (
                  <tr>
                    <td className="l vazia" colSpan={15}>
                      Cadastre o time de SDR em Configurações.
                    </td>
                  </tr>
                )}
                {c.sdr.length > 0 && (
                  <tr className="tot">
                    <td className="l">Total do time</td>
                    <td>{E.N(kpiSdr.leads)}</td>
                    <td>{E.N(kpiSdr.ligacoes)}</td>
                    <td>{E.D1(kpiSdr.ligacoesPorDia)}</td>
                    <td>{E.N(kpiSdr.agendadas)}</td>
                    <td>{E.N(kpiSdr.comparecidas)}</td>
                    <td>{E.N(kpiSdr.vendas)}</td>
                    <td>{E.PCT(kpiSdr.leadAgendamento)}</td>
                    <td>{E.PCT(kpiSdr.agendamentoComparecimento)}</td>
                    <td>{E.PCT(kpiSdr.noShow)}</td>
                    <td>{E.PCT(kpiSdr.comparecimentoVenda)}</td>
                    <td>{E.PCT(kpiSdr.leadVenda)}</td>
                    <td>{E.N(kpiSdr.meta)}</td>
                    <td>{E.PCT(kpiSdr.pctMeta)}</td>
                    <td>{E.D1(kpiSdr.tendencia)}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="leg">
            <div>
              <b>Lead → agendamento</b>
              <span>De cada lead recebido, quantos viraram reunião na agenda.</span>
            </div>
            <div>
              <b>Agendamento → comparecimento</b>
              <span>Qualidade da confirmação. O que sobra vira no-show.</span>
            </div>
            <div>
              <b>Comparecimento → venda</b>
              <span>Mostra se o SDR está agendando o perfil certo.</span>
            </div>
            <div>
              <b>Tendência</b>
              <span>Comparecidas ÷ dias úteis decorridos × dias úteis do mês.</span>
            </div>
          </div>
        </section>

        <section id="cx-closer" data-revelar>
          <Sh eyebrow="Painel automático" titulo="Closer">
            Do outro lado do funil: quanto cada pessoa fecha, a que preço médio e se o ritmo chega à
            meta antes de o mês acabar.
          </Sh>

          <div className="kpis">
            <Kpi k="Faturamento" valor={kpiCloser.faturamento} fmt={E.R$} calc="closer.total.faturamento" d={`${E.N(kpiCloser.vendas)} vendas`} />
            <Kpi k="Ticket médio" valor={kpiCloser.ticket} fmt={E.R$} calc="closer.total.ticket" d="Faturamento ÷ vendas" />
            <Kpi k="Conversão" valor={kpiCloser.conversao} fmt={E.PCT} d={`${E.N(kpiCloser.reunioes)} reuniões realizadas`} />
            <Kpi k="Tendência" valor={kpiCloser.tendencia} fmt={E.R$} calc="closer.total.tendencia" d={`${E.PCT(kpiCloser.pctTendencia)} da meta`} />
          </div>

          <div className="tw" style={{ marginTop: 18 }}>
            <table className="ex">
              <thead>
                <tr>
                  <th className="l">Closer</th>
                  <th>Reuniões</th>
                  <th>Vendas</th>
                  <th>Conversão</th>
                  <th>Faturamento</th>
                  <th>Ticket médio</th>
                  <th>Meta</th>
                  <th>% da meta</th>
                  <th>Falta</th>
                  <th>Tendência</th>
                  <th>
                    Meta diária<small>daqui em diante</small>
                  </th>
                  <th className="l">Status</th>
                </tr>
              </thead>
              <tbody>
                {c.closer.map((l) => (
                  <tr key={l.id}>
                    <td className="l in-name">{l.nome || "(sem nome)"}</td>
                    <td>{E.N(l.reunioes)}</td>
                    <td>{E.N(l.vendas)}</td>
                    <td>{E.PCT(l.conversao)}</td>
                    <td data-calc={`closer.${l.id}.faturamento`}>{E.R$(l.faturamento)}</td>
                    <td data-calc={`closer.${l.id}.ticket`}>{E.R$(l.ticket)}</td>
                    <td>{E.R$(l.meta)}</td>
                    <td data-calc={`closer.${l.id}.pctMeta`}>{E.PCT(l.pctMeta)}</td>
                    <td>{E.R$(l.falta)}</td>
                    <td data-calc={`closer.${l.id}.tendencia`}>{E.R$(l.tendencia)}</td>
                    <td>{E.R$(l.metaDiaria)}</td>
                    <td className="l">
                      <Pill st={l.situacao}>{l.status}</Pill>
                    </td>
                  </tr>
                ))}
                {!c.closer.length && (
                  <tr>
                    <td className="l vazia" colSpan={12}>
                      Cadastre o time de Closer em Configurações.
                    </td>
                  </tr>
                )}
                {c.closer.length > 0 && (
                  <tr className="tot">
                    <td className="l">Total do time</td>
                    <td>{E.N(kpiCloser.reunioes)}</td>
                    <td>{E.N(kpiCloser.vendas)}</td>
                    <td>{E.PCT(kpiCloser.conversao)}</td>
                    <td>{E.R$(kpiCloser.faturamento)}</td>
                    <td>{E.R$(kpiCloser.ticket)}</td>
                    <td>{E.R$(kpiCloser.meta)}</td>
                    <td>{E.PCT(kpiCloser.pctMeta)}</td>
                    <td>{E.R$(kpiCloser.falta)}</td>
                    <td>{E.R$(kpiCloser.tendencia)}</td>
                    <td>{E.R$(kpiCloser.metaDiaria)}</td>
                    <td className="l">
                      <Pill st={kpiCloser.situacao}>{kpiCloser.status}</Pill>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section id="cx-geral" data-revelar className="ultima">
          <Sh eyebrow="Painel automático" titulo="Geral da empresa">
            A leitura que o dono faz: quanto falta, em quantos dias, e se o ritmo de hoje chega lá.
          </Sh>

          <div className="kpis">
            <Kpi k="Realizado" valor={g.realizado} fmt={E.R$} calc="geral.realizado" d={`Meta: ${E.R$(g.meta)}`} />
            <Kpi k="% da meta" valor={g.pctMeta} fmt={E.PCT} calc="geral.pctMeta" d={<Pill st={g.situacao}>{g.status}</Pill>} />
            <Kpi k="Falta para a meta" valor={g.falta} fmt={E.R$} calc="geral.falta" d={`${c.cal.restantes} dias úteis restantes`} />
            <Kpi k="Meta diária necessária" valor={g.metaDiariaNecessaria} fmt={E.R$} calc="geral.metaDiariaNecessaria" d={`Ritmo ideal: ${E.R$(g.metaDiariaIdeal)}`} />
          </div>

          <div className="charts">
            <div className="card chart">
              <h3>Meta, realizado e tendência</h3>
              <Barras
                itens={[
                  { rotulo: "Meta", valor: g.meta, tom: "c-meta" },
                  { rotulo: "Realizado", valor: g.realizado, tom: "c-real" },
                  { rotulo: "Tendência", valor: g.tendencia, tom: "c-tend" },
                ]}
                referencia={g.meta}
              />
              <p className="note">
                Tendência é o fechamento projetado se o ritmo atual continuar:{" "}
                <b>{E.R$(g.mediaDiaria)}</b> por dia útil × {c.cal.diasNoMes} dias.{" "}
                {g.meta > 0 && (
                  <>
                    Diferença para a meta: <b>{E.R$(g.diferenca)}</b>.
                  </>
                )}
              </p>
            </div>

            <div className="card chart">
              <h3>Ritmo acumulado</h3>
              <Ritmo serie={serie} meta={g.meta} />
              <p className="note">
                A linha fina é o ritmo ideal, meta dividida pelos dias úteis. A cheia é o acumulado
                até a data de corte: até hoje, o esperado era <b>{E.R$(g.esperadoAteHoje)}</b>.
              </p>
            </div>

            <div className="card chart wide">
              <h3>Funil do mês</h3>
              <Funil etapas={g.funil} />
              <p className="note">
                A conversão de cada etapa é sobre a etapa imediatamente acima. Do lead à venda, o
                funil inteiro converte <b data-calc="geral.conversaoTotal">{E.PCT(g.conversaoTotal)}</b>, e cada
                venda sai por <b data-calc="geral.ticket">{E.R$(g.ticket)}</b> em média. As{" "}
                <b>{E.N(kpiSdr.ligacoes)} ligações</b> do mês ({E.D1(kpiSdr.ligacoesPorDia)} por dia
                útil) são o esforço por trás da primeira etapa, e por isso não entram como degrau do
                funil.
              </p>
            </div>
          </div>

          {semTime && (
            <p className="note" style={{ marginTop: 16 }}>
              Sem time cadastrado os painéis ficam zerados: comece por Configurações.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
