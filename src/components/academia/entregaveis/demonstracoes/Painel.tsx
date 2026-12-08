import {
  DESTAQUES,
  destaque,
  fmtTipo,
  nf,
  statusDestaque,
  yr,
  type Calculo,
} from "@/lib/academia/demonstracoes/engine";
import { Pill } from "./ui";
import { Barras, Ciclo, Estrutura, Vazio } from "./graficos";

const ROTULO = { fontWeight: 700, textTransform: "uppercase" as const, letterSpacing: ".08em" };
const cor = (c: string) => ({ background: `var(${c})` });

const AnosLegenda = ({ A0, A1 }: { A0: string; A1: string }) => (
  <div className="legend">
    <span>
      <i style={cor("--df-c4")} />
      {A0}
    </span>
    <span>
      <i style={cor("--df-c1")} />
      {A1}
    </span>
  </div>
);

export default function Painel({ c, A0, A1 }: { c: Calculo; A0: string; A1: string }) {
  const { R, health: h, progresso: p } = c;
  const v = (id: string) => c.valores[id];
  const ks = ["RL", "LB", "EBITDA", "EBIT", "LL"];
  const ok2 = ["RL", "EBITDA", "LL"];
  const temOrc = ok2.some((k) => Number.isFinite(v(`orc-${k}-o`)));

  return (
    <>
      <div className="card score">
        <div>
          <div className="note" style={ROTULO}>
            Saúde financeira · {A1}
          </div>
          <div className="num">
            {h ? (
              <>
                {h.score}
                <small>/100</small> <Pill st={h.level}>{h.label}</Pill>
              </>
            ) : (
              <>
                —<small> lance os dados de {A1}</small>
              </>
            )}
          </div>
          <div className="meter">{h && <i style={{ left: h.score + "%" }} />}</div>
          <div className="mlab">
            <span>Crítica</span>
            <span>Atenção</span>
            <span>Saudável</span>
          </div>
          <div className="counts">
            {h && (
              <>
                <Pill st="good">{h.counts.good} bons</Pill>
                <Pill st="warn">{h.counts.warn} em atenção</Pill>
                <Pill st="bad">{h.counts.bad} críticos</Pill>
              </>
            )}
          </div>
        </div>
        <div className="stack" style={{ gap: 10 }}>
          <div className="note" style={ROTULO}>
            Preenchimento do questionário
          </div>
          <div className="prog">
            {p.blocos.map((b) => (
              <div className="pg" key={b.k}>
                <span>{yr(b.l, A0, A1)}</span>
                <div className="tr">
                  <i
                    className={b.n === b.tot ? "okb" : ""}
                    style={{ width: (b.tot ? (b.n / b.tot) * 100 : 0) + "%" }}
                  />
                </div>
                <b>
                  {b.n}/{b.tot}
                </b>
              </div>
            ))}
            <p className="note">
              {p.n} de {p.tot} campos preenchidos ({nf(p.pct, 0)}%).
            </p>
          </div>
        </div>
      </div>

      <div className="kpis">
        {DESTAQUES.map(([id, nome, t]) => {
          const v1 = destaque(id, R[1]),
            v0 = destaque(id, R[0]);
          return (
            <div className="kpi" key={id}>
              <div className="k">{nome}</div>
              <div className={"v" + (Number.isFinite(v1) ? "" : " blank")}>
                {Number.isFinite(v1) ? fmtTipo(t, v1) : "Sem dados"}
              </div>
              <div className="row">
                <span className="d">
                  {A0}: {fmtTipo(t, v0)}
                </span>
                {Number.isFinite(v1) && <Pill st={statusDestaque(id, R[0], R[1])} />}
              </div>
            </div>
          );
        })}
      </div>

      <div className="charts">
        <div className="card chart">
          <h3>Estrutura patrimonial (AV %)</h3>
          <Estrutura av={(k, y) => v(`bp-${k}-av${y}`)} A0={A0} A1={A1} />
          <div className="legend">
            <span>
              <i style={cor("--df-c2")} />
              Ativo circulante
            </span>
            <span>
              <i style={cor("--df-c1")} />
              Ativo não circulante
            </span>
            <span>
              <i style={cor("--df-c5")} />
              Passivo circulante
            </span>
            <span>
              <i style={cor("--df-c3")} />
              Passivo não circulante
            </span>
            <span>
              <i style={cor("--df-c4")} />
              Patrimônio líquido
            </span>
          </div>
        </div>

        <div className="card chart">
          <h3>Da receita ao lucro</h3>
          <Barras
            cats={["Rec. bruta", "Rec. líquida", "Lucro bruto", "EBITDA", "EBIT", "Lucro líq."]}
            W={600}
            H={290}
            label="Subtotais da DRE"
            vazio="Lance a DRE para ver da receita ao lucro."
            series={[0, 1].map((y) => ({
              c: y ? "f-c1" : "f-c4",
              v: [R[y].has ? R[y].rb : NaN, ...ks.map((k) => v(`dre-${k}-v${y}`))],
            }))}
          />
          <AnosLegenda A0={A0} A1={A1} />
        </div>

        <div className="card chart">
          <h3>Índices de liquidez</h3>
          <Barras
            cats={["Corrente", "Seca", "Imediata", "Geral"]}
            W={560}
            H={270}
            fmt={(x) => nf(x, 2)}
            tf={(x) => nf(x, 1)}
            linhaRef={1}
            label="Índices de liquidez"
            vazio="Lance o Balanço para ver a liquidez."
            series={[0, 1].map((y) => ({
              c: y ? "f-c1" : "f-c4",
              v: ["lc", "ls", "li", "lg"].map((id) => v(`ind-${id}-${y}`)),
            }))}
          />
          <div className="legend">
            <span>
              <i style={cor("--df-c4")} />
              {A0}
            </span>
            <span>
              <i style={cor("--df-c1")} />
              {A1}
            </span>
            <span>
              <i style={cor("--df-bad")} />
              Referência 1,00
            </span>
          </div>
        </div>

        <div className="card chart">
          <h3>CDG, NCG e Saldo de tesouraria</h3>
          <Barras
            cats={[A0, A1]}
            W={540}
            H={270}
            label="CDG, NCG e saldo de tesouraria"
            vazio="Lance o Balanço para ver o capital de giro."
            series={[
              ["CDG", "f-c1"],
              ["NCG", "f-c3"],
              ["T", "f-c2"],
            ].map(([k, cc]) => ({ c: cc, v: [0, 1].map((y) => v(`cg-${k}-${y}`)) }))}
          />
          <div className="legend">
            <span>
              <i style={cor("--df-c1")} />
              CDG
            </span>
            <span>
              <i style={cor("--df-c3")} />
              NCG
            </span>
            <span>
              <i style={cor("--df-c2")} />
              Saldo de tesouraria (T)
            </span>
          </div>
        </div>

        <div className="card chart wide">
          <h3>Orçado × realizado · {A1}</h3>
          {temOrc ? (
            <Barras
              cats={["Receita bruta", "Receita líquida", "EBITDA", "Lucro líquido"]}
              W={900}
              H={280}
              label="Orçado e realizado"
              series={[
                { c: "f-c3", v: [c.O.has ? c.O.rb : NaN, ...ok2.map((k) => v(`orc-${k}-o`))] },
                { c: "f-c1", v: [R[1].has ? R[1].rb : NaN, ...ok2.map((k) => v(`orc-${k}-r`))] },
              ]}
            />
          ) : (
            <Vazio>Lance o orçamento de {A1} na seção Orçamento para comparar com o realizado.</Vazio>
          )}
          <div className="legend">
            <span>
              <i style={cor("--df-c3")} />
              Orçado
            </span>
            <span>
              <i style={cor("--df-c1")} />
              Realizado
            </span>
          </div>
        </div>

        <div className="card wide">
          <h3>Ciclo operacional × ciclo financeiro</h3>
          <div className="cycle">
            <Ciclo ansV={v} A0={A0} A1={A1} />
          </div>
          <div className="legend">
            <span>
              <i style={cor("--df-c1")} />
              Estocagem (PME)
            </span>
            <span>
              <i style={cor("--df-c4")} />
              Recebimento (PMR)
            </span>
            <span>
              <i style={cor("--df-c5")} />
              Pagamento (PMP)
            </span>
            <span>
              <i style={{ background: "var(--df-bad-bg)", border: "1px dashed var(--df-bad)" }} />
              Ciclo financeiro
            </span>
          </div>
        </div>
      </div>
    </>
  );
}
