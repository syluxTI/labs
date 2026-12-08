import { motion } from "framer-motion";
import type { AiInsightsReport, StatusMaturidade } from "@/types/devolutiva";
import { normalizeInsight360Report } from "@/lib/devolutiva-normalize";
import vanguardLogo from "@/assets/vanguard-product-logo.png";
import brlLogo from "@/assets/brl-educacao.png";

// ── Constants (matching DevolutivaPdf.tsx) ────────────────────────

const BORDEAUX = "#93000E";
const GREY = "#686868";
const WHITE = "#ffffff";
const TEXT_DARK = "#1a1a1a";
const TEXT_MED = "#555555";
const TEXT_LIGHT = "#888888";
const BORDEAUX_LIGHT = "#f2e0e2";
const GREY_LIGHT = "#f2f2f2";

const STATUS_COLORS: Record<StatusMaturidade, { bg: string; text: string }> = {
  critico: { bg: BORDEAUX, text: WHITE },
  maior_gap: { bg: BORDEAUX, text: WHITE },
  alerta: { bg: GREY, text: WHITE },
  em_desenvolvimento: { bg: GREY, text: WHITE },
  estruturado: { bg: GREY, text: WHITE },
};

const STATUS_LABELS: Record<StatusMaturidade, string> = {
  critico: "Crítico",
  maior_gap: "Maior GAP",
  alerta: "Alerta",
  em_desenvolvimento: "Em Desenv.",
  estruturado: "Estruturado",
};

const RANKING_COLORS = [BORDEAUX, GREY, BORDEAUX, GREY, BORDEAUX];
const GANTT_COLORS = [BORDEAUX, GREY, BORDEAUX, GREY, BORDEAUX];

function fmtBR(value: number | string, decimals = 2): string {
  const n = typeof value === "number" ? value : parseFloat(String(value));
  return isNaN(n) ? String(value) : n.toFixed(decimals).replace(".", ",");
}

// ── Slide Layout (sidebar + content, matching PDF page structure) ─

function SlideSection({
  sidebarTitle,
  pageTitle,
  children,
  delay = 0,
}: {
  sidebarTitle: string;
  pageTitle?: string;
  children: React.ReactNode;
  delay?: number;
}) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay }}
      className="flex rounded-xl overflow-hidden border border-[#e0e0e0] shadow-sm"
    >
      {/* Bordeaux sidebar (matches PDF SlideSidebar) */}
      <div className="hidden md:flex w-[180px] shrink-0 bg-[#93000E] p-5 pt-10 flex-col justify-between">
        <div>
          <h2 className="text-white font-bold text-lg leading-tight font-sora whitespace-pre-line">
            {sidebarTitle}
          </h2>
          <div className="w-10 h-[3px] bg-[#5a0008] rounded mt-3" />
        </div>
        <img src={brlLogo} alt="" className="w-[100px] opacity-80" />
      </div>

      {/* Content area */}
      <div className="flex-1 bg-[#f5f5f5] p-6 md:p-9 relative min-w-0">
        {/* Mobile-only sidebar title */}
        <div className="md:hidden bg-[#93000E] -mx-6 -mt-6 mb-5 px-5 py-3">
          <h2 className="text-white font-bold text-base font-sora">
            {sidebarTitle.replace(/\n/g, " ")}
          </h2>
        </div>
        {pageTitle && (
          <h2 className="text-xl md:text-2xl font-bold text-[#93000E] mb-5 leading-tight font-sora">
            {pageTitle}
          </h2>
        )}
        {children}
        <img
          src={vanguardLogo}
          alt=""
          className="absolute bottom-2 right-3 w-[50px] opacity-30 pointer-events-none"
        />
      </div>
    </motion.section>
  );
}

// ── SVG Charts (ported from DevolutivaPdf.tsx) ───────────────────

