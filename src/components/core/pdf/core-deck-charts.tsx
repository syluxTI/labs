/**
 * Gráficos do Relatório de Inteligência (deck CORE).
 *
 * SVG puro do @react-pdf. Nenhum gráfico calcula conteúdo: recebem números
 * já resolvidos (perdas da IA validadas pelo gerador; impacto/papel do
 * banco). Aritmética de apresentação (escala, eixos) vive aqui; aritmética
 * de NEGÓCIO (real = potencial − Σ perdas) vive no componente que chama,
 * uma única vez.
 */
import { G, Line, Rect, Svg, Text as SvgText } from "@react-pdf/renderer";
import { C, fmtK } from "./core-deck-base";

// ── Waterfall do mapa de perdas ───────────────────────────

export interface WaterfallItem {
  label: string;
  valor: number;
  kind: "potencial" | "perda" | "real";
}

/**
 * Potencial (cinza, positivo) → perdas (amarelo, penduradas abaixo do zero)
 * → real (preto, positivo). Réplica do gráfico do modelo.
 */
export function WaterfallChart({
  itens,
  width = 330,
  height = 220,
}: {
  itens: WaterfallItem[];
  width?: number;
  height?: number;
}) {
  if (itens.length === 0) return null;
  const ml = 40; // gutter das labels do eixo
  const mb = 16;
  const chartW = width - ml - 6;
  const chartH = height - mb - 6;

  const maxPos = Math.max(...itens.map((i) => (i.kind === "perda" ? 0 : i.valor)));
  const maxNeg = Math.max(...itens.map((i) => (i.kind === "perda" ? i.valor : 0)));
  // Passo de grade redondo (100k, 50k...) pro eixo não sair com números tortos.
  const step = maxPos > 250_000 ? 100_000 : maxPos > 100_000 ? 50_000 : 20_000;
  const top = Math.ceil(maxPos / step) * step;
  const bottom = -Math.ceil((maxNeg * 1.1) / step) * step;
  const span = top - bottom;
  const y = (v: number) => 4 + ((top - v) / span) * chartH;

  const slot = chartW / itens.length;
  const bw = Math.min(46, slot * 0.62);

  const gridVals: number[] = [];
  for (let v = top; v >= bottom; v -= step) gridVals.push(v);

  return (
    <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      {/* eixo vertical esquerdo, como no modelo */}
      <Line
        x1={ml}
        y1={4}
        x2={ml}
        y2={4 + chartH}
        stroke="#B9B5AD"
        strokeWidth={1}
      />
      {gridVals.map((v) => (
        <G key={`g${v}`}>
          <Line
            x1={ml}
            y1={y(v)}
            x2={width}
            y2={y(v)}
            stroke={v === 0 ? "#B9B5AD" : C.track}
            strokeWidth={v === 0 ? 1 : 0.7}
          />
          <SvgText
            x={ml - 5}
            y={y(v) + 2.2}
            textAnchor="end"
            fill={C.textLight}
            style={{ fontSize: 5.8 }}
          >
            {fmtK(v)}
          </SvgText>
        </G>
      ))}
      {itens.map((it, i) => {
        const cx = ml + i * slot + slot / 2;
        const fill =
          it.kind === "potencial" ? C.grayBar : it.kind === "real" ? C.black : C.yellow;
        const y0 = y(0);
        const yv = y(it.kind === "perda" ? -it.valor : it.valor);
        const rectY = it.kind === "perda" ? y0 : yv;
        const h = Math.abs(yv - y0);
        return (
          <G key={`b${i}`}>
            <Rect x={cx - bw / 2} y={rectY} width={bw} height={Math.max(1.5, h)} fill={fill} />
            <SvgText
              x={cx}
              y={height - 4}
              textAnchor="middle"
              fill={C.ink}
              style={{ fontSize: 6.2 }}
            >
              {it.label}
            </SvgText>
          </G>
        );
      })}
    </Svg>
  );
}

// ── Quadrante de prioridade ───────────────────────────────

export interface QuadrantItem {
  label: string;
  /** Impacto 4-20 (banco) normalizado pra [0,1] pelo caller. */
  x: number;
  /** true = pilar do foco (papel principal/secundário na matriz). */
  foco: boolean;
}

/**
 * Impacto no faturamento (x) × viabilidade técnica (y). O quadrante
 * superior-direito é sombreado e recebe os pilares do foco; os demais se
 * espalham pela metade de baixo na posição do impacto — tudo determinístico
 * a partir da matriz, nada posicionado pela IA.
 */
