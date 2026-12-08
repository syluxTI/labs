import { useEffect, useMemo, useRef, useState } from "react";
import { Pendulo } from "./fisica";
import { Agulhas, Alvos, BolaDeNatal, CorBola, ESTILO_SVG, PEGAVEL, Pt, quad, quadTangente, semente, usePendulos } from "./comum";

const Y_APOIO = 30;
const SAG = 34;

const OUROS = ["#ffe9a8", "#f4c94d", "#d9a420", "#b8860b", "#fff6d0", "#e0b23a"];

interface Cerda {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  cor: string;
  w: number;
}

function cerdas(rnd: () => number, a: Pt, c: Pt, b: Pt, passo: number, comp: [number, number]) {
  const lista: Cerda[] = [];
  const brilhos: Array<{ x: number; y: number; r: number }> = [];
  for (let s = 0; s <= 1; s += passo) {
    const [x, y] = quad(a, c, b, s);
    const [tx, ty] = quadTangente(a, c, b, s);
    for (let k = 0; k < 3; k++) {
      const lado = rnd() < 0.5 ? -1 : 1;
      const ang = lado * (Math.PI / 2) + (rnd() - 0.5) * 1.6;
      const dx = tx * Math.cos(ang) - ty * Math.sin(ang);
      const dy = tx * Math.sin(ang) + ty * Math.cos(ang);
      const l = comp[0] + rnd() * (comp[1] - comp[0]);
      lista.push({ x1: x, y1: y, x2: x + dx * l, y2: y + dy * l, cor: OUROS[Math.floor(rnd() * OUROS.length)], w: 0.8 + rnd() * 0.8 });
      if (rnd() < 0.12) brilhos.push({ x: x + dx * l, y: y + dy * l, r: 0.6 + rnd() * 0.8 });
    }
  }
  return { lista, brilhos };
}

function Fio({ a, c, b, cerdas: cs }: { a: Pt; c: Pt; b: Pt; cerdas: ReturnType<typeof cerdas> }) {
  const d = `M${a[0]} ${a[1]} Q${c[0]} ${c[1]} ${b[0]} ${b[1]}`;
  return (
    <g>
      <g strokeLinecap="round">
        {cs.lista.map((f, i) => (
          <line key={i} x1={f.x1} y1={f.y1} x2={f.x2} y2={f.y2} stroke={f.cor} strokeWidth={f.w} opacity={0.85} />
        ))}
      </g>
      <path d={d} fill="none" stroke="url(#festao-fio)" strokeWidth={7} strokeLinecap="round" filter="url(#festao-pelo)" />
      <path d={d} fill="none" stroke="rgba(255,250,220,0.55)" strokeWidth={1.6} strokeLinecap="round" transform="translate(0 -1.5)" />
      <g fill="#fff">
        {cs.brilhos.map((p, i) => (
          <circle key={i} cx={p.x} cy={p.y} r={p.r} />
        ))}
      </g>
    </g>
  );
}

interface BolaPendurada {
  nome: string;
  pivo: Pt;
  fio: number;
  r: number;
  cor: CorBola;
  periodo: number;
}