function RadarChart({
  radar,
  threshold,
}: {
  radar: Array<{ area: string; nota: number }>;
  threshold: number;
}) {
  const w = 340;
  const h = 360;
  const cx = w / 2;
  const cy = 160;
  const radius = 110;
  const n = radar.length;
  if (n === 0) return null;
  const step = (2 * Math.PI) / n;
  const start = -Math.PI / 2;

  const pt = (i: number, value: number): [number, number] => {
    const a = start + i * step;
    const d = (value / 5) * radius;
    return [cx + d * Math.cos(a), cy + d * Math.sin(a)];
  };
  const toStr = (pts: [number, number][]) =>
    pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");

  const gridLevels = [1, 2, 3, 4, 5];
  const dataPoints = radar.map((_, i) => pt(i, radar[i].nota));
  const thresholdPoints = radar.map((_, i) => pt(i, threshold));

  return (
    <div className="flex flex-col items-center">
      <p className="text-xs font-bold text-[#1a1a1a] text-center mb-1 font-sora">
        Radar de Maturidade Empresarial
      </p>
      <svg width="100%" viewBox={`0 0 ${w} ${h + 30}`} className="max-w-[340px]">
        {gridLevels.map((lvl) => (
          <polygon
            key={`g${lvl}`}
            points={toStr(Array.from({ length: n }, (_, i) => pt(i, lvl)))}
            stroke="#ccc"
            strokeWidth={0.5}
            fill="none"
          />
        ))}
        {Array.from({ length: n }, (_, i) => {
          const [ex, ey] = pt(i, 5);
          return <line key={`a${i}`} x1={cx} y1={cy} x2={ex} y2={ey} stroke="#ddd" strokeWidth={0.5} />;
        })}
        {gridLevels.map((lvl) => {
          const [, y] = pt(0, lvl);
          return (
            <text key={`gl${lvl}`} x={cx + 4} y={y + 3} fill={TEXT_LIGHT} fontSize={7}>
              {lvl}
            </text>
          );
        })}
        <polygon points={toStr(thresholdPoints)} fill="none" stroke={BORDEAUX} strokeWidth={1} strokeDasharray="4,3" />
        <polygon points={toStr(dataPoints)} fill={BORDEAUX} fillOpacity={0.25} stroke={BORDEAUX} strokeWidth={1.5} />
        {dataPoints.map(([x, y], i) => (
          <circle key={`d${i}`} cx={x} cy={y} r={3} fill={BORDEAUX} />
        ))}
        {radar.map((item, i) => {
          const a = start + i * step;
          const ld = radius + 24;
          const lx = cx + ld * Math.cos(a);
          const ly = cy + ld * Math.sin(a);
          const cos = Math.cos(a);
          const anchor = cos > 0.3 ? "start" : cos < -0.3 ? "end" : "middle";
          return (
            <g key={`l${i}`}>
              <text x={lx} y={ly} textAnchor={anchor} fill={TEXT_DARK} fontSize={8} fontWeight={700}>
                {item.area}
              </text>
              <text x={lx} y={ly + 12} textAnchor={anchor} fill={BORDEAUX} fontSize={8} fontWeight={700}>
                {fmtBR(item.nota)}
              </text>
            </g>
          );
        })}
        <line x1={w - 116} y1={h + 6} x2={w - 100} y2={h + 6} stroke={BORDEAUX} strokeWidth={1} strokeDasharray="3,2" />
        <text x={w - 96} y={h + 9} fill={TEXT_LIGHT} fontSize={7}>
          Nível Estruturado ({fmtBR(threshold, 1)})
        </text>
        <line x1={w - 116} y1={h + 18} x2={w - 100} y2={h + 18} stroke={BORDEAUX} strokeWidth={1.5} />
        <text x={w - 96} y={h + 21} fill={TEXT_LIGHT} fontSize={7}>
          Maturidade Atual
        </text>
      </svg>
    </div>
  );
}

function GroupedBarChart({
  data,
}: {
  data: Array<{ area: string; maturidade: number; gap: number }>;
}) {
  const w = 520;
  const h = 180;
  const ml = 50;
  const mt = 24;
  const mb = 32;
  const mr = 20;
  const chartW = w - ml - mr;
  const chartH = h - mt - mb;
  const maxVal = 4.5;
  const groupW = chartW / data.length;
  const barW = groupW * 0.3;
  const barGap = groupW * 0.08;

  return (
    <div className="flex flex-col items-center mb-4">
      <p className="text-xs font-bold text-[#1a1a1a] text-center mb-1 font-sora">
        Maturidade Atual vs. GAP de Melhoria por Área
      </p>
      <svg width="100%" viewBox={`0 0 ${w} ${h}`} className="max-w-[520px]">
        {[0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4].map((v) => {
          const y = mt + chartH - (v / maxVal) * chartH;
          return (
            <g key={`y${v}`}>
              <line x1={ml} y1={y} x2={w - mr} y2={y} stroke="#e8e8e8" strokeWidth={0.5} />
              <text x={ml - 6} y={y + 3} textAnchor="end" fill={TEXT_LIGHT} fontSize={7}>
                {v.toFixed(1)}
              </text>
            </g>
          );
        })}
        {data.map((item, i) => {
          const gx = ml + i * groupW + groupW * 0.15;
          const baseline = mt + chartH;
          const mH = (item.maturidade / maxVal) * chartH;
          const gH = (item.gap / maxVal) * chartH;
          return (
            <g key={`b${i}`}>
              <rect x={gx} y={baseline - mH} width={barW} height={mH} fill={BORDEAUX} rx={1} />
              <text x={gx + barW / 2} y={baseline - mH - 4} textAnchor="middle" fill={BORDEAUX} fontSize={8} fontWeight={700}>
                {fmtBR(item.maturidade)}
              </text>
              <rect x={gx + barW + barGap} y={baseline - gH} width={barW} height={gH} fill={GREY} rx={1} />
              <text x={gx + barW + barGap + barW / 2} y={baseline - gH - 4} textAnchor="middle" fill={GREY} fontSize={8} fontWeight={700}>
                {fmtBR(item.gap)}
              </text>
              <text x={gx + barW + barGap / 2} y={baseline + 14} textAnchor="middle" fill={TEXT_DARK} fontSize={7}>
                {item.area}
              </text>
            </g>
          );
        })}
        <rect x={w - 140} y={4} width={10} height={8} fill={BORDEAUX} rx={1} />
        <text x={w - 126} y={11} fill={TEXT_DARK} fontSize={7}>Maturidade Atual</text>
        <rect x={w - 140} y={16} width={10} height={8} fill={GREY} rx={1} />
        <text x={w - 126} y={23} fill={TEXT_DARK} fontSize={7}>GAP de Melhoria</text>
      </svg>
    </div>
  );
}

