import { useEffect, useMemo, useRef, useState } from "react";
import { Pendulo } from "./fisica";
import { Agulha, Agulhas, Alvos, BolaDeNatal, ESTILO_SVG, PEGAVEL, Pt, gerarAgulhas, quad, semente, usePendulos } from "./comum";
import { Bengalas, Gorro, NeveNoTopo } from "./EnfeitesCard";

const PINHA_LINHAS = [0.5, 0.74, 0.94, 1, 0.9, 0.7, 0.42];
const PINHA_ESCAMA = "M0 -5.5 C 4.6 -5, 6.2 0.8, 0 6.8 C -6.2 0.8, -4.6 -5, 0 -5.5 Z";

const PINHA_ESCAMAS = (() => {
  const rnd = semente(31);
  const lista: Array<{ x: number; y: number; s: number; rot: number }> = [];
  PINHA_LINHAS.forEach((w, i) => {
    const n = Math.round(2 + 4 * w);
    const passo = 6.6;
    const desloc = i % 2 === 0 ? 0 : passo / 2;
    for (let k = 0; k < n; k++) {
      const x = (k - (n - 1) / 2) * passo + desloc * (n % 2 === 0 ? 0 : 1) * 0.5;
      lista.push({ x: x * w + (rnd() - 0.5) * 1.2, y: -17 + i * 5.6, s: 0.72 + 0.4 * w + (rnd() - 0.5) * 0.08, rot: (rnd() - 0.5) * 14 });
    }
  });
  return lista;
})();

export function Pinha({ cx, cy, escala = 1 }: { cx: number; cy: number; escala?: number }) {
  return (
    <g transform={`translate(${cx} ${cy}) scale(${escala})`}>
      <rect x={-1.6} y={-24} width={3.2} height={8} rx={1.4} fill="url(#natal-pinha-haste)" />
      <ellipse cx={0} cy={-4} rx={9} ry={19} fill="#2a150a" />
      {PINHA_ESCAMAS.map((e, i) => (
        <g key={i} transform={`translate(${e.x} ${e.y}) rotate(${e.rot}) scale(${e.s})`}>
          <path d={PINHA_ESCAMA} fill="url(#natal-pinha-escama)" stroke="#24120a" strokeWidth={0.45} strokeLinejoin="round" />
          <path d="M -2.2 2.4 Q 0 4.6 2.2 2.4" fill="none" stroke="rgba(255,235,210,0.5)" strokeWidth={0.7} strokeLinecap="round" />
        </g>
      ))}
      <ellipse cx={-3} cy={-10} rx={4} ry={9} fill="rgba(255,255,255,0.12)" filter="url(#natal-suave)" />
    </g>
  );
}

export function DefsPinha() {
  return (
    <>
      <linearGradient id="natal-pinha-escama" x1="0" y1="0" x2="0.2" y2="1">
        <stop offset="0" stopColor="#2f1a0c" />
        <stop offset="0.45" stopColor="#6d4222" />
        <stop offset="0.85" stopColor="#a8784a" />
        <stop offset="1" stopColor="#d9b080" />
      </linearGradient>
      <linearGradient id="natal-pinha-haste" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stopColor="#3a2412" />
        <stop offset="0.5" stopColor="#6b4426" />
        <stop offset="1" stopColor="#2b190b" />
      </linearGradient>
      <filter id="natal-suave" x="-50%" y="-50%" width="200%" height="200%">
        <feGaussianBlur stdDeviation="2" />
      </filter>
    </>
  );
}

function Baga({ cx, cy, r = 3, grad = "guirl-baga" }: { cx: number; cy: number; r?: number; grad?: string }) {
  return (
    <g>
      <circle cx={cx} cy={cy} r={r} fill={`url(#${grad})`} stroke="#4a0008" strokeWidth={0.35} />
      <circle cx={cx - r * 0.3} cy={cy - r * 0.35} r={r * 0.26} fill="rgba(255,255,255,0.9)" />
    </g>
  );
}

const GUIRL_OX = 48;
const GUIRL_OY = 76;
const GUIRL_SAG = 22;

interface Segmento {
  a: Pt;
  c: Pt;
  b: Pt;
}

interface Pendurado {
  nome: string;
  tipo: "bola" | "pinha";
  pivo: Pt;
  fio: number;
  r: number;
  periodo: number;
}

function comprimento(s: Segmento) {
  return Math.hypot(s.c[0] - s.a[0], s.c[1] - s.a[1]) + Math.hypot(s.b[0] - s.c[0], s.b[1] - s.c[1]);
}

