import {
  ALL,
  M,
  fmtValor,
  questions,
  refTxt,
  status,
  yr,
  type Calculo,
  type EstadoDoQuestionario,
} from "@/lib/academia/demonstracoes/engine";
import { Pill } from "./ui";

const Q = questions();

export interface ContextoDaTabela {
  S: EstadoDoQuestionario;
  c: Calculo;
  A0: string;
  A1: string;
  aoEscolherConta: (conta: string, campo: "saldo" | "orcado") => void;
}

function Calculado({ id, e }: { id: string; e: number }) {
  const q = Q[id];
  if (q.t === "fd" && Number.isFinite(e)) {
    return <Pill st={e === 1 ? "good" : "bad"}>{fmtValor(q, e)}</Pill>;
  }
  return <>{fmtValor(q, e)}</>;
}

function lancado(x: ContextoDaTabela, conta: string, ano: number) {
  const r = x.c.R[ano];
  return r.has ? M(r[conta]) : "—";
}

function celula(c: any, x: ContextoDaTabela, chave: number) {
  if (c.calc) {
    const e = x.c.valores[c.calc];
    return (
      <td key={chave} data-calc={c.calc} className={"val" + (Number.isFinite(e) ? "" : " na")}>
        <Calculado id={c.calc} e={e} />
      </td>
    );
  }
  if (c.bin) {
    const [k, y] = c.bin;
    return (
      <td key={chave} className="val lanc">
        {lancado(x, k, y)}
      </td>
    );
  }
  if (c.orc) {
    return (
      <td key={chave} className="val lanc">
        {x.c.O.has ? M(x.c.O[c.orc]) : "—"}
      </td>
    );
  }
  if (c.val) {
    const [k, y] = c.val;
    return (
      <td key={chave} className="val lanc">
        {lancado(x, k, y)}
      </td>
    );
  }
  if (c.ind) {
    const i = ALL[c.ind];
    return (
      <td key={chave}>
        <div className="in-name">{i.n}</div>
        <div className="in-f">{i.f}</div>
        <div className="in-ref">{refTxt(i)}</div>
      </td>
    );
  }
  if (c.st) {
    const i = ALL[c.st],
      r = x.c.R[1];
    return (
      <td key={chave}>
        <Pill st={r.has ? status(i, i.fn(r)) : "na"} />
      </td>
    );
  }
  return (
    <td key={chave} className={c.cls} colSpan={c.span}>
      {yr(c.t, x.A0, x.A1)}
      {c.f && <div className="in-f">{c.f}</div>}
    </td>
  );
}

function contaDaLinha(celulas: any[]): { conta: string; campo: "saldo" | "orcado" } | null {
  for (const c of celulas) {
    if (c.bin) return { conta: c.bin[0], campo: "saldo" };
    if (c.val) return { conta: c.val[0], campo: "saldo" };
    if (c.orc) return { conta: c.orc, campo: "orcado" };
  }
  return null;
}

export default function Tabela({ m, x }: { m: any; x: ContextoDaTabela }) {
  const t = (s: string) => yr(s, x.A0, x.A1);

  return (
    <div className="tw">
      <table className={m.cls} style={m.style}>
        <thead>
          <tr>
            {m.head.map((h: any, i: number) => (
              <th key={i} className={h.cls}>
                {t(h.t)}
                {h.sub && <small>{t(h.sub)}</small>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {m.rows.map((r: any, i: number) => {
            const alvo = contaDaLinha(r.cells);
            return (
              <tr
                key={i}
                className={r.cls}
                data-conta={alvo?.conta}
                onClick={alvo ? () => x.aoEscolherConta(alvo.conta, alvo.campo) : undefined}
                title={alvo ? "Clique para lançar esta conta" : undefined}
              >
                {r.cells.map((c: any, j: number) => celula(c, x, j))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