function RiskBarChart({ pontos }: { pontos: Array<{ titulo: string; risco: number }> }) {
  const w = 560;
  const barH = 20;
  const gap = 6;
  const ml = 200;
  const chartW = w - ml - 60;
  const barsH = pontos.length * (barH + gap);
  const axisY = 16 + barsH + 4;
  const h = axisY + 14;
  const threshold = 7;
  const maxR = 10;
  const riskColor = (r: number) => (r >= 8 ? BORDEAUX : GREY);

  return (
    <div className="flex flex-col items-center mb-4">
      <p className="text-xs font-bold text-[#1a1a1a] text-center mb-1 font-sora">
        Nível de Risco dos Pontos Críticos (0-10)
      </p>
      <svg width="100%" viewBox={`0 0 ${w} ${h}`} className="max-w-[560px]">
        {(() => {
          const x = ml + (threshold / maxR) * chartW;
          return (
            <g>
              <line x1={x} y1={0} x2={x} y2={axisY - 4} stroke={TEXT_LIGHT} strokeWidth={0.5} strokeDasharray="3,2" />
              <text x={x + 4} y={12} fill={TEXT_LIGHT} fontSize={7}>Limiar ({threshold})</text>
            </g>
          );
        })()}
        {pontos.map((p, i) => {
          const y = 16 + i * (barH + gap);
          const bw = (p.risco / maxR) * chartW;
          return (
            <g key={`r${i}`}>
              <text x={ml - 8} y={y + barH / 2 + 4} textAnchor="end" fill={TEXT_DARK} fontSize={8}>
                {p.titulo}
              </text>
              <rect x={ml} y={y} width={bw} height={barH} fill={riskColor(p.risco)} rx={2} />
              <text x={ml + bw + 6} y={y + barH / 2 + 4} fill={TEXT_DARK} fontSize={8} fontWeight={700}>
                {fmtBR(p.risco, 1)}
              </text>
            </g>
          );
        })}
        {[0, 2, 4, 6, 8, 10].map((v) => {
          const x = ml + (v / maxR) * chartW;
          return (
            <text key={`x${v}`} x={x} y={axisY + 8} textAnchor="middle" fill={TEXT_LIGHT} fontSize={7}>
              {v}
            </text>
          );
        })}
      </svg>
    </div>
  );
}