function geometriaGuirlanda(W: number, H: number) {
  const rnd = semente(Math.round(W * 3 + H) + 11);
  const x0 = GUIRL_OX;
  const x1 = GUIRL_OX + W;
  const y0 = GUIRL_OY + 2;
  const yLado = GUIRL_OY + H * 0.46;
  const xm = (x0 + x1) / 2;
  const arcos: Segmento[] = [
    { a: [x0, y0], c: [(x0 + xm) / 2, y0 + GUIRL_SAG * 2], b: [xm, y0] },
    { a: [xm, y0], c: [(xm + x1) / 2, y0 + GUIRL_SAG * 2], b: [x1, y0] },
  ];
  const lados: Segmento[] = [
    { a: [x0 + 1, y0 - 2], c: [x0 - 15, (y0 + yLado) / 2], b: [x0 + 1, yLado] },
    { a: [x1 - 1, y0 - 2], c: [x1 + 15, (y0 + yLado) / 2], b: [x1 - 1, yLado] },
  ];
  const agulhasDe = (s: Segmento) =>
    gerarAgulhas(rnd, s.a, s.c, s.b, { passo: 3.6 / comprimento(s), compMin: 8, compMax: 15, afina: 0, abertura: [24, 92], densidade: 2 });
  const arcosAg = arcos.map(agulhasDe);
  const ladosAg = lados.map(agulhasDe);
  const gelo = [...arcosAg, ...ladosAg]
    .flatMap((c) => c.luz)
    .filter(() => rnd() < 0.22)
    .map((n: Agulha) => ({ x: n.x2, y: n.y2, r: 0.55 + rnd() * 0.8 }));
  const bagas: Pt[] = [];
  for (const s of [...arcos, ...lados]) {
    for (let k = 0; k < 4; k++) {
      const p = quad(s.a, s.c, s.b, 0.1 + rnd() * 0.8);
      bagas.push([p[0] + (rnd() - 0.5) * 8, p[1] + (rnd() - 0.5) * 8]);
    }
  }
  const pendurados: Pendurado[] = [
    { nome: "bola-t1", tipo: "bola", pivo: quad(arcos[0].a, arcos[0].c, arcos[0].b, 0.5), fio: 8, r: 9, periodo: 1.25 },
    { nome: "bola-t2", tipo: "bola", pivo: quad(arcos[1].a, arcos[1].c, arcos[1].b, 0.5), fio: 8, r: 9, periodo: 1.32 },
    { nome: "pinha-t1", tipo: "pinha", pivo: quad(arcos[0].a, arcos[0].c, arcos[0].b, 0.16), fio: 7, r: 0.8, periodo: 1.08 },
    { nome: "pinha-t2", tipo: "pinha", pivo: quad(arcos[1].a, arcos[1].c, arcos[1].b, 0.84), fio: 7, r: 0.8, periodo: 1.12 },
    { nome: "bola-e", tipo: "bola", pivo: lados[0].b, fio: 5, r: 11, periodo: 1.4 },
    { nome: "bola-d", tipo: "bola", pivo: lados[1].b, fio: 5, r: 11, periodo: 1.46 },
    { nome: "pinha-m", tipo: "pinha", pivo: [xm, y0], fio: 4, r: 0.62, periodo: 1.0 },
  ];
  const pinhasFixas: Array<{ p: Pt; rot: number; s: number }> = [
    { p: [x0 + 4, y0 + 6], rot: -38, s: 0.7 },
    { p: [x1 - 4, y0 + 6], rot: 38, s: 0.7 },
  ];
  return { y0, arcos, lados, arcosAg, ladosAg, gelo, bagas, pendurados, pinhasFixas };
}