function FestaoSvg({ W, margem }: { W: number; margem: number }) {
  const ref = useRef<SVGSVGElement>(null);
  const Y = Y_APOIO;
  const geo = useMemo(() => {
    const rnd = semente(Math.round(W) + 7);
    const estreito = margem < 40;
    const cOff = estreito ? 18 : 38;
    const bOff = estreito ? 6 : 18;
    const A0: Pt = [margem - 6, Y];
    const A1: Pt = [W / 2, Y];
    const A2: Pt = [W - margem + 6, Y];
    const arcos = [
      { a: A0, b: A1, c: [(A0[0] + A1[0]) / 2, Y + 2 * SAG] as Pt },
      { a: A1, b: A2, c: [(A1[0] + A2[0]) / 2, Y + 2 * SAG] as Pt },
    ].map((arco) => ({ ...arco, cerdas: cerdas(rnd, arco.a, arco.c, arco.b, 0.012, [6, 13]) }));
    const pontaEsq = { a: A0, c: [margem - cOff, Y + 44] as Pt, b: [margem - bOff, Y + 98] as Pt };
    const pontaDir = { a: A2, c: [W - margem + cOff, Y + 44] as Pt, b: [W - margem + bOff, Y + 98] as Pt };
    const pontas = [pontaEsq, pontaDir].map((p) => ({ ...p, cerdas: cerdas(rnd, p.a, p.c, p.b, 0.02, [6, 12]) }));
    const bolas: BolaPendurada[] = [
      { nome: "bola-esq", pivo: pontaEsq.b, fio: 22, r: estreito ? 15 : 20, cor: "vermelha", periodo: 1.45 },
      { nome: "bola-esq2", pivo: quad(pontaEsq.a, pontaEsq.c, pontaEsq.b, 0.22), fio: 30, r: estreito ? 9 : 12, cor: "dourada", periodo: 1.15 },
      { nome: "bola-meio", pivo: A1, fio: 34, r: estreito ? 10 : 12, cor: "prata", periodo: 1.1 },
      { nome: "bola-dir", pivo: pontaDir.b, fio: 26, r: estreito ? 14 : 18, cor: "verde", periodo: 1.4 },
      { nome: "bola-dir2", pivo: quad(pontaDir.a, pontaDir.c, pontaDir.b, 0.26), fio: 26, r: estreito ? 9 : 12, cor: "azul", periodo: 1.12 },
    ];
    return { arcos, pontas, bolas };
  }, [W, Y, margem]);

  const alvos = useRef<Alvos>(
    (() => {
      const a: Alvos = {};
      geo.arcos.forEach((_, i) => {
        a[`arco-${i}`] = {
          pendulo: new Pendulo({ periodo: 1.5, zeta: 0.12, idleAmp: 1.4, idlePeriodos: [3.9 + i, 6.3], fase: i * 2.1, limite: 16 }),
          ganho: 0.35,
          eixo: "y",
          transformar: (v) => `translate(0 ${Y}) scale(1 ${(1 + v / SAG).toFixed(4)}) translate(0 ${-Y})`,
        };
      });
      geo.bolas.forEach((b, i) => {
        a[b.nome] = {
          pendulo: new Pendulo({ periodo: b.periodo, zeta: 0.07, idleAmp: 2.2, idlePeriodos: [3.1 + i * 0.4, 5.3 + i * 0.3], fase: i * 1.3, limite: 70 }),
          ganho: 1.4,
          pivo: b.pivo,
        };
      });
      return a;
    })(),
  ).current;
  const eventos = usePendulos(ref, alvos);

  return (
    <svg ref={ref} aria-hidden viewBox={`0 0 ${W} 260`} width={W} height={260} className="absolute left-0 top-0 z-20" style={ESTILO_SVG} {...eventos}>
      <defs>
        <linearGradient id="festao-fio" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff1b8" />
          <stop offset="0.45" stopColor="#d9a420" />
          <stop offset="1" stopColor="#6e4a07" />
        </linearGradient>
        <filter id="festao-pelo" x="-10%" y="-60%" width="120%" height="220%">
          <feTurbulence type="fractalNoise" baseFrequency="0.3" numOctaves="2" seed="5" result="r" />
          <feDisplacementMap in="SourceGraphic" in2="r" scale="4" xChannelSelector="R" yChannelSelector="G" />
        </filter>
        <filter id="festao-sombra" x="-10%" y="-40%" width="120%" height="200%">
          <feDropShadow dx="3" dy="6" stdDeviation="4" floodColor="#000" floodOpacity="0.4" />
        </filter>
        <filter id="festao-sombra-bola" x="-50%" y="-50%" width="200%" height="200%">
          <feDropShadow dx="3" dy="6" stdDeviation="3" floodColor="#000" floodOpacity="0.45" />
        </filter>
      </defs>
      <g filter="url(#festao-sombra)">
        {geo.arcos.map((arco, i) => (
          <g key={i} data-alvo={`arco-${i}`} style={PEGAVEL}>
            <Fio a={arco.a} c={arco.c} b={arco.b} cerdas={arco.cerdas} />
          </g>
        ))}
        {geo.pontas.map((p, i) => (
          <Fio key={i} a={p.a} c={p.c} b={p.b} cerdas={p.cerdas} />
        ))}
      </g>
      {geo.bolas.map((b) => {
        const cy = b.pivo[1] + b.fio + b.r * 0.48 + b.r;
        return (
          <g key={b.nome} data-alvo={b.nome} style={PEGAVEL} filter="url(#festao-sombra-bola)">
            <line x1={b.pivo[0]} y1={b.pivo[1]} x2={b.pivo[0]} y2={cy - b.r - b.r * 0.6} stroke="#caa14a" strokeWidth={1.3} />
            <BolaDeNatal cx={b.pivo[0]} cy={cy} r={b.r} idBase={`festao-${b.nome}`} cor={b.cor} />
          </g>
        );
      })}
    </svg>
  );
}