function RankingBars({ items }: { items: Array<{ area: string; indice: number }> }) {
  const w = 520;
  const barH = 34;
  const gap = 12;
  const ml = 140;
  const mr = 10;
  const chartW = w - ml - mr;
  const maxVal = Math.max(...items.map((p) => p.indice), 1);
  const h = items.length * (barH + gap) + 4;

  return (
    <div className="mb-4">
      <svg width="100%" viewBox={`0 0 ${w} ${h}`} className="max-w-[520px] mx-auto block">
        {items.map((item, i) => {
          const y = i * (barH + gap);
          const bw = Math.max((item.indice / maxVal) * chartW, 30);
          const color = RANKING_COLORS[i] || RANKING_COLORS[4];
          return (
            <g key={`rb${i}`}>
              <text x={ml - 10} y={y + barH / 2 + 4} textAnchor="end" fill={TEXT_DARK} fontSize={10}>
                {item.area}
              </text>
              <rect x={ml} y={y} width={chartW} height={barH} fill="#e8e8e8" rx={2} />
              <rect x={ml} y={y} width={bw} height={barH} fill={color} rx={2} />
              <text x={ml + bw - 8} y={y + barH / 2 + 4} textAnchor="end" fill={WHITE} fontSize={10} fontWeight={700}>
                {fmtBR(item.indice)}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function GanttChart({
  fases,
}: {
  fases: Array<{ fase: number; nome: string; periodo: string; foco: string }>;
}) {
  const parseMonths = (periodo: string): [number, number] => {
    const nums = periodo.match(/\d+/g);
    if (nums && nums.length >= 2) return [parseInt(nums[0]), parseInt(nums[nums.length - 1])];
    if (nums && nums.length === 1) return [parseInt(nums[0]), parseInt(nums[0])];
    return [1, 1];
  };
  const w = 560;
  const barH = 22;
  const rowGap = 8;
  const ml = 140;
  const mr = 30;
  const chartW = w - ml - mr;
  const totalM = Math.max(9, ...fases.map((f) => parseMonths(f.periodo)[1]));
  const rows = [...fases].reverse();
  const h = rows.length * (barH + rowGap) + 36;

  return (
    <div className="flex flex-col items-center mb-4">
      <p className="text-xs font-bold text-[#1a1a1a] text-center mb-1 font-sora">
        Cronograma de Implementação
      </p>
      <svg width="100%" viewBox={`0 0 ${w} ${h}`} className="max-w-[560px]">
        {Array.from({ length: totalM + 1 }, (_, m) => {
          const x = ml + (m / totalM) * chartW;
          return (
            <g key={`m${m}`}>
              <line x1={x} y1={0} x2={x} y2={h - 20} stroke="#e8e8e8" strokeWidth={0.5} strokeDasharray="2,2" />
              <text x={x} y={h - 6} textAnchor="middle" fill={TEXT_LIGHT} fontSize={7}>
                M{m}
              </text>
            </g>
          );
        })}
        {rows.map((fase, i) => {
          const [startM, endM] = parseMonths(fase.periodo);
          const y = 6 + i * (barH + rowGap);
          const x = ml + (startM / totalM) * chartW;
          const bw = Math.max(((endM - startM + 1) / totalM) * chartW, 20);
          const color = GANTT_COLORS[(fases.length - 1 - i) % GANTT_COLORS.length];
          return (
            <g key={`f${fase.fase}`}>
              <text x={ml - 8} y={y + barH / 2 + 4} textAnchor="end" fill={TEXT_DARK} fontSize={8}>
                {fase.nome}
              </text>
              <rect x={x} y={y} width={bw} height={barH} fill={color} rx={2} />
              <text x={x + bw / 2} y={y + barH / 2 + 4} textAnchor="middle" fill={WHITE} fontSize={7} fontWeight={700}>
                Mês {startM}–{endM}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

// ── Main Component ───────────────────────────────────────────────

interface AiReportRendererProps {
  report: AiInsightsReport;
}

export function AiReportRenderer({ report }: AiReportRendererProps) {
  const r = normalizeInsight360Report(report.report);
  const parsedDate = new Date(r.capa.data);
  const year = isNaN(parsedDate.getTime()) ? new Date().getFullYear() : parsedDate.getFullYear();

  return (
    <div className="space-y-8 font-sora">
      {/* ═══ 1. CAPA (split layout matching PDF page 1) ═══ */}
      <motion.section
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="flex rounded-xl overflow-hidden border border-[#e0e0e0] shadow-xl"
      >
        <div className="hidden md:flex md:w-[35%] bg-[#93000E] p-8 md:p-10 flex-col justify-between min-h-[320px]">
          <div />
          <div>
            <h1 className="text-white font-bold text-2xl md:text-3xl leading-tight font-sora">
              Diagnóstico{"\n"}Estratégico{"\n"}{year}
            </h1>
          </div>
          <img src={brlLogo} alt="" className="w-[100px] opacity-80" />
        </div>
        <div className="flex-1 bg-[#f5f5f5] p-8 md:p-12 flex flex-col justify-center">
          {/* Mobile title */}
          <div className="md:hidden bg-[#93000E] -mx-8 -mt-8 mb-6 px-6 py-4">
            <h1 className="text-white font-bold text-xl font-sora">
              Diagnóstico Estratégico {year}
            </h1>
          </div>
          <img src={vanguardLogo} alt="Vanguard" className="w-36 md:w-48 mb-6" />
          <h2 className="text-[#93000E] font-bold text-3xl md:text-[44px] leading-tight mb-4 font-sora">
            {r.capa.empresa}
          </h2>
          <div className="border-l-[3px] border-[#686868] pl-4 mb-6">
            <p className="text-[#555555] text-sm md:text-base leading-relaxed">
              {r.capa.subtitulo}
            </p>
          </div>
          <div className="space-y-2 mt-4">
            <div className="flex items-center gap-2">
              <div className="w-1.5 h-1.5 bg-[#686868] rounded-full" />
              <span className="text-xs text-[#555555]">Consultoria {r.capa.marca}</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-1.5 h-1.5 bg-[#686868] rounded-full" />
              <span className="text-xs text-[#555555]">
                {isNaN(parsedDate.getTime())
                  ? r.capa.data
                  : parsedDate.toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" })}
              </span>
            </div>
          </div>
        </div>
      </motion.section>

      {/* ═══ 2. PERFIL DA EMPRESA ═══ */}
      <SlideSection sidebarTitle={"Perfil da\nEmpresa"} pageTitle={`Quem é a ${r.capa.empresa}?`} delay={0.05}>
        <p className="text-sm text-[#555555] leading-relaxed mb-5" style={{ textAlign: "justify" }}>
          {r.perfil_empresa.descricao}
        </p>

        <div className="grid grid-cols-2 md:grid-cols-3 gap-x-8 gap-y-4 mb-5">
          {([
            ["Proprietário", r.perfil_empresa.proprietario],
            ["Faturamento Médio", r.perfil_empresa.faturamento_medio],
            ["Segmento", r.perfil_empresa.segmento],
            ["Momento Estratégico", r.perfil_empresa.momento_estrategico],
            ["Localização", r.perfil_empresa.localizacao],
          ] as const).map(([label, value]) => (
            <div key={label} className="border-l-2 border-[#686868] pl-3 py-2">
              <p className="text-[10px] font-bold text-[#888888] uppercase tracking-wide mb-1">{label}</p>
              <p className="text-sm font-medium text-[#1a1a1a]">{value || "Não informado"}</p>
            </div>
          ))}
          <div className="border-l-2 border-[#686868] pl-3 py-2">
            <p className="text-[10px] font-bold text-[#888888] uppercase tracking-wide mb-1">Classificação Geral</p>
            <p className="text-sm font-bold text-[#93000E]">{r.perfil_empresa.classificacao_geral}</p>
          </div>
        </div>

        <div className="border-l-[3px] border-[#93000E] bg-[#f2e0e2] p-4 rounded-sm">
          <p className="text-sm italic text-[#555555] leading-relaxed" style={{ textAlign: "justify" }}>
            &ldquo;{r.perfil_empresa.citacao}&rdquo;
          </p>
        </div>
      </SlideSection>

      {/* ═══ 3. RESUMO EXECUTIVO ═══ */}
      <SlideSection sidebarTitle={"Resumo\nExecutivo"} pageTitle={r.resumo_executivo.titulo} delay={0.1}>
        <p className="text-sm text-[#555555] leading-relaxed mb-5" style={{ textAlign: "justify" }}>
          {r.resumo_executivo.descricao}
        </p>

        <div className="space-y-5 mb-6">
          {r.resumo_executivo.pontos_chave.map((ponto, i) => (
            <div key={i} className="flex items-start gap-4">
              <span className="text-3xl font-bold text-[#686868]/40 tabular-nums w-10 text-center shrink-0 leading-none pt-1 font-sora">
                {i + 1}
              </span>
              <p className="text-sm text-[#555555] leading-relaxed pt-2" style={{ textAlign: "justify" }}>
                {ponto}
              </p>
            </div>
          ))}
        </div>

        {/* Nota Média bar (matching PDF layout: label left, big number right) */}
        <div className="border-l-4 border-[#93000E] bg-[#f2e0e2] p-5 flex items-center justify-between gap-4">
          <div className="flex items-baseline gap-2">
            <span className="text-sm font-bold text-[#93000E] uppercase tracking-wide font-sora">
              Nota Média Geral
            </span>
            <span className="text-xs text-[#888888]">(Escala 0 a 5)</span>
          </div>
          <span className="text-4xl font-bold text-[#93000E] tabular-nums font-sora">
            {fmtBR(r.resumo_executivo.nota_media_geral)}
          </span>
        </div>
      </SlideSection>

      {/* ═══ 4. PRIORIZAÇÃO MATEMÁTICA ═══ */}
      <SlideSection
        sidebarTitle={"Priorização\nMatemática"}
        pageTitle={r.priorizacao_matematica.titulo || "Onde Investir Primeiro? A Matemática Responde"}
        delay={0.15}
      >
        {/* Formula box */}
        <div className="border-l-[3px] border-[#93000E] bg-[#f2e0e2] px-4 py-3 mb-5">
          <p className="text-sm text-[#555555]">
            <span className="font-bold text-[#686868]">Fórmula: </span>
            Índice de Prioridade = (5 – Nota Atual) × Peso Estratégico
          </p>
        </div>

        {/* Table */}
        <div className="overflow-x-auto mb-5">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b-2 border-[#93000E]">
                {["Área Funcional", "Maturidade", "Status", "Peso", "GAP", "Índice", "Ranking"].map((h, i) => (
                  <th key={h} className={`text-xs font-bold text-[#93000E] uppercase tracking-wide pb-2 pr-2 ${i >= 1 ? "text-center" : ""}`}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {r.priorizacao_matematica.tabela.map((linha, i) => {
                const sc = STATUS_COLORS[linha.status] || STATUS_COLORS.alerta;
                return (
                  <tr key={i} className="border-b border-[#e0e0e0]">
                    <td className="py-3 pr-2 text-sm text-[#1a1a1a]">{linha.area}</td>
                    <td className="py-3 text-sm text-center tabular-nums text-[#1a1a1a]">{fmtBR(linha.maturidade)}</td>
                    <td className="py-3 text-center">
                      <span
                        className="text-[10px] font-bold px-2.5 py-1 rounded-full"
                        style={{ backgroundColor: sc.bg, color: sc.text }}
                      >
                        {STATUS_LABELS[linha.status] || linha.status}
                      </span>
                    </td>
                    <td className="py-3 text-sm text-center tabular-nums text-[#1a1a1a]">{linha.peso}</td>
                    <td className="py-3 text-sm text-center tabular-nums text-[#1a1a1a]">{fmtBR(linha.gap)}</td>
                    <td className="py-3 text-sm text-center tabular-nums font-bold text-[#93000E]">{fmtBR(linha.indice)}</td>
                    <td className="py-3 text-sm text-center tabular-nums font-bold text-[#1a1a1a]">#{linha.ranking}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Foco Estratégico bar */}
        <div className="bg-[#93000E] p-5 rounded-sm flex flex-col gap-1.5">
          <span className="text-xs font-bold text-white/80 uppercase tracking-wide font-sora">
            Foco Estratégico Anual
          </span>
          <span className="text-lg md:text-xl font-bold text-white font-sora leading-snug break-words">
            {r.priorizacao_matematica.foco_estrategico} ({fmtBR(r.priorizacao_matematica.foco_estrategico_indice)})
          </span>
        </div>
      </SlideSection>

      {/* ═══ 5. RANKING DE URGÊNCIA ═══ */}
      <SlideSection
        sidebarTitle={"Ranking de\nUrgência"}
        pageTitle={r.ranking_urgencia.titulo || "Ranking de Urgência de Intervenção"}
        delay={0.2}
      >
        <p className="text-sm text-[#555555] leading-relaxed mb-5" style={{ textAlign: "justify" }}>
          {r.ranking_urgencia.descricao}
        </p>
        <RankingBars items={r.ranking_urgencia.ranking} />
        <div className="border-l-[3px] border-[#93000E] bg-[#f2e0e2] p-4 rounded-sm mt-4">
          <p className="text-[10px] font-bold text-[#686868] uppercase tracking-wide mb-1">Insight Estratégico</p>
          <p className="text-sm text-[#555555] leading-relaxed" style={{ textAlign: "justify" }}>
            &ldquo;{r.ranking_urgencia.insight_estrategico}&rdquo;
          </p>
        </div>
      </SlideSection>

      {/* ═══ 6. VISÃO 360° (two-column: text left, radar right) ═══ */}
      <SlideSection sidebarTitle={"Visão\n360°"} pageTitle={r.visao_360.titulo} delay={0.25}>
        <div className="flex flex-col md:flex-row gap-6">
          {/* Left column */}
          <div className="flex-1 space-y-4">
            <div className="border-l-[3px] border-[#686868] bg-white p-4">
              <p className="text-[10px] font-bold text-[#686868] uppercase tracking-wide mb-2">Diagnóstico Geral</p>
              <p className="text-sm text-[#555555] leading-relaxed" style={{ textAlign: "justify" }}>
                {r.visao_360.diagnostico_geral}
              </p>
            </div>

            <div className="border-l-[3px] border-[#686868] bg-white p-4">
              <p className="text-[10px] font-bold text-[#686868] uppercase tracking-wide mb-2">Maior GAP</p>
              <p className="text-base font-bold text-[#1a1a1a]">
                {r.visao_360.maior_gap.area} ({fmtBR(r.visao_360.maior_gap.nota)})
              </p>
              <p className="text-xs text-[#555555] mt-1">{r.visao_360.maior_gap.descricao}</p>
            </div>

            <div className="border-t border-[#e0e0e0] pt-4 flex gap-8">
              <div>
                <p className="text-[10px] text-[#888888] uppercase tracking-wide">Média Geral</p>
                <p className="text-3xl font-bold text-[#93000E] tabular-nums font-sora">{fmtBR(r.visao_360.media_geral)}</p>
              </div>
              <div>
                <p className="text-[10px] text-[#888888] uppercase tracking-wide">Meta Mínima</p>
                <p className="text-3xl font-bold text-[#93000E] tabular-nums font-sora">{fmtBR(r.visao_360.meta_minima)}</p>
              </div>
            </div>
          </div>

          {/* Right column: SVG Radar */}
          <div className="md:w-[340px] shrink-0">
            <RadarChart radar={r.visao_360.radar} threshold={r.visao_360.meta_minima} />
          </div>
        </div>
      </SlideSection>

      {/* ═══ 7. ANÁLISE DE GAP ═══ */}
      <SlideSection sidebarTitle={"Análise\nde GAP"} pageTitle={r.analise_gap.titulo} delay={0.3}>
        <GroupedBarChart
          data={r.analise_gap.tabela.map((l) => ({ area: l.area, maturidade: l.maturidade, gap: l.gap }))}
        />

        <div className="overflow-x-auto mt-2">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b-2 border-[#93000E]">
                <th className="text-xs font-bold text-[#93000E] uppercase tracking-wide pb-2 pr-2">Área</th>
                <th className="text-xs font-bold text-[#93000E] uppercase tracking-wide pb-2 text-center">Maturidade</th>
                <th className="text-xs font-bold text-[#93000E] uppercase tracking-wide pb-2 text-center">GAP</th>
                <th className="text-xs font-bold text-[#93000E] uppercase tracking-wide pb-2">Observação</th>
              </tr>
            </thead>
            <tbody>
              {r.analise_gap.tabela.map((linha, i) => (
                <tr key={i} className="border-b border-[#e0e0e0]">
                  <td className="py-2 pr-2 text-sm font-bold text-[#93000E]">{linha.area}</td>
                  <td className="py-2 text-sm text-center tabular-nums text-[#1a1a1a]">{fmtBR(linha.maturidade)}</td>
                  <td className="py-2 text-sm text-center tabular-nums font-bold text-[#1a1a1a]">{fmtBR(linha.gap)}</td>
                  <td className="py-2 text-xs text-[#555555]">{linha.observacao}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SlideSection>

      {/* ═══ 8. PONTOS CRÍTICOS ═══ */}
      <SlideSection sidebarTitle={"Pontos\nCríticos"} pageTitle={r.pontos_criticos.titulo} delay={0.35}>
        <RiskBarChart pontos={r.pontos_criticos.pontos.map((p) => ({ titulo: p.titulo, risco: p.risco }))} />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-2">
          {r.pontos_criticos.pontos.map((ponto, i) => {
            const isHigh = ponto.risco >= 8;
            const color = isHigh ? BORDEAUX : GREY;
            return (
              <div key={i} className="border-l-[3px] bg-white p-3" style={{ borderLeftColor: color }}>
                <p className="text-sm font-bold text-[#93000E] mb-1">
                  {i + 1}. {ponto.titulo}
                </p>
                <p className="text-xs text-[#555555] leading-relaxed mb-1" style={{ textAlign: "justify" }}>
                  {ponto.descricao}
                </p>
                <p className="text-xs font-bold text-[#888888]">
                  RISCO: {fmtBR(ponto.risco, 1)}/10 ({ponto.nivel})
                </p>
              </div>
            );
          })}
        </div>
      </SlideSection>

      {/* ═══ 9. CONTRADIÇÕES ESTRUTURAIS (three columns) ═══ */}
      <SlideSection
        sidebarTitle={"Contradições\nEstruturais"}
        pageTitle={r.contradicoes.titulo || "Contradições que Travam o Crescimento"}
        delay={0.4}
      >
        <div className="flex flex-col md:flex-row gap-4">
          {r.contradicoes.internas.length > 0 && (
            <div className="flex-1">
              <p className="text-[10px] font-bold text-[#686868] uppercase tracking-wide mb-3">
                Contradições Internas
              </p>
              <div className="space-y-3">
                {r.contradicoes.internas.map((c, i) => (
                  <div key={i} className="bg-white border-l-[3px] border-l-[#686868] p-3">
                    <p className="text-sm font-bold text-[#93000E] mb-1">{c.area}</p>
                    <p className="text-xs text-[#555555] leading-relaxed" style={{ textAlign: "justify" }}>{c.evidencia}</p>
                    <p className="text-[11px] text-[#888888] mt-1" style={{ textAlign: "justify" }}>{c.interpretacao}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {r.contradicoes.cruzadas.length > 0 && (
            <div className="flex-1">
              <p className="text-[10px] font-bold text-[#686868] uppercase tracking-wide mb-3">
                Contradições Cruzadas
              </p>
              <div className="space-y-3">
                {r.contradicoes.cruzadas.map((c, i) => (
                  <div key={i} className="bg-white border-l-[3px] border-l-[#93000E] p-3">
                    <p className="text-sm font-bold text-[#93000E] mb-1">{c.area_a} × {c.area_b}</p>
                    <p className="text-xs text-[#555555] leading-relaxed" style={{ textAlign: "justify" }}>{c.evidencia}</p>
                    <p className="text-[11px] text-[#93000E] mt-1">Risco: {c.risco}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {r.contradicoes.percepcao_inflada.length > 0 && (
            <div className="flex-1">
              <p className="text-[10px] font-bold text-[#686868] uppercase tracking-wide mb-3">
                Percepção Inflada
              </p>
              <div className="space-y-3">
                {r.contradicoes.percepcao_inflada.map((c, i) => (
                  <div key={i} className="bg-[#f2f2f2] border-l-[3px] border-l-[#686868] p-3">
                    <p className="text-sm font-bold text-[#93000E] mb-1">{c.area}</p>
                    <p className="text-xs text-[#555555] leading-relaxed" style={{ textAlign: "justify" }}>{c.pontos_criticos}</p>
                    <p className="text-[11px] text-[#888888] mt-1">Impacto: {c.impacto}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </SlideSection>

      {/* ═══ 10. DIAGNÓSTICO COMPLETO ═══ */}
      <SlideSection
        sidebarTitle={"Diagnóstico\nCompleto"}
        pageTitle={r.diagnostico_completo.titulo || "Diagnóstico Completo: Risco → Causa → Solução"}
        delay={0.45}
      >
        <div className="overflow-x-auto mb-4">
          <table className="w-full border-collapse">
            <thead>
              <tr className="bg-[#93000E]">
                {["Ponto Crítico", "Risco Principal", "Causa Raiz", "Solução Imediata"].map((h) => (
                  <th key={h} className="text-xs font-bold text-white uppercase tracking-wide py-3 px-3 text-left">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {r.diagnostico_completo.tabela.map((linha, i) => (
                <tr key={i} className={`border-b border-[#e0e0e0] ${i % 2 === 0 ? "bg-white" : "bg-[#f5f5f5]"}`}>
                  <td className="py-3 px-3 text-sm font-bold text-[#93000E]">{linha.ponto_critico}</td>
                  <td className="py-3 px-3 text-sm text-[#555555]">{linha.risco_principal}</td>
                  <td className="py-3 px-3 text-sm text-[#555555]">{linha.causa_raiz}</td>
                  <td className="py-3 px-3 text-sm font-bold text-[#686868]">{linha.solucao_imediata}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="border-l-[3px] border-[#686868] bg-[#f2f2f2] p-4 rounded-sm">
          <p className="text-xs font-bold text-[#93000E] uppercase tracking-wide mb-1">Ação Imediata (30 Dias)</p>
          <p className="text-sm text-[#1a1a1a] leading-relaxed" style={{ textAlign: "justify" }}>
            {r.diagnostico_completo.acao_imediata_30_dias}
          </p>
        </div>
      </SlideSection>

      {/* ═══ 11. OBJETIVOS ANUAIS ═══ */}
      <SlideSection sidebarTitle={`Objetivos\n${year}`} delay={0.5}>
        {/* Objective with bordeaux left border */}
        <div className="border-l-[3px] border-[#93000E] pl-4 mb-5">
          <p className="text-lg md:text-xl font-semibold text-[#93000E] leading-snug font-sora">
            Objetivo Anual: {r.objetivos_anuais.titulo || r.objetivos_anuais.objetivo_anual}
          </p>
        </div>

        {/* Key Results table */}
        <p className="text-[10px] font-bold text-[#686868] uppercase tracking-wide mb-2">
          Key Results (Resultados Chave)
        </p>
        <div className="overflow-x-auto mb-5">
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b-2 border-[#686868]">
                <th className="text-xs font-bold text-[#686868] uppercase pb-2 w-12">ID</th>
                <th className="text-xs font-bold text-[#686868] uppercase pb-2 text-left">Resultado Chave</th>
                <th className="text-xs font-bold text-[#686868] uppercase pb-2 text-left">Meta</th>
                <th className="text-xs font-bold text-[#686868] uppercase pb-2 text-left">Prazo</th>
              </tr>
            </thead>
            <tbody>
              {r.objetivos_anuais.key_results.map((kr) => (
                <tr key={kr.id} className="border-b border-[#e0e0e0]">
                  <td className="py-2 text-sm font-bold text-[#1a1a1a] text-center">{kr.id}</td>
                  <td className="py-2 text-sm text-[#1a1a1a]">{kr.descricao}</td>
                  <td className="py-2 text-sm font-bold text-[#1a1a1a]">{kr.meta}</td>
                  <td className="py-2 text-xs text-[#555555]">{kr.prazo}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* KPIs */}
        <p className="text-[10px] font-bold text-[#686868] uppercase tracking-wide mb-3">
          KPIs de Acompanhamento Mensal
        </p>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {r.objetivos_anuais.kpis.map((kpi, i) => (
            <div key={i} className="border-t-[3px] border-t-[#93000E] bg-white p-3">
              <p className="text-[10px] text-[#888888] mb-1">{kpi.nome}</p>
              <p className="text-lg font-bold text-[#93000E] font-sora">{kpi.meta}</p>
            </div>
          ))}
        </div>
      </SlideSection>

      {/* ═══ 12. CRONOGRAMA ═══ */}
      <SlideSection
        sidebarTitle={"Cronograma\nde\nImplementação"}
        pageTitle={r.cronograma.titulo || "Plano de Ação em Ondas Sequenciais"}
        delay={0.55}
      >
        <GanttChart fases={r.cronograma.fases} />

        <div className="overflow-x-auto mt-2">
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b-2 border-[#93000E]">
                <th className="text-xs font-bold text-[#93000E] uppercase tracking-wide pb-2 text-left">Fase</th>
                <th className="text-xs font-bold text-[#93000E] uppercase tracking-wide pb-2 text-left">Período</th>
                <th className="text-xs font-bold text-[#93000E] uppercase tracking-wide pb-2 text-left">Foco Principal</th>
              </tr>
            </thead>
            <tbody>
              {r.cronograma.fases.map((fase) => (
                <tr key={fase.fase} className="border-b border-[#e0e0e0]">
                  <td className="py-2 text-sm font-bold text-[#1a1a1a]">{fase.fase}. {fase.nome}</td>
                  <td className="py-2 text-xs text-[#1a1a1a] font-mono">{fase.periodo}</td>
                  <td className="py-2 text-xs text-[#555555]">{fase.foco}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SlideSection>

      {/* ═══ 13. CONCLUSÃO ═══ */}
      <SlideSection sidebarTitle={"Conclusão e\nDiretrizes"} pageTitle={r.conclusao.titulo} delay={0.6}>
        <p className="text-sm text-[#555555] leading-relaxed mb-5" style={{ textAlign: "justify" }}>
          {r.conclusao.descricao}
        </p>

        <div className="space-y-5 mb-6">
          {r.conclusao.diretrizes.map((diretriz, i) => (
            <div key={i} className="flex items-start gap-4">
              <span className="text-3xl font-bold text-[#686868]/40 tabular-nums w-8 text-center shrink-0 leading-none pt-1 font-sora">
                {i + 1}
              </span>
              <div className="flex-1 pt-1">
                <p className="text-sm font-bold text-[#93000E] mb-1">{diretriz.titulo}</p>
                <p className="text-xs text-[#555555] leading-relaxed" style={{ textAlign: "justify" }}>
                  {diretriz.descricao}
                </p>
              </div>
            </div>
          ))}
        </div>

        <div className="bg-[#f2e0e2] border-l-[3px] border-[#686868] p-4 rounded-sm">
          <p className="text-[10px] font-bold text-[#686868] uppercase tracking-wide mb-1">Resultado Esperado</p>
          <p className="text-sm font-bold text-[#1a1a1a] leading-relaxed">
            {r.conclusao.resultado_esperado}
          </p>
        </div>
      </SlideSection>

    </div>
  );
}