function GuirlandaSvg({ W, H }: { W: number; H: number }) {
  const ref = useRef<SVGSVGElement>(null);
  const geo = useMemo(() => geometriaGuirlanda(W, H), [W, H]);
  const alvos = useRef<Alvos>(
    (() => {
      const a: Alvos = {};
      geo.arcos.forEach((_, i) => {
        a[`arco-${i}`] = {
          pendulo: new Pendulo({ periodo: 1.6, zeta: 0.12, idleAmp: 1.1, idlePeriodos: [4.2 + i * 0.7, 6.9], fase: i * 2.3, limite: 12 }),
          ganho: 0.3,
          eixo: "y",
          transformar: (v) => `translate(0 ${geo.y0}) scale(1 ${(1 + v / (GUIRL_SAG * 1.6)).toFixed(4)}) translate(0 ${-geo.y0})`,
        };
      });
      geo.pendurados.forEach((p, i) => {
        a[p.nome] = {
          pendulo: new Pendulo({ periodo: p.periodo, zeta: 0.075, idleAmp: 2.1, idlePeriodos: [3.2 + i * 0.37, 5.1 + i * 0.29], fase: i * 1.4, limite: 60 }),
          ganho: 1.3,
          pivo: p.pivo,
        };
      });
      return a;
    })(),
  ).current;
  const eventos = usePendulos(ref, alvos);
  const vw = W + GUIRL_OX * 2;
  const vh = H + GUIRL_OY + 40;

  return (
    <svg
      ref={ref}
      aria-hidden
      viewBox={`0 0 ${vw} ${vh}`}
      width={vw}
      height={vh}
      className="absolute z-20"
      style={{ ...ESTILO_SVG, left: -GUIRL_OX, top: -GUIRL_OY }}
      {...eventos}
    >
      <defs>
        <DefsPinha />
        <radialGradient id="guirl-baga" cx="0.35" cy="0.3" r="0.8">
          <stop offset="0" stopColor="#ff8a80" />
          <stop offset="0.5" stopColor="#d81b26" />
          <stop offset="1" stopColor="#6a0310" />
        </radialGradient>
        <filter id="guirl-sombra" x="-10%" y="-20%" width="120%" height="140%">
          <feDropShadow dx="3" dy="6" stdDeviation="3.5" floodColor="#000" floodOpacity="0.45" />
        </filter>
        <filter id="guirl-sombra-item" x="-60%" y="-50%" width="220%" height="220%">
          <feDropShadow dx="2.5" dy="5" stdDeviation="2.6" floodColor="#000" floodOpacity="0.45" />
        </filter>
      </defs>

      <g filter="url(#guirl-sombra)">
        {geo.lados.map((s, i) => (
          <g key={`l${i}`}>
            <path d={`M${s.a[0]} ${s.a[1]} Q${s.c[0]} ${s.c[1]} ${s.b[0]} ${s.b[1]}`} fill="none" stroke="#2b1a0e" strokeWidth={3} strokeLinecap="round" />
            <Agulhas lista={geo.ladosAg[i].sombra} />
            <Agulhas lista={geo.ladosAg[i].meio} />
            <Agulhas lista={geo.ladosAg[i].luz} />
          </g>
        ))}
        {geo.arcos.map((s, i) => (
          <g key={`a${i}`} data-alvo={`arco-${i}`} style={PEGAVEL}>
            <path d={`M${s.a[0]} ${s.a[1]} Q${s.c[0]} ${s.c[1]} ${s.b[0]} ${s.b[1]}`} fill="none" stroke="#2b1a0e" strokeWidth={3} strokeLinecap="round" />
            <Agulhas lista={geo.arcosAg[i].sombra} />
            <Agulhas lista={geo.arcosAg[i].meio} />
            <Agulhas lista={geo.arcosAg[i].luz} />
          </g>
        ))}
        <g fill="#fff">
          {geo.gelo.map((g, i) => (
            <circle key={i} cx={g.x} cy={g.y} r={g.r} />
          ))}
        </g>
        {geo.bagas.map(([x, y], i) => (
          <Baga key={i} cx={x} cy={y} r={2.6 + (i % 3) * 0.4} />
        ))}
        {geo.pinhasFixas.map((p, i) => (
          <g key={i} transform={`rotate(${p.rot} ${p.p[0]} ${p.p[1]})`}>
            <Pinha cx={p.p[0]} cy={p.p[1] + 14} escala={p.s} />
          </g>
        ))}
      </g>

      {geo.pendurados.map((p) => {
        const [px, py] = p.pivo;
        if (p.tipo === "pinha") {
          const topo = py + p.fio;
          return (
            <g key={p.nome} data-alvo={p.nome} style={PEGAVEL} filter="url(#guirl-sombra-item)">
              <line x1={px} y1={py} x2={px} y2={topo + 2} stroke="#caa14a" strokeWidth={1.1} />
              <Pinha cx={px} cy={topo + 24 * p.r} escala={p.r} />
            </g>
          );
        }
        const cy = py + p.fio + p.r * 1.62 + p.r;
        return (
          <g key={p.nome} data-alvo={p.nome} style={PEGAVEL} filter="url(#guirl-sombra-item)">
            <line x1={px} y1={py} x2={px} y2={cy - p.r - p.r * 0.6} stroke="#caa14a" strokeWidth={1.1} />
            <BolaDeNatal cx={px} cy={cy} r={p.r} idBase={`guirl-${p.nome}`} cor="vermelha" />
          </g>
        );
      })}
    </svg>
  );
}

function Guirlanda() {
  const ref = useRef<HTMLDivElement>(null);
  const [medidas, setMedidas] = useState<{ W: number; H: number } | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const medir = () => {
      const W = Math.round(el.clientWidth / 4) * 4;
      const H = Math.round(el.clientHeight / 4) * 4;
      setMedidas((m) => (m && m.W === W && m.H === H ? m : { W, H }));
    };
    medir();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={ref} aria-hidden className="pointer-events-none absolute inset-0 z-20">
      {medidas && medidas.W > 0 && <GuirlandaSvg key={`${medidas.W}-${medidas.H}`} W={medidas.W} H={medidas.H} />}
    </div>
  );
}

const BONECO_PIVO: Pt = [80, 208];
const CACHECOL_PIVO: Pt = [97, 97];
const CARTOLA_PIVO: Pt = [80, 58];

const BRILHOS_NEVE = (() => {
  const rnd = semente(2026);
  return Array.from({ length: 26 }, () => {
    const ang = rnd() * Math.PI * 2;
    const qual = rnd();
    const [cx, cy, r] = qual < 0.45 ? [80, 170, 34] : qual < 0.8 ? [80, 118, 25] : [80, 74, 18];
    const d = Math.sqrt(rnd()) * r * 0.9;
    return { x: cx + Math.cos(ang) * d, y: cy + Math.sin(ang) * d, r: 0.4 + rnd() * 0.7, o: 0.35 + rnd() * 0.5 };
  });
})();

function BolaDeNeve({ cx, cy, r }: { cx: number; cy: number; r: number }) {
  return (
    <g>
      <g filter="url(#boneco-textura)">
        <circle cx={cx} cy={cy} r={r} fill="url(#boneco-neve)" />
      </g>
      <ellipse cx={cx + r * 0.3} cy={cy + r * 0.45} rx={r * 0.62} ry={r * 0.38} fill="rgba(110,135,175,0.28)" filter="url(#boneco-suave)" />
      <ellipse cx={cx - r * 0.32} cy={cy - r * 0.38} rx={r * 0.34} ry={r * 0.22} fill="rgba(255,255,255,0.85)" filter="url(#boneco-suave)" transform={`rotate(-28 ${cx - r * 0.32} ${cy - r * 0.38})`} />
      <circle cx={cx} cy={cy} r={r} fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth={0.8} />
    </g>
  );
}