function Festao() {
  const ref = useRef<HTMLDivElement>(null);
  const [medidas, setMedidas] = useState<{ W: number; margem: number } | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const medir = () => {
      const W = Math.round(el.clientWidth / 8) * 8;
      const cardW = el.parentElement?.clientWidth ?? W;
      setMedidas({ W, margem: Math.max(0, Math.round((W - cardW) / 2)) });
    };
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div
      ref={ref}
      aria-hidden
      className="pointer-events-none absolute z-20 inset-x-[-64px] max-sm:inset-x-[-22px]"
      style={{ top: -Y_APOIO, height: 260 }}
    >
      {medidas && medidas.W > 0 && <FestaoSvg key={`${medidas.W}-${medidas.margem}`} W={medidas.W} margem={medidas.margem} />}
    </div>
  );
}

const ARVORE = (() => {
  const rnd = semente(1225);
  const cx = 100;
  const topo = 44;
  const base = 198;
  const n = 6;
  const saias: Array<{ d: string; yB: number; w: number }> = [];
  const agulhas: Array<{ x1: number; y1: number; x2: number; y2: number; cor: string; w: number }> = [];
  const neve: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
  const verdes = ["#0b3b22", "#135c33", "#1b7a42", "#2a9a52", "#0a2e1a"];
  for (let i = 0; i < n; i++) {
    const yB = topo + ((i + 1) / n) * (base - topo);
    const yT = yB - ((base - topo) / n) * 1.9;
    const w = 15 + i * 12.5;
    const pts: string[] = [];
    const passos = Math.round(w / 5);
    for (let k = 0; k <= passos; k++) {
      const x = cx - w + (k / passos) * 2 * w;
      const sobe = k % 2 === 0 ? 0 : -(4 + rnd() * 5);
      const y = yB + sobe;
      pts.push(`L${x.toFixed(1)} ${y.toFixed(1)}`);
      for (let j = 0; j < 2; j++) {
        const dir = (x - cx) / w;
        const ang = Math.PI / 2 + dir * 0.9 + (rnd() - 0.5) * 0.8;
        const l = 5 + rnd() * 7;
        agulhas.push({ x1: x, y1: y - 2, x2: x + Math.cos(ang) * l, y2: y - 2 + Math.sin(ang) * l, cor: verdes[Math.floor(rnd() * verdes.length)], w: 0.9 + rnd() * 0.7 });
      }
      if (k % 2 === 1 && rnd() < 0.55) neve.push({ x1: x - 3, y1: y - 1, x2: x + 3, y2: y - 1 });
    }
    const d = `M${cx} ${Math.max(topo - 4, yT)} C${cx - w * 0.3} ${yT + 12}, ${cx - w * 0.85} ${yB - 10}, ${cx - w} ${yB} ${pts.join(" ")} C${cx + w * 0.85} ${yB - 10}, ${cx + w * 0.3} ${yT + 12}, ${cx} ${Math.max(topo - 4, yT)} Z`;
    saias.push({ d, yB, w });
  }
  const cores: CorBola[] = ["vermelha", "dourada", "azul", "prata", "vermelha", "dourada"];
  const bolinhas = saias.slice(1).flatMap((s, i) => {
    const lado = i % 2 === 0 ? -1 : 1;
    return [
      { x: cx + lado * s.w * (0.3 + rnd() * 0.3), y: s.yB - 9 - rnd() * 6, r: 4.5 + rnd() * 2.2, cor: cores[i % cores.length] },
      { x: cx - lado * s.w * (0.45 + rnd() * 0.3), y: s.yB - 10 - rnd() * 6, r: 4 + rnd() * 2, cor: cores[(i + 3) % cores.length] },
    ];
  });
  const luzes = Array.from({ length: 18 }, (_, i) => {
    const s = saias[1 + (i % (n - 1))];
    const t = (i / 18) * 2 - 1;
    return {
      x: cx + t * s.w * 0.85 + (rnd() - 0.5) * 8,
      y: s.yB - 4 - rnd() * 10,
      cor: ["#ffd36b", "#ff6b6b", "#7ee3ff", "#ffffff", "#b6ff8a"][i % 5],
      dur: 1.4 + rnd() * 1.6,
      atraso: rnd() * 2,
    };
  });
  return { cx, topo, base, saias, agulhas, neve, bolinhas, luzes };
})();