export function QuadrantChart({
  itens,
  width = 240,
  height = 220,
}: {
  itens: QuadrantItem[];
  width?: number;
  height?: number;
}) {
  const ml = 14;
  const mb = 18;
  const w = width - ml - 4;
  const h = height - mb - 4;
  const midX = ml + w / 2;
  const midY = 4 + h / 2;

  const focos = itens.filter((i) => i.foco);
  const resto = itens.filter((i) => !i.foco);

  const chip = (label: string, cx: number, cy: number, foco: boolean, key: string) => {
    const cw = Math.max(46, label.length * 4.6 + 14);
    return (
      <G key={key}>
        <Rect
          x={cx - cw / 2}
          y={cy - 8}
          width={cw}
          height={16}
          fill={foco ? C.yellow : C.white}
          stroke={foco ? C.yellow : C.ink}
          strokeWidth={0.9}
        />
        <SvgText
          x={cx}
          y={cy + 2.4}
          textAnchor="middle"
          fill={C.ink}
          style={{ fontSize: 6.4, fontWeight: 700 }}
        >
          {label.toUpperCase()}
        </SvgText>
      </G>
    );
  };

  return (
    <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      {/* quadrante alvo sombreado */}
      <Rect x={midX} y={4} width={w / 2} height={h / 2} fill="#F3F1EB" />
      {/* moldura + cruz */}
      <Line x1={ml} y1={4} x2={ml} y2={4 + h} stroke="#B9B5AD" strokeWidth={1} />
      <Line x1={ml} y1={4 + h} x2={ml + w} y2={4 + h} stroke="#B9B5AD" strokeWidth={1} />
      <Line x1={midX} y1={4} x2={midX} y2={4 + h} stroke={C.track} strokeWidth={0.8} />
      <Line x1={ml} y1={midY} x2={ml + w} y2={midY} stroke={C.track} strokeWidth={0.8} />
      {/* foco: empilhado no centro do quadrante alvo */}
      {focos.map((f, i) =>
        chip(
          f.label,
          midX + w / 4,
          4 + h / 4 + (i - (focos.length - 1) / 2) * 22,
          true,
          `f${i}`,
        ),
      )}
      {/* demais: metade inferior, ordenados pelo impacto, com espaçamento
          mínimo entre chips pra não se sobreporem quando os scores empatam */}
      {resto
        .slice()
        .sort((a, b) => a.x - b.x)
        .map((r, i, arr) => {
          const ideal = ml + 34 + r.x * (w - 80);
          const minGap = 62;
          const anterior = i > 0 ? ml + 34 + arr[i - 1].x * (w - 80) : -999;
          const cx = Math.max(ideal, anterior + minGap);
          return chip(
            r.label,
            Math.min(cx, ml + w - 34),
            midY + h * 0.24 + (i % 2 === 0 ? -4 : 14),
            false,
            `r${i}`,
          );
        })}
      {/* labels dos eixos — o vertical fica horizontal no topo: o transform
          de rotação do G não é aplicado pelo @react-pdf */}
      <SvgText
        x={ml + w / 2}
        y={height - 3}
        textAnchor="middle"
        fill={C.textLight}
        style={{ fontSize: 5.6, letterSpacing: 1.2 }}
      >
        IMPACTO NO FATURAMENTO
      </SvgText>
      <SvgText
        x={ml + 5}
        y={12}
        fill={C.textLight}
        style={{ fontSize: 5.6, letterSpacing: 1.2 }}
      >
        VIABILIDADE TÉCNICA
      </SvgText>
    </Svg>
  );
}

// ── Gantt do cronograma ───────────────────────────────────

export interface GanttFase {
  nome: string;
  inicio: number; // semana 1-16
  fim: number;
}

const GANTT_COLORS = [C.yellow, C.ganttGray, C.black, C.ganttGray, C.yellow, C.ganttGray];

export function GanttChart({
  fases,
  semanas = 16,
  width = 640,
  height = 150,
}: {
  fases: GanttFase[];
  semanas?: number;
  width?: number;
  height?: number;
}) {
  if (fases.length === 0) return null;
  const ml = 8;
  const mb = 14;
  const chartW = width - ml * 2;
  const chartH = height - mb;
  const rowH = chartH / fases.length;
  const barH = Math.min(26, rowH - 4);
  const colW = chartW / semanas;
  const x = (semana: number) => ml + (semana - 1) * colW;

  return (
    <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      {/* grade vertical: uma linha por semana, na altura toda do gráfico —
          é o que dá a leitura de calendário do modelo */}
      {Array.from({ length: semanas + 1 }, (_, i) => (
        <Line
          key={`gl${i}`}
          x1={x(i + 1)}
          y1={0}
          x2={x(i + 1)}
          y2={chartH}
          stroke={C.track}
          strokeWidth={0.8}
        />
      ))}
      {/* rótulos das semanas */}
      {Array.from({ length: semanas }, (_, i) => (
        <SvgText
          key={`w${i}`}
          x={x(i + 1)}
          y={height - 3}
          fill={C.textLight}
          style={{ fontSize: 5.4 }}
        >
          {`S${i + 1}`}
        </SvgText>
      ))}
      {/* barras: última fase no topo, como no modelo (escada descendo) */}
      {fases.map((f, i) => {
        const row = fases.length - 1 - i;
        const barY = row * rowH + (rowH - barH) / 2;
        const barX = x(f.inicio);
        const nSemanas = f.fim - f.inicio + 1;
        const barW = Math.max(colW * 0.8, nSemanas * colW);
        const fill = GANTT_COLORS[i % GANTT_COLORS.length];
        const onDark = fill === C.black;
        return (
          <G key={`f${i}`}>
            <Rect x={barX} y={barY} width={barW} height={barH} fill={fill} />
            {/* divisórias de semana DENTRO da barra, tracejadas em branco */}
            {Array.from({ length: Math.max(0, nSemanas - 1) }, (_, k) => (
              <Line
                key={`d${k}`}
                x1={barX + (k + 1) * colW}
                y1={barY + 1.5}
                x2={barX + (k + 1) * colW}
                y2={barY + barH - 1.5}
                stroke={C.white}
                strokeWidth={0.9}
                strokeDasharray="2.2 2"
              />
            ))}
            <SvgText
              x={barX + 6}
              y={barY + barH / 2 + 2.4}
              fill={onDark ? C.white : C.ink}
              style={{ fontSize: 6.2, fontWeight: 700 }}
            >
              {`S${f.inicio} – S${f.fim}`}
            </SvgText>
          </G>
        );
      })}
    </Svg>
  );
}