function Carvao({ cx, cy, r }: { cx: number; cy: number; r: number }) {
  return (
    <g>
      <circle cx={cx} cy={cy} r={r} fill="url(#boneco-carvao)" />
      <circle cx={cx - r * 0.3} cy={cy - r * 0.35} r={r * 0.3} fill="rgba(255,255,255,0.75)" />
    </g>
  );
}

export function BonecoDeNeve({ className }: { className?: string }) {
  const ref = useRef<SVGSVGElement>(null);
  const alvos = useRef<Alvos>({
    boneco: { pendulo: new Pendulo({ periodo: 2.9, zeta: 0.12, idleAmp: 0.45, idlePeriodos: [5.4, 8.3], fase: 1.3, limite: 5 }), ganho: 0.22, pivo: BONECO_PIVO },
    cachecol: { pendulo: new Pendulo({ periodo: 1.15, zeta: 0.08, idleAmp: 3.2, idlePeriodos: [2.7, 4.6], fase: 0.4, limite: 34 }), ganho: 1.3, pivo: CACHECOL_PIVO },
    cartola: { pendulo: new Pendulo({ periodo: 2.2, zeta: 0.11, idleAmp: 0.6, idlePeriodos: [4.4, 6.8], fase: 2.6, limite: 6 }), ganho: 0.3, pivo: CARTOLA_PIVO },
  }).current;
  const eventos = usePendulos(ref, alvos, { cachecol: "boneco", cartola: "boneco" });

  return (
    <svg
      ref={ref}
      aria-hidden
      viewBox="0 0 160 220"
      width={150}
      height={206}
      className={className ?? "absolute z-20 left-[-70px] bottom-[-26px] origin-bottom-left scale-[0.8] max-sm:left-[-40px] max-sm:scale-[0.62]"}
      style={ESTILO_SVG}
      {...eventos}
    >
      <defs>
        <radialGradient id="boneco-neve" cx="0.36" cy="0.3" r="0.82">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.5" stopColor="#f3f7fb" />
          <stop offset="0.82" stopColor="#cfdbe9" />
          <stop offset="1" stopColor="#9fb3cc" />
        </radialGradient>
        <radialGradient id="boneco-baga" cx="0.35" cy="0.3" r="0.8">
          <stop offset="0" stopColor="#ff8a80" />
          <stop offset="0.5" stopColor="#d81b26" />
          <stop offset="1" stopColor="#6a0310" />
        </radialGradient>
        <radialGradient id="boneco-carvao" cx="0.35" cy="0.3" r="0.8">
          <stop offset="0" stopColor="#6a6a6a" />
          <stop offset="0.5" stopColor="#262626" />
          <stop offset="1" stopColor="#050505" />
        </radialGradient>
        <linearGradient id="boneco-cenoura" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffc27a" />
          <stop offset="0.45" stopColor="#f0821c" />
          <stop offset="1" stopColor="#a84a06" />
        </linearGradient>
        <linearGradient id="boneco-cachecol" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ff6b6b" />
          <stop offset="0.45" stopColor="#d4141f" />
          <stop offset="1" stopColor="#7c0410" />
        </linearGradient>
        <linearGradient id="boneco-cartola" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#101010" />
          <stop offset="0.35" stopColor="#3a3a3a" />
          <stop offset="0.55" stopColor="#262626" />
          <stop offset="1" stopColor="#050505" />
        </linearGradient>
        <linearGradient id="boneco-faixa" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#7a0410" />
          <stop offset="0.4" stopColor="#e3242f" />
          <stop offset="1" stopColor="#8a0512" />
        </linearGradient>
        <linearGradient id="boneco-galho" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#6b4426" />
          <stop offset="1" stopColor="#3a2412" />
        </linearGradient>
        <linearGradient id="boneco-folha" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#5cc46f" />
          <stop offset="0.5" stopColor="#1f8a3e" />
          <stop offset="1" stopColor="#0b4a22" />
        </linearGradient>
        <filter id="boneco-textura" x="-20%" y="-20%" width="140%" height="140%">
          <feTurbulence type="fractalNoise" baseFrequency="0.55" numOctaves="2" seed="12" result="r" />
          <feDisplacementMap in="SourceGraphic" in2="r" scale="2.2" xChannelSelector="R" yChannelSelector="G" />
        </filter>
        <filter id="boneco-suave" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="2.4" />
        </filter>
        <filter id="boneco-sombra" x="-30%" y="-20%" width="160%" height="140%">
          <feDropShadow dx="4" dy="7" stdDeviation="4.5" floodColor="#000" floodOpacity="0.42" />
        </filter>
        <filter id="boneco-la" x="-20%" y="-20%" width="140%" height="140%">
          <feTurbulence type="fractalNoise" baseFrequency="0.4" numOctaves="2" seed="3" result="r" />
          <feDisplacementMap in="SourceGraphic" in2="r" scale="1.6" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </defs>

      <ellipse cx={80} cy={206} rx={52} ry={8} fill="rgba(0,0,0,0.35)" filter="url(#boneco-suave)" />
      <ellipse cx={80} cy={203} rx={50} ry={7} fill="url(#boneco-neve)" />

      <g data-alvo="boneco" style={PEGAVEL} filter="url(#boneco-sombra)">
        <BolaDeNeve cx={80} cy={170} r={36} />
        <g stroke="url(#boneco-galho)" strokeWidth={2.8} strokeLinecap="round" fill="none">
          <path d="M 56 114 C 46 106, 36 100, 26 92" />
          <path d="M 38 101 L 33 91" />
          <path d="M 36 100 L 25 101" />
          <path d="M 104 114 C 114 106, 124 102, 134 96" />
          <path d="M 122 103 L 128 93" />
          <path d="M 124 102 L 135 105" />
        </g>
        <BolaDeNeve cx={80} cy={118} r={27} />
        <Carvao cx={80} cy={108} r={2.7} />
        <Carvao cx={80} cy={120} r={2.9} />
        <Carvao cx={80} cy={132} r={2.6} />

        <g data-alvo="cachecol" style={PEGAVEL}>
          <g filter="url(#boneco-la)">
            <path d="M 90 94 L 106 95 C 112 112, 116 124, 118 140 L 100 143 C 98 126, 94 110, 90 94 Z" fill="url(#boneco-cachecol)" stroke="#5a0208" strokeWidth={0.6} strokeLinejoin="round" />
          </g>
          <g stroke="rgba(255,255,255,0.55)" strokeWidth={1.2} strokeLinecap="round">
            <path d="M 94 104 L 110 102" />
            <path d="M 97 118 L 113 116" />
            <path d="M 99 131 L 116 129" />
          </g>
          <g stroke="#9c0a16" strokeWidth={1.6} strokeLinecap="round">
            {[101, 104.5, 108, 111.5, 115].map((x, i) => (
              <line key={i} x1={x - 0.6} y1={141 + i * 0.4} x2={x - 1.4} y2={150 + (i % 2) * 2} />
            ))}
          </g>
        </g>
        <g filter="url(#boneco-la)">
          <path d="M 57 90 C 66 100, 94 101, 103 89 L 106 98 C 95 110, 66 111, 54 99 Z" fill="url(#boneco-cachecol)" stroke="#5a0208" strokeWidth={0.6} strokeLinejoin="round" />
        </g>
        <path d="M 60 95 C 70 103, 90 104, 101 94" fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth={1.2} strokeLinecap="round" />
        <path d="M 58 99 C 70 108, 90 109, 103 98" fill="none" stroke="rgba(60,0,5,0.35)" strokeWidth={1.4} strokeLinecap="round" />

        <BolaDeNeve cx={80} cy={74} r={20} />
        <ellipse cx={69} cy={80} rx={4.5} ry={2.6} fill="rgba(255,120,120,0.3)" filter="url(#boneco-suave)" />
        <ellipse cx={92} cy={80} rx={4.5} ry={2.6} fill="rgba(255,120,120,0.3)" filter="url(#boneco-suave)" />
        <Carvao cx={73} cy={70} r={2.4} />
        <Carvao cx={87} cy={70} r={2.4} />
        {[[70, 82], [74, 85.5], [79, 87], [84, 85.5], [88, 82]].map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r={1.3} fill="url(#boneco-carvao)" />
        ))}
        <g transform="rotate(6 80 77)">
          <path d="M 80 74.5 L 112 80.5 L 80 81.5 Z" fill="url(#boneco-cenoura)" stroke="#8a3c04" strokeWidth={0.5} strokeLinejoin="round" />
          <g stroke="rgba(120,50,0,0.45)" strokeWidth={0.6}>
            <line x1={88} y1={76} x2={88} y2={81} />
            <line x1={95} y1={77.2} x2={95} y2={81} />
            <line x1={102} y1={78.5} x2={102} y2={80.8} />
          </g>
          <path d="M 82 75.5 L 104 79.5" fill="none" stroke="rgba(255,230,190,0.6)" strokeWidth={0.9} strokeLinecap="round" />
        </g>

        <g data-alvo="cartola" style={PEGAVEL}>
          <g transform="rotate(-7 80 58)">
            <path d="M 60 24 L 100 24 L 102 56 L 58 56 Z" fill="url(#boneco-cartola)" />
            <ellipse cx={80} cy={24} rx={20} ry={4} fill="#2e2e2e" />
            <path d="M 60 24 Q 80 30 100 24 L 100 25 Q 80 31 60 25 Z" fill="rgba(0,0,0,0.5)" />
            <rect x={58.6} y={46} width={42.8} height={7} fill="url(#boneco-faixa)" />
            <path d="M 59 49 L 101 49" stroke="rgba(255,255,255,0.3)" strokeWidth={0.8} />
            <ellipse cx={80} cy={57} rx={30} ry={5.5} fill="url(#boneco-cartola)" stroke="#000" strokeWidth={0.4} />
            <path d="M 52 56 Q 80 50 108 56" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth={1.2} />
            <path d="M 66 28 L 65 54" stroke="rgba(255,255,255,0.22)" strokeWidth={3} strokeLinecap="round" filter="url(#boneco-suave)" />
            <g transform="translate(93 47)">
              <path d="M 0 0 C -3 -6, -11 -7, -14 -2 L -11 -1 C -12 2, -13 4, -13 6 L -10 4 C -8 6, -4 7, 0 0 Z" fill="url(#boneco-folha)" stroke="#073a1a" strokeWidth={0.5} />
              <path d="M 1 1 C 4 -5, 11 -6, 14 -1 L 11 0 C 12 3, 13 5, 13 7 L 10 5 C 8 7, 4 8, 1 1 Z" fill="url(#boneco-folha)" stroke="#073a1a" strokeWidth={0.5} />
              <Baga cx={-1} cy={3} r={2.2} grad="boneco-baga" />
              <Baga cx={2.5} cy={4} r={2.2} grad="boneco-baga" />
              <Baga cx={1} cy={0} r={2} grad="boneco-baga" />
            </g>
          </g>
        </g>
        <g fill="#fff">
          {BRILHOS_NEVE.map((b, i) => (
            <circle key={i} cx={b.x} cy={b.y} r={b.r} opacity={b.o} />
          ))}
        </g>
      </g>
    </svg>
  );
}

