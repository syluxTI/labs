import type { ReactNode } from "react";
import { M, fin, nf } from "@/lib/academia/demonstracoes/engine";

export const Vazio = ({ children }: { children: ReactNode }) => <div className="empty">{children}</div>;

function ticks(mn: number, mx: number, cnt: number) {
  const span = mx - mn || 1,
    s0 = span / cnt,
    mag = Math.pow(10, Math.floor(Math.log10(s0))),
    e = s0 / mag;
  const step = (e >= 7.5 ? 10 : e >= 3.5 ? 5 : e >= 1.5 ? 2 : 1) * mag,
    st = Math.floor(mn / step) * step,
    en = Math.ceil(mx / step) * step,
    t: number[] = [];
  for (let v = st; v <= en + step / 2; v += step) t.push(Math.round(v / step) * step);
  return t;
}

interface Serie {
  c: string;
  v: number[];
}

interface BarrasProps {
  cats: string[];
  series: Serie[];
  W?: number;
  H?: number;
  fmt?: (v: number) => string;
  tf?: (v: number) => string;
  linhaRef?: number;
  label?: string;
  vazio?: ReactNode;
}

export function Barras({
  cats,
  series,
  W = 560,
  H = 280,
  fmt = M,
  tf,
  linhaRef,
  label = "Gráfico de barras",
  vazio,
}: BarrasProps) {
  const vals = series.flatMap((s) => s.v.filter(fin));
  if (!vals.length) return <Vazio>{vazio}</Vazio>;
  const fmtEixo = tf || fmt;
  const ext = linhaRef != null ? [linhaRef] : [];
  const mn = Math.min(0, ...vals, ...ext);
  let mx = Math.max(0, ...vals, ...ext);
  if (mn === mx) mx = 1;
  const tk = ticks(mn, mx, 5),
    lo = tk[0],
    hi = tk[tk.length - 1];
  const L = 54,
    Rm = 10,
    T = 20,
    B = 32,
    iw = W - L - Rm,
    ih = H - T - B,
    y = (v: number) => T + ih - ((v - lo) / (hi - lo)) * ih;
  const cw = iw / cats.length,
    bw = Math.min((cw * 0.78) / series.length, 52);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      {tk.map((t, i) => (
        <g key={"t" + i}>
          <line className="gl" x1={L} x2={W - Rm} y1={y(t)} y2={y(t)} />
          <text className="ax" x={L - 8} y={y(t) + 4} textAnchor="end">
            {fmtEixo(t)}
          </text>
        </g>
      ))}
      {cats.map((c, ci) => {
        const x0 = L + ci * cw + (cw - bw * series.length) / 2;
        return (
          <g key={"c" + ci}>
            {series.map((se, si) => {
              const v = se.v[ci];
              if (!fin(v)) return null;
              const x = x0 + si * bw + 2,
                top = y(Math.max(0, v)),
                bot = y(Math.min(0, v));
              return (
                <g key={si}>
                  <rect className={se.c} x={x} y={top} width={bw - 4} height={Math.max(1.5, bot - top)} rx="2" />
                  <text className="lab" x={x + (bw - 4) / 2} y={v >= 0 ? top - 5 : bot + 13} textAnchor="middle">
                    {fmt(v)}
                  </text>
                </g>
              );
            })}
            <text
              className="ax"
              x={L + ci * cw + cw / 2}
              y={H - 10}
              textAnchor="middle"
              style={{ fontWeight: 700 }}
            >
              {c}
            </text>
          </g>
        );
      })}
      <line className="zl" x1={L} x2={W - Rm} y1={y(0)} y2={y(0)} />
      {linhaRef != null && <line className="rf" x1={L} x2={W - Rm} y1={y(linhaRef)} y2={y(linhaRef)} />}
    </svg>
  );
}

