import { useMemo, useRef } from "react";
import { Pendulo } from "./fisica";
import { Alvos, BolaDeNatal, ESTILO_SVG, PEGAVEL, Pt, VERDES, VERDES_LUZ, VERDES_SOMBRA, quad, quadTangente, semente, usePendulos } from "./comum";

const OX = 110;
const OY = 90;
const ALT = 360;
const BOLA_FIO = 14;
const BOLA_RAIO = 17;
const LUZ: Pt = [-0.45, -0.89];
const VERDES_BRILHO = ["#a9ecb4", "#c6f5cc", "#8fe09c"];
const VOLTAS = [38, 25, 12];

interface Cerda {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  cor: string;
  w: number;
}

type Segmento = { a: Pt; c: Pt; b: Pt };

function comprimento(s: Segmento) {
  return Math.hypot(s.c[0] - s.a[0], s.c[1] - s.a[1]) + Math.hypot(s.b[0] - s.c[0], s.b[1] - s.c[1]);
}

function escolher<T>(rnd: () => number, lista: readonly T[]) {
  return lista[Math.floor(rnd() * lista.length)];
}

function cerdas(rnd: () => number, s: Segmento) {
  const fundo: Cerda[] = [];
  const frente: Cerda[] = [];
  const brilhos: Array<{ x: number; y: number; r: number }> = [];
  const passo = 2.1 / comprimento(s);
  for (let t = 0; t <= 1; t += passo) {
    const [x, y] = quad(s.a, s.c, s.b, t);
    const [tx, ty] = quadTangente(s.a, s.c, s.b, t);
    for (let k = 0; k < 7; k++) {
      const lado = rnd() < 0.5 ? -1 : 1;
      const ang = lado * (Math.PI / 2) + (rnd() - 0.5) * 2.1;
      const dx = tx * Math.cos(ang) - ty * Math.sin(ang);
      const dy = tx * Math.sin(ang) + ty * Math.cos(ang);
      const comp = 8 + rnd() * 10;
      const jx = (rnd() - 0.5) * 3;
      const jy = (rnd() - 0.5) * 3;
      const iluminacao = 0.5 + 0.5 * (dx * LUZ[0] + dy * LUZ[1]) + (rnd() - 0.5) * 0.35;
      if (k < 2) {
        fundo.push({ x1: x + jx, y1: y + jy, x2: x + jx + dx * comp * 1.25, y2: y + jy + dy * comp * 1.25, cor: escolher(rnd, VERDES_SOMBRA), w: 1.3 + rnd() * 0.8 });
        continue;
      }
      const cor =
        iluminacao < 0.32
          ? escolher(rnd, VERDES_SOMBRA)
          : iluminacao < 0.62
            ? escolher(rnd, VERDES)
            : iluminacao < 0.86
              ? escolher(rnd, VERDES_LUZ)
              : escolher(rnd, VERDES_BRILHO);
      frente.push({ x1: x + jx, y1: y + jy, x2: x + jx + dx * comp, y2: y + jy + dy * comp, cor, w: 0.75 + rnd() * 0.9 });
      if (iluminacao > 0.8 && rnd() < 0.18) brilhos.push({ x: x + jx + dx * comp, y: y + jy + dy * comp, r: 0.45 + rnd() * 0.75 });
    }
  }
  return { fundo, frente, brilhos };
}

type Pelos = ReturnType<typeof cerdas>;

interface Geometria {
  topo: Segmento;
  lado: Segmento;
  cauda: Segmento;
  diagonais: Segmento[];
  arcos: Segmento[];
  pelos: { topo: Pelos; lado: Pelos; cauda: Pelos; diagonais: Pelos[]; arcos: Pelos[] };
  larg: number;
}

function geometria(largura: number): Geometria {
  const rnd = semente(1224 + largura);
  const T = (d: number): Pt => [OX + d, OY - 1];
  const L = (d: number): Pt => [OX - 1, OY + d];
  const topo: Segmento = { a: [OX + largura, OY + 1], c: [OX + largura / 2 + 24, OY + 15], b: T(VOLTAS[0]) };
  const diagonais: Segmento[] = VOLTAS.map((d) => {
    const a = T(d);
    const b = L(d);
    return { a, c: [(a[0] + b[0]) / 2 - 5, (a[1] + b[1]) / 2 - 5], b };
  });
  const arcos: Segmento[] = VOLTAS.slice(0, -1).map((d, i) => ({ a: L(d), c: [OX - 22, OY - 22], b: T(VOLTAS[i + 1]) }));
  const lado: Segmento = { a: L(VOLTAS[VOLTAS.length - 1]), c: [OX - 12, OY + 92], b: [OX - 2, OY + 150] };
  const cauda: Segmento = { a: [OX + largura, OY + 1], c: [OX + largura + 32, OY - 72], b: [OX + largura + 70, OY + 34] };
  return {
    topo,
    lado,
    cauda,
    diagonais,
    arcos,
    pelos: {
      topo: cerdas(rnd, topo),
      lado: cerdas(rnd, lado),
      cauda: cerdas(rnd, cauda),
      diagonais: diagonais.map((s) => cerdas(rnd, s)),
      arcos: arcos.map((s) => cerdas(rnd, s)),
    },
    larg: OX + largura + 90,
  };
}