interface CaixaProps {
  x: number;
  y: number;
  w: number;
  h: number;
  prof: number;
  id: string;
  papel: string;
  papelEscuro: string;
  fita: string;
  padrao: string;
  larguraFita: number;
}

function Caixa({ x, y, w, h, prof, id, papel, papelEscuro, fita, padrao, larguraFita }: CaixaProps) {
  const dx = prof * 0.9;
  const dy = prof * 0.55;
  const fx = x + w / 2 - larguraFita / 2;
  const fy = y + h * 0.52 - larguraFita / 2;
  return (
    <g>
      <defs>
        <linearGradient id={`${id}-frente`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={papel} />
          <stop offset="1" stopColor={papelEscuro} />
        </linearGradient>
        <linearGradient id={`${id}-lado`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor={papelEscuro} />
          <stop offset="1" stopColor="#000" stopOpacity={0.85} />
        </linearGradient>
        <linearGradient id={`${id}-topo`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity={0.55} />
          <stop offset="1" stopColor={papel} />
        </linearGradient>
        <linearGradient id={`${id}-fita`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor={fita} stopOpacity={0.75} />
          <stop offset="0.35" stopColor="#fff" stopOpacity={0.7} />
          <stop offset="0.5" stopColor={fita} />
          <stop offset="1" stopColor={fita} stopOpacity={0.6} />
        </linearGradient>
        <linearGradient id={`${id}-fita-h`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={fita} stopOpacity={0.75} />
          <stop offset="0.35" stopColor="#fff" stopOpacity={0.7} />
          <stop offset="0.5" stopColor={fita} />
          <stop offset="1" stopColor={fita} stopOpacity={0.6} />
        </linearGradient>
      </defs>
      <path d={`M${x + w} ${y} L${x + w + dx} ${y - dy} L${x + w + dx} ${y - dy + h} L${x + w} ${y + h} Z`} fill={`url(#${id}-lado)`} />
      <path d={`M${x} ${y} L${x + dx} ${y - dy} L${x + w + dx} ${y - dy} L${x + w} ${y} Z`} fill={`url(#${id}-topo)`} />
      <path d={`M${x} ${y} L${x + dx} ${y - dy} L${x + w + dx} ${y - dy} L${x + w} ${y} Z`} fill={`url(#${padrao})`} opacity={0.5} />
      <rect x={x} y={y} width={w} height={h} fill={`url(#${id}-frente)`} />
      <rect x={x} y={y} width={w} height={h} fill={`url(#${padrao})`} />
      <rect x={x} y={y} width={w} height={h} fill="none" stroke="rgba(0,0,0,0.35)" strokeWidth={0.6} />
      <rect x={fx} y={y} width={larguraFita} height={h} fill={`url(#${id}-fita)`} />
      <path d={`M${fx} ${y} L${fx + dx} ${y - dy} L${fx + dx + larguraFita} ${y - dy} L${fx + larguraFita} ${y} Z`} fill={`url(#${id}-fita)`} opacity={0.95} />
      <rect x={x} y={fy} width={w} height={larguraFita} fill={`url(#${id}-fita-h)`} />
      <path d={`M${x + w} ${fy} L${x + w + dx} ${fy - dy} L${x + w + dx} ${fy - dy + larguraFita} L${x + w} ${fy + larguraFita} Z`} fill={`url(#${id}-fita-h)`} opacity={0.7} />
      <rect x={x} y={y} width={w * 0.18} height={h} fill="rgba(255,255,255,0.14)" />
      <rect x={x} y={y + h - 4} width={w} height={4} fill="rgba(0,0,0,0.22)" />
    </g>
  );
}

function Laco({ cx, cy, cor, escuro, id, escala = 1 }: { cx: number; cy: number; cor: string; escuro: string; id: string; escala?: number }) {
  return (
    <g transform={`translate(${cx} ${cy}) scale(${escala})`}>
      <defs>
        <radialGradient id={`${id}-laco`} cx="0.4" cy="0.35" r="0.8">
          <stop offset="0" stopColor="#fff" stopOpacity={0.75} />
          <stop offset="0.3" stopColor={cor} />
          <stop offset="1" stopColor={escuro} />
        </radialGradient>
      </defs>
      <path d="M 0 0 C -10 -24, -36 -22, -30 -4 C -26 6, -10 6, 0 0 Z" fill={`url(#${id}-laco)`} stroke={escuro} strokeWidth={0.6} />
      <path d="M 0 0 C 10 -24, 36 -22, 30 -4 C 26 6, 10 6, 0 0 Z" fill={`url(#${id}-laco)`} stroke={escuro} strokeWidth={0.6} />
      <path d="M -4 -2 C -12 -14, -24 -14, -26 -6" fill="none" stroke="rgba(0,0,0,0.3)" strokeWidth={2.2} strokeLinecap="round" />
      <path d="M 4 -2 C 12 -14, 24 -14, 26 -6" fill="none" stroke="rgba(0,0,0,0.3)" strokeWidth={2.2} strokeLinecap="round" />
      <path d="M -8 -8 C -14 -14, -22 -14, -24 -9" fill="none" stroke="rgba(255,255,255,0.6)" strokeWidth={1.6} strokeLinecap="round" />
      <path d="M 8 -8 C 14 -14, 22 -14, 24 -9" fill="none" stroke="rgba(255,255,255,0.6)" strokeWidth={1.6} strokeLinecap="round" />
      <ellipse cx={0} cy={0} rx={5} ry={4.2} fill={`url(#${id}-laco)`} stroke={escuro} strokeWidth={0.6} />
      <ellipse cx={-1.5} cy={-1.5} rx={1.6} ry={1} fill="rgba(255,255,255,0.8)" />
    </g>
  );
}

const PRESENTES_ETIQUETA_PIVO: Pt = [122, 92];
const PRESENTES_CAUDA_A: Pt = [60, 70];
const PRESENTES_CAUDA_B: Pt = [136, 56];

const CINTILOS = (() => {
  const rnd = semente(1212);
  return Array.from({ length: 9 }, () => ({ x: 20 + rnd() * 170, y: 40 + rnd() * 100, s: 1.2 + rnd() * 1.6, dur: 1.8 + rnd() * 2.2, atraso: rnd() * 3 }));
})();

export function Presentes({ className }: { className?: string }) {
  const ref = useRef<SVGSVGElement>(null);
  const alvos = useRef<Alvos>({
    pilha: { pendulo: new Pendulo({ periodo: 3.4, zeta: 0.14, idleAmp: 0.18, idlePeriodos: [6.1, 9.2], fase: 0.9, limite: 2.5 }), ganho: 0.12, pivo: [120, 150] },
    etiqueta: { pendulo: new Pendulo({ periodo: 1.0, zeta: 0.07, idleAmp: 3.4, idlePeriodos: [2.6, 4.3], fase: 1.8, limite: 48 }), ganho: 1.4, pivo: PRESENTES_ETIQUETA_PIVO },
    caudaA: { pendulo: new Pendulo({ periodo: 1.25, zeta: 0.09, idleAmp: 2.6, idlePeriodos: [3.0, 4.9], fase: 0.2, limite: 26 }), ganho: 1.0, pivo: PRESENTES_CAUDA_A },
    caudaB: { pendulo: new Pendulo({ periodo: 1.15, zeta: 0.09, idleAmp: 2.9, idlePeriodos: [2.8, 4.4], fase: 2.4, limite: 26 }), ganho: 1.0, pivo: PRESENTES_CAUDA_B },
  }).current;
  const eventos = usePendulos(ref, alvos, { etiqueta: "pilha", caudaA: "pilha", caudaB: "pilha" });

  return (
    <svg
      ref={ref}
      aria-hidden
      viewBox="0 0 200 160"
      width={190}
      height={152}
      className={className ?? "absolute z-20 right-[-60px] bottom-[-72px] origin-bottom-right scale-[0.8] max-sm:right-[-30px] max-sm:bottom-[-60px] max-sm:scale-[0.7]"}
      style={ESTILO_SVG}
      {...eventos}
    >
      <defs>
        <pattern id="pres-bolinhas" width="12" height="12" patternUnits="userSpaceOnUse">
          <circle cx="3" cy="3" r="1.7" fill="rgba(255,225,150,0.75)" />
          <circle cx="9" cy="9" r="1.7" fill="rgba(255,225,150,0.75)" />
        </pattern>
        <pattern id="pres-listras" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(90)">
          <rect width="10" height="10" fill="rgba(0,0,0,0)" />
          <rect width="4" height="10" fill="rgba(255,255,255,0.28)" />
        </pattern>
        <pattern id="pres-flocos" width="14" height="14" patternUnits="userSpaceOnUse">
          <path d="M7 2 L7 12 M2 7 L12 7 M3.5 3.5 L10.5 10.5 M10.5 3.5 L3.5 10.5" stroke="rgba(255,255,255,0.5)" strokeWidth="0.8" />
        </pattern>
        <radialGradient id="pres-neve" cx="0.4" cy="0.3" r="0.8">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.7" stopColor="#e4ecf5" />
          <stop offset="1" stopColor="#b7c7da" />
        </radialGradient>
        <linearGradient id="pres-etiqueta" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff9e8" />
          <stop offset="1" stopColor="#e8d6a8" />
        </linearGradient>
        <filter id="pres-sombra" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="4" dy="7" stdDeviation="4.5" floodColor="#000" floodOpacity="0.42" />
        </filter>
        <filter id="pres-suave" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="2.4" />
        </filter>
        <filter id="pres-brilho" x="-100%" y="-100%" width="300%" height="300%">
          <feGaussianBlur stdDeviation="1.2" />
        </filter>
        <style>{`
          @keyframes natal-cintila { 0%, 100% { opacity: 0; transform: scale(0.4) } 50% { opacity: 1; transform: scale(1) } }
          .natal-cintilo { animation: natal-cintila var(--dur) ease-in-out var(--atraso) infinite; transform-box: fill-box; transform-origin: center; }
          @media (prefers-reduced-motion: reduce) { .natal-cintilo { animation: none; opacity: 0.7 } }
        `}</style>
      </defs>

      <ellipse cx={110} cy={150} rx={78} ry={9} fill="rgba(0,0,0,0.35)" filter="url(#pres-suave)" />
      <ellipse cx={110} cy={147} rx={76} ry={8} fill="url(#pres-neve)" />

      <g data-alvo="pilha" style={PEGAVEL} filter="url(#pres-sombra)">
        <Caixa x={28} y={88} w={76} h={58} prof={22} id="pres-a" papel="#e8313a" papelEscuro="#8d0a14" fita="#f4c94d" padrao="pres-bolinhas" larguraFita={11} />
        <g data-alvo="caudaA" style={PEGAVEL}>
          <path d={`M${PRESENTES_CAUDA_A[0]} ${PRESENTES_CAUDA_A[1]} C 46 80, 40 92, 44 104 L 50 102 C 48 92, 54 82, ${PRESENTES_CAUDA_A[0] + 4} ${PRESENTES_CAUDA_A[1] + 4} Z`} fill="#f4c94d" stroke="#8a6414" strokeWidth={0.5} />
        </g>
        <Laco cx={66} cy={72} cor="#f7df8c" escuro="#8a6414" id="pres-laco-a" escala={0.95} />

        <Caixa x={112} y={98} w={56} h={48} prof={18} id="pres-b" papel="#1d7a3c" papelEscuro="#083a19" fita="#e8313a" padrao="pres-flocos" larguraFita={9} />
        <g data-alvo="etiqueta" style={PEGAVEL}>
          <line x1={PRESENTES_ETIQUETA_PIVO[0]} y1={PRESENTES_ETIQUETA_PIVO[1]} x2={PRESENTES_ETIQUETA_PIVO[0] - 6} y2={PRESENTES_ETIQUETA_PIVO[1] + 14} stroke="#caa14a" strokeWidth={0.9} />
          <g transform={`translate(${PRESENTES_ETIQUETA_PIVO[0] - 6} ${PRESENTES_ETIQUETA_PIVO[1] + 14}) rotate(-12)`}>
            <path d="M 0 0 L 14 0 L 14 10 L 0 10 L -4 5 Z" fill="url(#pres-etiqueta)" stroke="#b89a5a" strokeWidth={0.5} strokeLinejoin="round" />
            <circle cx={-1} cy={5} r={1} fill="#8a6414" />
            <line x1={3} y1={4} x2={11} y2={4} stroke="#b03030" strokeWidth={1} strokeLinecap="round" />
            <line x1={3} y1={7} x2={9} y2={7} stroke="#b03030" strokeWidth={1} strokeLinecap="round" />
          </g>
        </g>
        <Laco cx={140} cy={85} cor="#ff6b6b" escuro="#7c0410" id="pres-laco-b" escala={0.8} />

        <Caixa x={126} y={56} w={40} h={34} prof={14} id="pres-c" papel="#f7f9fc" papelEscuro="#b9c6d8" fita="#1d7a3c" padrao="pres-listras" larguraFita={7} />
        <g data-alvo="caudaB" style={PEGAVEL}>
          <path d={`M${PRESENTES_CAUDA_B[0]} ${PRESENTES_CAUDA_B[1]} C 128 62, 124 70, 126 80 L 131 79 C 130 70, 134 64, ${PRESENTES_CAUDA_B[0] + 4} ${PRESENTES_CAUDA_B[1] + 3} Z`} fill="#1d7a3c" stroke="#083a19" strokeWidth={0.5} />
        </g>
        <Laco cx={146} cy={46} cor="#3fae5a" escuro="#083a19" id="pres-laco-c" escala={0.65} />
      </g>

      <g fill="#fff">
        {CINTILOS.map((c, i) => (
          <g key={i} className="natal-cintilo" style={{ ["--dur" as string]: `${c.dur}s`, ["--atraso" as string]: `${c.atraso}s` } as React.CSSProperties}>
            <path d={`M${c.x} ${c.y - c.s * 2.4} L${c.x + c.s * 0.6} ${c.y - c.s * 0.6} L${c.x + c.s * 2.4} ${c.y} L${c.x + c.s * 0.6} ${c.y + c.s * 0.6} L${c.x} ${c.y + c.s * 2.4} L${c.x - c.s * 0.6} ${c.y + c.s * 0.6} L${c.x - c.s * 2.4} ${c.y} L${c.x - c.s * 0.6} ${c.y - c.s * 0.6} Z`} />
            <circle cx={c.x} cy={c.y} r={c.s * 1.4} opacity={0.6} filter="url(#pres-brilho)" />
          </g>
        ))}
      </g>
    </svg>
  );
}

export function EnfeitesProduto({ slug }: { slug: string }) {
  return (
    <>
      <NeveNoTopo />
      {slug === "vanguard" && <Guirlanda />}
      {slug === "maestro" && (
        <>
          <Gorro className="absolute z-20 right-[-28px] top-[-98px] origin-top-right scale-[0.56] max-sm:right-[-18px] max-sm:top-[-92px] max-sm:scale-[0.5]" />
          <BonecoDeNeve />
        </>
      )}
      {slug === "core" && (
        <>
          <Bengalas className="absolute z-20 left-[-70px] bottom-[-56px] origin-bottom-left scale-[0.66] max-sm:left-[-40px] max-sm:bottom-[-50px] max-sm:scale-[0.55]" />
          <Presentes />
        </>
      )}
    </>
  );
}