export function Estrutura({
  av,
  A0,
  A1,
}: {
  av: (k: string, y: number) => number;
  A0: string;
  A1: string;
}) {
  const W = 540,
    H = 290,
    T = 14,
    B = 50,
    ih = H - T - B,
    bw = 76;
  const cols: { x: number; l: string; parts: [string, number, string, string][] }[] = [];
  [0, 1].forEach((y) => {
    cols.push({
      x: y ? 300 : 46,
      l: "Ativo",
      parts: [
        ["AC", av("AC", y), "f-c2", "t-c2"],
        ["ANC", av("ANC", y), "f-c1", "t-c1"],
      ],
    });
    cols.push({
      x: y ? 392 : 138,
      l: "Passivo + PL",
      parts: [
        ["PC", av("PC", y), "f-c5", "t-c5"],
        ["PNC", av("PNC", y), "f-c3", "t-c3"],
        ["PL", av("PL", y), "f-c4", "t-c4"],
      ],
    });
  });
  if (!cols.some((c) => c.parts.some((p) => fin(p[1]) && p[1] > 0))) {
    return <Vazio>Lance o Balanço para ver a estrutura patrimonial.</Vazio>;
  }

  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Estrutura patrimonial pela análise vertical">
      {cols.map((c, ci) => {
        const tot = c.parts.reduce((a, p) => a + (fin(p[1]) && p[1] > 0 ? p[1] : 0), 0),
          base = Math.max(100, tot);
        let acc = 0;
        return (
          <g key={ci}>
            <rect className="ol" x={c.x} y={T} width={bw} height={ih} />
            {c.parts.map(([k, v, f, tc]) => {
              if (!fin(v) || v <= 0) return null;
              const h = (v / base) * ih,
                yy = T + acc;
              acc += h;
              return (
                <g key={k}>
                  <rect className={f} x={c.x} y={yy} width={bw} height={h} />
                  {h > 16 && (
                    <text className={tc} x={c.x + bw / 2} y={yy + h / 2 + 4} textAnchor="middle">
                      {`${k} ${nf(v, 0)}%`}
                    </text>
                  )}
                </g>
              );
            })}
            <text className="ax" x={c.x + bw / 2} y={T + ih + 16} textAnchor="middle">
              {c.l}
            </text>
          </g>
        );
      })}
      <text className="lab" x={(46 + 138 + bw) / 2} y={H - 10} textAnchor="middle" style={{ fontSize: 13 }}>
        {A0}
      </text>
      <text className="lab" x={(300 + 392 + bw) / 2} y={H - 10} textAnchor="middle" style={{ fontSize: 13 }}>
        {A1}
      </text>
    </svg>
  );
}

export function Ciclo({
  ansV,
  A0,
  A1,
}: {
  ansV: (id: string) => number;
  A0: string;
  A1: string;
}) {
  const rows = [0, 1].map((y) => ({
    y,
    pme: ansV(`ind-pme-${y}`),
    pmr: ansV(`ind-pmr-${y}`),
    pmp: ansV(`ind-pmp-${y}`),
    cf: ansV(`ind-cf-${y}`),
  }));
  if (!rows.some((r) => [r.pme, r.pmr, r.pmp].some(fin))) {
    return <Vazio>Lance o Balanço e a DRE para ver os ciclos.</Vazio>;
  }
  const z = (v: number) => (fin(v) ? Math.max(0, v) : 0);
  const mx = Math.max(1, ...rows.map((r) => Math.max(z(r.pme) + z(r.pmr), z(r.pmp) + z(r.cf)))) * 1.04;
  const w = (v: number) => ({ width: `${(z(v) / mx) * 100}%` });

  return (
    <>
      {rows.map((r) => (
        <div className="cy" key={r.y}>
          <div className="cy-y">{r.y ? A1 : A0}</div>
          <div className="cy-t">
            <div className="trk">
              <span className="seg pme" style={w(r.pme)}>
                {fin(r.pme) ? `PME ${nf(r.pme)}d` : ""}
              </span>
              <span className="seg pmr" style={w(r.pmr)}>
                {fin(r.pmr) ? `PMR ${nf(r.pmr)}d` : ""}
              </span>
            </div>
            <div className="trk">
              <span className="seg pmp" style={w(r.pmp)}>
                {fin(r.pmp) ? `PMP ${nf(r.pmp)}d` : ""}
              </span>
              {fin(r.cf) && r.cf > 0 && (
                <span className="seg cf" style={w(r.cf)}>{`Ciclo financeiro ${nf(r.cf)}d`}</span>
              )}
            </div>
          </div>
        </div>
      ))}
    </>
  );
}