const caminho = (s: Segmento) => `M${s.a[0]} ${s.a[1]} Q${s.c[0]} ${s.c[1]} ${s.b[0]} ${s.b[1]}`;

function Trecho({ s, pelos, grad = "festao-nucleo-h" }: { s: Segmento; pelos: Pelos; grad?: string }) {
  const d = caminho(s);
  return (
    <g>
      <g strokeLinecap="round" opacity={0.85} filter="url(#festao-fundo)">
        {pelos.fundo.map((f, i) => (
          <line key={i} x1={f.x1} y1={f.y1} x2={f.x2} y2={f.y2} stroke={f.cor} strokeWidth={f.w} />
        ))}
      </g>
      <path d={d} fill="none" stroke="#03150a" strokeWidth={13} strokeLinecap="round" transform="translate(2 4)" opacity={0.75} filter="url(#festao-suave)" />
      <path d={d} fill="none" stroke={`url(#${grad})`} strokeWidth={14} strokeLinecap="round" filter="url(#festao-pelo)" />
      <path d={d} fill="none" stroke="rgba(200,255,210,0.38)" strokeWidth={4.5} strokeLinecap="round" transform="translate(-2 -3)" filter="url(#festao-suave)" />
      <g strokeLinecap="round">
        {pelos.frente.map((f, i) => (
          <line key={i} x1={f.x1} y1={f.y1} x2={f.x2} y2={f.y2} stroke={f.cor} strokeWidth={f.w} />
        ))}
      </g>
      <path d={d} fill="none" stroke="#f1d27a" strokeWidth={1.1} strokeLinecap="round" strokeDasharray="1.6 7.4" transform="translate(-1 -2)" opacity={0.85} />
      <g fill="#fff">
        {pelos.brilhos.map((b, i) => (
          <circle key={i} cx={b.x} cy={b.y} r={b.r} />
        ))}
      </g>
    </g>
  );
}

function DefsFestao({ larg }: { larg: number }) {
  return (
    <defs>
      <linearGradient id="festao-nucleo-h" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#4fbd68" />
        <stop offset="0.45" stopColor="#1d7039" />
        <stop offset="1" stopColor="#06230f" />
      </linearGradient>
      <linearGradient id="festao-nucleo-v" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stopColor="#4fbd68" />
        <stop offset="0.45" stopColor="#1d7039" />
        <stop offset="1" stopColor="#06230f" />
      </linearGradient>
      <linearGradient id="festao-nucleo-d" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#4fbd68" />
        <stop offset="0.5" stopColor="#1d7039" />
        <stop offset="1" stopColor="#06230f" />
      </linearGradient>
      <filter id="festao-pelo" x="-20%" y="-60%" width="140%" height="220%">
        <feTurbulence type="fractalNoise" baseFrequency="0.32" numOctaves="2" seed="8" result="r" />
        <feDisplacementMap in="SourceGraphic" in2="r" scale="6" xChannelSelector="R" yChannelSelector="G" />
      </filter>
      <filter id="festao-fundo" x="-20%" y="-40%" width="140%" height="180%">
        <feGaussianBlur stdDeviation="0.55" />
      </filter>
      <filter id="festao-suave" x="-20%" y="-60%" width="140%" height="220%">
        <feGaussianBlur stdDeviation="1.6" />
      </filter>
      <filter id="festao-sombra-contato" x="-30%" y="-60%" width="160%" height="260%">
        <feGaussianBlur stdDeviation="5" />
      </filter>
      <filter id="festao-sombra-bola" x="-50%" y="-50%" width="200%" height="200%">
        <feDropShadow dx="3" dy="6" stdDeviation="3" floodColor="#000" floodOpacity="0.45" />
      </filter>
      <clipPath id="festao-card">
        <rect x={OX} y={OY} width={larg} height={ALT} rx={24} />
      </clipPath>
    </defs>
  );
}

const POSICAO = { ...ESTILO_SVG, left: -OX, top: -OY } as React.CSSProperties;