const ESTRELA = (() => {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 13 : 5.5;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    pts.push(`${(Math.cos(a) * r).toFixed(2)},${(Math.sin(a) * r).toFixed(2)}`);
  }
  return `M${pts.join(" L")} Z`;
})();

const ARVORE_PIVO: Pt = [100, 236];

export function ArvoreMini() {
  const ref = useRef<SVGSVGElement>(null);
  const alvos = useRef<Alvos>({
    arvore: { pendulo: new Pendulo({ periodo: 1.9, zeta: 0.1, idleAmp: 0.45, idlePeriodos: [5.1, 7.7], fase: 1.1, limite: 7 }), ganho: 0.22, pivo: ARVORE_PIVO },
  }).current;
  const eventos = usePendulos(ref, alvos);
  const { cx, topo } = ARVORE;

  return (
    <svg
      ref={ref}
      aria-hidden
      viewBox="0 0 200 240"
      width={200}
      height={240}
      className="absolute z-20 right-[-160px] bottom-[-26px] origin-[50%_98%] max-sm:right-[-30px] max-sm:bottom-[-74px] max-sm:scale-[0.5]"
      style={ESTILO_SVG}
      {...eventos}
    >
      <defs>
        <linearGradient id="arvore-saia" x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0" stopColor="#2f9c58" />
          <stop offset="0.55" stopColor="#146b38" />
          <stop offset="1" stopColor="#07301b" />
        </linearGradient>
        <radialGradient id="arvore-luz-lateral" cx="0.2" cy="0.1" r="0.9">
          <stop offset="0" stopColor="rgba(190,255,200,0.35)" />
          <stop offset="0.5" stopColor="rgba(190,255,200,0)" />
        </radialGradient>
        <linearGradient id="arvore-vaso" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#5e2410" />
          <stop offset="0.3" stopColor="#c0603a" />
          <stop offset="0.6" stopColor="#a84a26" />
          <stop offset="1" stopColor="#4f1d0c" />
        </linearGradient>
        <linearGradient id="arvore-tronco" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#2a1708" />
          <stop offset="0.5" stopColor="#6b4320" />
          <stop offset="1" stopColor="#2a1708" />
        </linearGradient>
        <radialGradient id="arvore-estrela" cx="0.4" cy="0.35" r="0.75">
          <stop offset="0" stopColor="#fff8d0" />
          <stop offset="0.5" stopColor="#f3c84a" />
          <stop offset="1" stopColor="#a8720e" />
        </radialGradient>
        <filter id="arvore-sombra" x="-30%" y="-20%" width="160%" height="150%">
          <feDropShadow dx="5" dy="8" stdDeviation="5" floodColor="#000" floodOpacity="0.45" />
        </filter>
        <filter id="arvore-brilho" x="-100%" y="-100%" width="300%" height="300%">
          <feGaussianBlur stdDeviation="2.4" />
        </filter>
        <filter id="arvore-brilho-estrela" x="-100%" y="-100%" width="300%" height="300%">
          <feGaussianBlur stdDeviation="4" />
        </filter>
        <style>{`
          @keyframes natal-pisca { 0%, 100% { opacity: 1 } 50% { opacity: 0.25 } }
          .natal-luz { animation: natal-pisca var(--dur) ease-in-out var(--atraso) infinite; }
          @media (prefers-reduced-motion: reduce) { .natal-luz { animation: none } }
        `}</style>
      </defs>

      <g data-alvo="arvore" style={PEGAVEL} filter="url(#arvore-sombra)">
        <path d="M 78 204 L 122 204 L 116 236 L 84 236 Z" fill="url(#arvore-vaso)" />
        <rect x={73} y={198} width={54} height={9} rx={2} fill="url(#arvore-vaso)" stroke="#3b1408" strokeWidth={0.5} />
        <path d="M 86 208 L 83 232" stroke="rgba(255,220,200,0.35)" strokeWidth={2} strokeLinecap="round" />
        <ellipse cx={100} cy={204} rx={22} ry={3} fill="#3a2a1a" />
        <rect x={cx - 5} y={ARVORE.base - 10} width={10} height={16} fill="url(#arvore-tronco)" />
        {[...ARVORE.saias].reverse().map((s, i) => (
          <g key={i}>
            <path d={s.d} fill="url(#arvore-saia)" stroke="#06241a" strokeWidth={0.6} strokeLinejoin="round" />
            <path d={s.d} fill="url(#arvore-luz-lateral)" />
          </g>
        ))}
        <Agulhas lista={ARVORE.agulhas} />
        <g stroke="rgba(255,255,255,0.85)" strokeWidth={1.6} strokeLinecap="round">
          {ARVORE.neve.map((l, i) => (
            <line key={i} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} />
          ))}
        </g>
        {ARVORE.bolinhas.map((b, i) => (
          <BolaDeNatal key={i} cx={b.x} cy={b.y} r={b.r} idBase={`arvore-bola-${i}`} cor={b.cor} semTampa />
        ))}
        {ARVORE.luzes.map((l, i) => (
          <g key={i} className="natal-luz" style={{ ["--dur" as string]: `${l.dur}s`, ["--atraso" as string]: `${l.atraso}s` } as React.CSSProperties}>
            <circle cx={l.x} cy={l.y} r={4.5} fill={l.cor} opacity={0.55} filter="url(#arvore-brilho)" />
            <circle cx={l.x} cy={l.y} r={1.7} fill="#fff" />
            <circle cx={l.x} cy={l.y} r={1.1} fill={l.cor} />
          </g>
        ))}
        <g transform={`translate(${cx} ${topo - 6})`}>
          <path d={ESTRELA} fill="#ffe27a" opacity={0.6} filter="url(#arvore-brilho-estrela)" />
          <path d={ESTRELA} fill="url(#arvore-estrela)" stroke="#8a5c08" strokeWidth={0.6} strokeLinejoin="round" />
          <path d="M -3 -4 L 0 -9 L 2 -3 Z" fill="rgba(255,255,255,0.75)" />
        </g>
      </g>
    </svg>
  );
}

export function EnfeitesCadastro() {
  return (
    <>
      <Festao />
      <ArvoreMini />
    </>
  );
}