export function FestaoCantoFundo({ largura = 182 }: { largura?: number }) {
  const geo = useMemo(() => geometria(largura), [largura]);
  return (
    <svg aria-hidden viewBox={`0 0 ${geo.larg} ${ALT}`} width={geo.larg} height={ALT} className="absolute z-0" style={POSICAO}>
      <DefsFestao larg={geo.larg} />
      <g opacity={0.95}>
        <Trecho s={geo.cauda} pelos={geo.pelos.cauda} />
        {geo.arcos.map((s, i) => (
          <Trecho key={i} s={s} pelos={geo.pelos.arcos[i]} grad="festao-nucleo-d" />
        ))}
      </g>
    </svg>
  );
}

export function FestaoCanto({ largura = 182 }: { largura?: number }) {
  const geo = useMemo(() => geometria(largura), [largura]);
  const ref = useRef<SVGSVGElement>(null);
  const alvos = useRef<Alvos>({
    topo: {
      pendulo: new Pendulo({ periodo: 1.9, zeta: 0.12, idleAmp: 0.9, idlePeriodos: [4.6, 7.1], fase: 0.6, limite: 10 }),
      ganho: 0.3,
      eixo: "y",
      transformar: (v) => `translate(0 ${OY}) scale(1 ${(1 + v / 60).toFixed(4)}) translate(0 ${-OY})`,
    },
    lado: { pendulo: new Pendulo({ periodo: 2.4, zeta: 0.1, idleAmp: 0.55, idlePeriodos: [5.3, 7.9], fase: 2.4, limite: 5 }), ganho: 0.28, pivo: geo.lado.a },
    bola: { pendulo: new Pendulo({ periodo: 1.3, zeta: 0.07, idleAmp: 2.6, idlePeriodos: [3.2, 5.0], fase: 1.9, limite: 70 }), ganho: 1.5, pivo: geo.lado.b },
  }).current;
  const eventos = usePendulos(ref, alvos, { bola: "lado" });

  const [bx, by] = geo.lado.b;
  const bolaY = by + BOLA_FIO + BOLA_RAIO * 1.62 + BOLA_RAIO;

  return (
    <svg ref={ref} aria-hidden viewBox={`0 0 ${geo.larg} ${ALT}`} width={geo.larg} height={ALT} className="absolute z-20" style={POSICAO} {...eventos}>
      <DefsFestao larg={geo.larg} />
      <g clipPath="url(#festao-card)" filter="url(#festao-sombra-contato)" opacity={0.5}>
        <path d={caminho(geo.topo)} fill="none" stroke="#000" strokeWidth={18} strokeLinecap="round" transform="translate(3 12)" />
        {geo.diagonais.map((s, i) => (
          <path key={i} d={caminho(s)} fill="none" stroke="#000" strokeWidth={16} strokeLinecap="round" transform="translate(7 9)" />
        ))}
        <path d={caminho(geo.lado)} fill="none" stroke="#000" strokeWidth={16} strokeLinecap="round" transform="translate(9 5)" />
        <circle cx={bx + 6} cy={bolaY + 8} r={BOLA_RAIO} fill="#000" />
      </g>
      <g clipPath="url(#festao-card)" opacity={0.35}>
        <path d={caminho(geo.topo)} fill="none" stroke="#000" strokeWidth={6} strokeLinecap="round" transform="translate(1 7)" filter="url(#festao-suave)" />
        {geo.diagonais.map((s, i) => (
          <path key={i} d={caminho(s)} fill="none" stroke="#000" strokeWidth={6} strokeLinecap="round" transform="translate(3 4)" filter="url(#festao-suave)" />
        ))}
        <path d={caminho(geo.lado)} fill="none" stroke="#000" strokeWidth={6} strokeLinecap="round" transform="translate(6 2)" filter="url(#festao-suave)" />
      </g>

      <g data-alvo="topo" style={PEGAVEL}>
        <Trecho s={geo.topo} pelos={geo.pelos.topo} />
      </g>
      {geo.diagonais.map((s, i) => (
        <Trecho key={i} s={s} pelos={geo.pelos.diagonais[i]} grad="festao-nucleo-d" />
      ))}
      <g data-alvo="lado" style={PEGAVEL}>
        <Trecho s={geo.lado} pelos={geo.pelos.lado} grad="festao-nucleo-v" />
        <g data-alvo="bola" style={PEGAVEL} filter="url(#festao-sombra-bola)">
          <line x1={bx} y1={by} x2={bx} y2={bolaY - BOLA_RAIO - BOLA_RAIO * 0.6} stroke="#caa14a" strokeWidth={1.4} />
          <BolaDeNatal cx={bx} cy={bolaY} r={BOLA_RAIO} idBase="festao-canto-bola" cor="vermelha" />
        </g>
      </g>
    </svg>
  );
}
