import { useEffect, useMemo, useState } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Agulhas, BolaDeNatal, CorBola, Pt, gerarAgulhas, quad, quadTangente, semente } from "./comum";

const CORES_LUZ = ["#ffd36b", "#ff5f5f", "#7fe0ff", "#9dff9d", "#fff4d6"];
const CORES_BOLA: CorBola[] = ["vermelha", "dourada", "azul", "prata"];
const ESTRELA = (() => {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 7 : 3;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    pts.push(`${(Math.cos(a) * r).toFixed(2)} ${(Math.sin(a) * r).toFixed(2)}`);
  }
  return `M${pts.join(" L")} Z`;
})();

const ESTILO_ANIMACOES = `
@keyframes natal-pisca { from { opacity: 1 } to { opacity: 0.12 } }
.natal-pisca-a { animation: natal-pisca 1.4s ease-in-out infinite alternate; animation-delay: var(--atraso, 0s) }
.natal-pisca-b { animation: natal-pisca 1.4s ease-in-out infinite alternate-reverse; animation-delay: var(--atraso, 0s) }
@keyframes natal-voo { from { transform: translate3d(-560px, 0, 0) } to { transform: translate3d(calc(100vw + 140px), 0, 0) } }
@keyframes natal-altura { 0% { transform: translateY(7vh) } 50% { transform: translateY(-5vh) } 100% { transform: translateY(6vh) } }
@keyframes natal-flutua { from { transform: translateY(-5px) rotate(-1.4deg) } to { transform: translateY(6px) rotate(1.2deg) } }
@keyframes natal-galope { from { transform: rotate(-26deg) } to { transform: rotate(28deg) } }
@keyframes natal-galope-tras { from { transform: rotate(24deg) } to { transform: rotate(-28deg) } }
@keyframes natal-rastro { 0% { opacity: 0; transform: translate(0, 0) scale(0.3) } 25% { opacity: 1 } 100% { opacity: 0; transform: translate(-90px, 30px) scale(1.3) } }
.natal-treno-voo { animation: natal-voo 42s linear infinite }
.natal-treno-altura { animation: natal-altura 42s ease-in-out infinite }
.natal-treno-flutua { animation: natal-flutua 2.3s ease-in-out infinite alternate; transform-origin: 50% 60% }
.natal-perna { animation: natal-galope 0.44s ease-in-out infinite alternate; transform-box: fill-box; transform-origin: 50% 0% }
.natal-perna-tras { animation: natal-galope-tras 0.44s ease-in-out infinite alternate; transform-box: fill-box; transform-origin: 50% 0% }
.natal-rastro { animation: natal-rastro 1.8s ease-out infinite; transform-box: fill-box; transform-origin: center }
@media (prefers-reduced-motion: reduce) {
  .natal-pisca-a, .natal-pisca-b, .natal-perna, .natal-perna-tras, .natal-rastro, .natal-treno-flutua, .natal-treno-altura { animation: none }
  .natal-treno-voo { animation: none; transform: translate3d(60vw, 0, 0) }
}
`;

export function EstilosNatal() {
  return <style>{ESTILO_ANIMACOES}</style>;
}

function useViewport() {
  const [vp, setVp] = useState(() => ({
    w: typeof window === "undefined" ? 1280 : window.innerWidth,
    h: typeof window === "undefined" ? 800 : window.innerHeight,
  }));
  useEffect(() => {
    let t = 0;
    const medir = () => {
      window.clearTimeout(t);
      t = window.setTimeout(() => setVp({ w: window.innerWidth, h: window.innerHeight }), 160);
    };
    window.addEventListener("resize", medir);
    return () => {
      window.removeEventListener("resize", medir);
      window.clearTimeout(t);
    };
  }, []);
  return vp;
}

interface Galho {
  a: Pt;
  c: Pt;
  b: Pt;
  largura: number;
  agulhas: ReturnType<typeof gerarAgulhas>;
  neve: Array<{ x: number; y: number; rx: number; ry: number; rot: number }>;
  frente: boolean;
}

interface Luz {
  x: number;
  y: number;
  cor: string;
}

interface Bola {
  x: number;
  y: number;
  r: number;
  cor: CorBola;
}

function comprimento(a: Pt, c: Pt, b: Pt) {
  return Math.hypot(c[0] - a[0], c[1] - a[1]) + Math.hypot(b[0] - c[0], b[1] - c[1]);
}

function gerarArvore(seed: number, h: number) {
  const rnd = semente(seed);
  const n = 11;
  const galhos: Galho[] = [];
  const luzes: Luz[] = [];
  const bolas: Bola[] = [];
  const poeira: Array<{ x: number; y: number; r: number }> = [];
  for (let i = 0; i < n; i++) {
    const f = (i + 0.5) / n;
    const y = -h + f * h * 0.92;
    const alcance = h * (0.04 + 0.38 * f);
    for (const lado of [-1, 1]) {
      const quantos = i < 2 ? 2 : 3;
      for (let k = 0; k < quantos; k++) {
        const frente = k === quantos - 1;
        const prof = k / (quantos - 1);
        const esc = 0.7 + prof * 0.3 + (rnd() - 0.5) * 0.1;
        const L = alcance * esc;
        const queda = 0.2 + prof * 0.22 + 0.26 * f + (rnd() - 0.5) * 0.1;
        const a: Pt = [lado * h * 0.008, y - (1 - prof) * h * 0.03];
        const b: Pt = [lado * L, a[1] + L * queda];
        const c: Pt = [lado * L * 0.52, a[1] + L * 0.06];
        const len = comprimento(a, c, b);
        const agulhas = gerarAgulhas(rnd, a, c, b, {
          passo: 1.9 / len,
          compMin: 6 + f * 7,
          compMax: 12 + f * 12,
          afina: 0.25,
          abertura: [22, 84],
          densidade: 3,
          sInicio: 0.06,
        });
        const neve: Galho["neve"] = [];
        if (frente || (prof > 0.3 && rnd() < 0.6)) {
          for (let t = 0.28; t <= 1.001; t += 0.06 + rnd() * 0.06) {
            const [px, py] = quad(a, c, b, t);
            const [tx, ty] = quadTangente(a, c, b, t);
            let nx = -ty;
            let ny = tx;
            if (ny > 0) {
              nx = -nx;
              ny = -ny;
            }
            const afast = 2.5 + rnd() * 2.5;
            const rx = (2 + rnd() * 2.6) * (0.55 + f * 0.7) * (0.7 + t * 0.6);
            neve.push({ x: px + nx * afast, y: py + ny * afast, rx, ry: rx * 0.5, rot: (Math.atan2(ty, tx) * 180) / Math.PI });
          }
        }
        galhos.push({ a, c, b, largura: 1.4 + f * 2.8, agulhas, neve, frente });
        if (frente) {
          const nLuz = i < 2 ? 1 : 2;
          for (let q = 0; q < nLuz; q++) {
            const t = 0.3 + rnd() * 0.62;
            const [px, py] = quad(a, c, b, t);
            luzes.push({ x: px + (rnd() - 0.5) * 4, y: py + 3 + rnd() * 5, cor: CORES_LUZ[Math.floor(rnd() * CORES_LUZ.length)] });
          }
          if (i >= 3 && rnd() < 0.6) {
            const t = 0.55 + rnd() * 0.38;
            const [px, py] = quad(a, c, b, t);
            const r = 3 + f * 3.4;
            bolas.push({ x: px, y: py + 5 + r, r, cor: CORES_BOLA[Math.floor(rnd() * CORES_BOLA.length)] });
          }
        }
      }
    }
  }
  for (let q = 0; q < 50; q++) {
    const f = rnd();
    poeira.push({ x: (rnd() - 0.5) * h * 0.7 * f, y: -h + f * h * 0.9, r: 0.4 + rnd() * 0.8 });
  }
  return { galhos, luzes, bolas, poeira };
}

function TroncoEGalhos({ geo, h }: { geo: ReturnType<typeof gerarArvore>; h: number }) {
  const galho = (g: Galho, i: number) => {
    const d = `M${g.a[0]} ${g.a[1]} Q${g.c[0]} ${g.c[1]} ${g.b[0]} ${g.b[1]}`;
    return (
      <g key={i}>
        <path d={d} fill="none" stroke="#1a0f06" strokeWidth={g.largura + 1.2} strokeLinecap="round" opacity={0.7} />
        <path d={d} fill="none" stroke="url(#arv-galho)" strokeWidth={g.largura} strokeLinecap="round" />
        <Agulhas lista={g.agulhas.sombra} />
        <Agulhas lista={g.agulhas.meio} />
        <Agulhas lista={g.agulhas.luz} opacity={0.92} />
        <g fill="url(#arv-neve)" filter="url(#arv-neve-borda)">
          {g.neve.map((s, k) => (
            <ellipse key={k} cx={s.x} cy={s.y} rx={s.rx} ry={s.ry} transform={`rotate(${s.rot} ${s.x} ${s.y})`} />
          ))}
        </g>
        <g fill="rgba(255,255,255,0.75)">
          {g.neve.map((s, k) => (
            <ellipse key={k} cx={s.x - s.rx * 0.25} cy={s.y - s.ry * 0.45} rx={s.rx * 0.45} ry={s.ry * 0.35} />
          ))}
        </g>
      </g>
    );
  };
  return (
    <>
      <path d={`M${-h * 0.026} 6 L${-h * 0.008} ${-h * 0.92} L${h * 0.008} ${-h * 0.92} L${h * 0.026} 6 Z`} fill="url(#arv-tronco)" />
      <g opacity={0.78} filter="url(#arv-escuro)">
        {geo.galhos.filter((g) => !g.frente).map(galho)}
      </g>
      {geo.galhos.filter((g) => g.frente).map(galho)}
    </>
  );
}

function ArvoreMarkup({ geo, h, id }: { geo: ReturnType<typeof gerarArvore>; h: number; id: string }) {
  const W = h * 0.92 + 60;
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox={`${-W / 2} ${-h - 40} ${W} ${h + 70}`} width={W} height={h + 70}>
      <defs>
        <linearGradient id="arv-galho" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#6b4426" />
          <stop offset="1" stopColor="#2b190b" />
        </linearGradient>
        <linearGradient id="arv-tronco" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#5a3a1e" />
          <stop offset="0.45" stopColor="#3a2412" />
          <stop offset="1" stopColor="#1a0f06" />
        </linearGradient>
        <radialGradient id="arv-neve" cx="0.35" cy="0.3" r="0.8">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.65" stopColor="#edf3fa" />
          <stop offset="1" stopColor="#b9c9dd" />
        </radialGradient>
        <linearGradient id="arv-estrela" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff6c8" />
          <stop offset="0.5" stopColor="#f4c94d" />
          <stop offset="1" stopColor="#b8860b" />
        </linearGradient>
        <filter id="arv-escuro">
          <feColorMatrix type="matrix" values="0.5 0 0 0 0  0 0.55 0 0 0  0 0 0.6 0 0  0 0 0 1 0" />
        </filter>
        <filter id="arv-neve-borda" x="-20%" y="-40%" width="140%" height="180%">
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="1" seed="4" result="r" />
          <feDisplacementMap in="SourceGraphic" in2="r" scale="1.6" xChannelSelector="R" yChannelSelector="G" />
        </filter>
        <filter id="arv-glow" x="-120%" y="-120%" width="340%" height="340%">
          <feGaussianBlur stdDeviation="3" />
        </filter>
        <filter id="arv-sombra-bola" x="-60%" y="-60%" width="220%" height="220%">
          <feDropShadow dx="1" dy="2" stdDeviation="1.2" floodColor="#000" floodOpacity="0.5" />
        </filter>
      </defs>
      <TroncoEGalhos geo={geo} h={h} />
      {geo.bolas.map((b, i) => (
        <g key={i} filter="url(#arv-sombra-bola)">
          <line x1={b.x} y1={b.y - b.r - 5} x2={b.x} y2={b.y - b.r} stroke="#caa14a" strokeWidth={0.8} />
          <BolaDeNatal cx={b.x} cy={b.y} r={b.r} idBase={`${id}-b${i}`} cor={b.cor} />
        </g>
      ))}
      <g fill="#fff">
        {geo.poeira.map((p, i) => (
          <circle key={i} cx={p.x} cy={p.y} r={p.r} opacity={0.5 + (i % 3) * 0.2} />
        ))}
      </g>
      <g transform={`translate(0 ${-h - 6}) scale(${Math.max(0.9, h / 240)})`}>
        <path d={ESTRELA} fill="#ffe27a" opacity={0.55} filter="url(#arv-glow)" transform="scale(2.1)" />
        <path d={ESTRELA} fill="url(#arv-estrela)" stroke="#8a5c08" strokeWidth={0.5} strokeLinejoin="round" />
        <path d="M -2 -2.5 L 0 -6 L 1.4 -2 Z" fill="rgba(255,255,255,0.8)" />
      </g>
    </svg>
  );
}

function Arvore({ x, y, h, seed, fundo = false, id }: { x: number; y: number; h: number; seed: number; fundo?: boolean; id: string }) {
  const geo = useMemo(() => gerarArvore(seed, h), [seed, h]);
  const src = useMemo(() => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(renderToStaticMarkup(<ArvoreMarkup geo={geo} h={h} id={id} />))}`, [geo, h, id]);
  const W = h * 0.92 + 60;
  const estilo: React.CSSProperties = { left: x - W / 2, top: y - h - 40, width: W, height: h + 70 };
  return (
    <>
      <img
        src={src}
        alt=""
        draggable={false}
        className="absolute select-none"
        style={{ ...estilo, filter: fundo ? "blur(1.3px) brightness(0.75) saturate(0.8)" : "drop-shadow(0 10px 14px rgba(0,0,0,0.45))", opacity: fundo ? 0.85 : 1 }}
      />
      {!fundo && (
        <svg aria-hidden viewBox={`${-W / 2} ${-h - 40} ${W} ${h + 70}`} className="absolute" style={estilo}>
          <defs>
            <filter id={`${id}-glow`} x="-120%" y="-120%" width="340%" height="340%">
              <feGaussianBlur stdDeviation="3.2" />
            </filter>
          </defs>
          {geo.luzes.map((l, i) => (
            <g key={i} className={i % 2 ? "natal-pisca-b" : "natal-pisca-a"} style={{ ["--atraso" as string]: `${((i * 7) % 11) * 0.09}s` } as React.CSSProperties}>
              <circle cx={l.x} cy={l.y} r={7.5} fill={l.cor} opacity={0.42} filter={`url(#${id}-glow)`} />
              <circle cx={l.x} cy={l.y} r={2} fill={l.cor} />
              <circle cx={l.x - 0.5} cy={l.y - 0.6} r={0.7} fill="#fff" />
            </g>
          ))}
        </svg>
      )}
    </>
  );
}

function chao(w: number, h: number) {
  const topo = h - Math.min(140, Math.max(90, h * 0.17));
  const seg = (x0: number, y0: number, cx1: number, cy1: number, cx2: number, cy2: number, x1: number, y1: number) => ({ x0, y0, cx1, cy1, cx2, cy2, x1, y1 });
  const segs = [
    seg(0, topo + 18, w * 0.16, topo - 26, w * 0.3, topo + 30, w * 0.5, topo + 2),
    seg(w * 0.5, topo + 2, w * 0.68, topo - 24, w * 0.84, topo + 28, w, topo + 8),
  ];
  const d = `M0 ${h} L0 ${segs[0].y0} ` + segs.map((s) => `C${s.cx1} ${s.cy1}, ${s.cx2} ${s.cy2}, ${s.x1} ${s.y1}`).join(" ") + ` L${w} ${h} Z`;
  const yEm = (x: number) => {
    const s = x < w * 0.5 ? segs[0] : segs[1];
    const t = Math.min(1, Math.max(0, (x - s.x0) / (s.x1 - s.x0)));
    const u = 1 - t;
    return u * u * u * s.y0 + 3 * u * u * t * s.cy1 + 3 * u * t * t * s.cy2 + t * t * t * s.y1;
  };
  const fundoD = `M0 ${h} L0 ${topo - 30} C${w * 0.25} ${topo - 70}, ${w * 0.4} ${topo - 10}, ${w * 0.6} ${topo - 44} C${w * 0.78} ${topo - 72}, ${w * 0.9} ${topo - 28}, ${w} ${topo - 40} L${w} ${h} Z`;
  const rnd = semente(404);
  let mata = `M0 ${h} L0 ${topo - 46}`;
  for (let x = 0; x <= w; x += 9) {
    const alt = 14 + rnd() * 30 + Math.sin(x / 90) * 8;
    mata += ` L${x} ${topo - 46 - alt} L${x + 4.5} ${topo - 46 - alt * 0.35}`;
  }
  mata += ` L${w} ${h} Z`;
  return { d, fundoD, mata, yEm, topo };
}

export function CenarioNatal() {
  const { w, h } = useViewport();
  const geo = useMemo(() => chao(w, h), [w, h]);
  const brilhos = useMemo(() => {
    const rnd = semente(77);
    return Array.from({ length: 80 }, () => ({ x: rnd() * w, y: geo.topo + 10 + rnd() * (h - geo.topo - 10), r: 0.5 + rnd() * 1 }));
  }, [w, h, geo.topo]);
  const estreito = w < 640;
  const arvores = estreito
    ? [
        { fx: 0.08, fh: 0.27, seed: 11, fundo: false },
        { fx: 0.93, fh: 0.31, seed: 12, fundo: false },
      ]
    : [
        { fx: 0.22, fh: 0.28, seed: 31, fundo: true },
        { fx: 0.31, fh: 0.22, seed: 33, fundo: true },
        { fx: 0.72, fh: 0.24, seed: 34, fundo: true },
        { fx: 0.8, fh: 0.29, seed: 32, fundo: true },
        { fx: 0.05, fh: 0.4, seed: 21, fundo: false },
        { fx: 0.96, fh: 0.42, seed: 22, fundo: false },
        { fx: 0.14, fh: 0.56, seed: 1, fundo: false },
        { fx: 0.88, fh: 0.52, seed: 2, fundo: false },
      ];

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
      <EstilosNatal />
      <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h} className="absolute inset-0">
        <defs>
          <linearGradient id="cen-chao" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="0.35" stopColor="#e8f0fa" />
            <stop offset="1" stopColor="#b7c9e0" />
          </linearGradient>
          <linearGradient id="cen-chao-fundo" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#c7d6ea" />
            <stop offset="1" stopColor="#8aa2c4" />
          </linearGradient>
          <linearGradient id="cen-mata" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#0f2a3a" />
            <stop offset="1" stopColor="#081a2a" />
          </linearGradient>
          <linearGradient id="cen-nevoa" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="rgba(120,150,200,0)" />
            <stop offset="1" stopColor="rgba(120,150,200,0.4)" />
          </linearGradient>
          <filter id="cen-grao" x="0" y="0" width="100%" height="100%">
            <feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="2" seed="2" />
            <feColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.12 0" />
          </filter>
          <filter id="cen-suave" x="-30%" y="-100%" width="160%" height="300%">
            <feGaussianBlur stdDeviation="5" />
          </filter>
          <clipPath id="cen-chao-clip">
            <path d={geo.d} />
          </clipPath>
        </defs>

        <rect x={0} y={geo.topo - 180} width={w} height={180} fill="url(#cen-nevoa)" />
        <path d={geo.mata} fill="url(#cen-mata)" opacity={0.85} />
        <path d={geo.fundoD} fill="url(#cen-chao-fundo)" opacity={0.9} />
      </svg>

      {arvores
        .filter((a) => a.fundo)
        .map((a, i) => {
          const alt = Math.min(330, Math.max(130, h * a.fh * 0.8));
          return <Arvore key={`f${i}`} id={`cen-f${i}`} x={w * a.fx} y={geo.topo - 34 + (i % 2) * 10} h={alt} seed={a.seed} fundo />;
        })}

      <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h} className="absolute inset-0">
        <path d={geo.d} fill="url(#cen-chao)" />
        <rect x={0} y={geo.topo - 40} width={w} height={h - geo.topo + 40} filter="url(#cen-grao)" clipPath="url(#cen-chao-clip)" opacity={0.6} />
        <path d={geo.d} fill="none" stroke="rgba(255,255,255,0.9)" strokeWidth={2} />
        {arvores
          .filter((a) => !a.fundo)
          .map((a, i) => {
            const x = w * a.fx;
            const alt = Math.min(460, Math.max(150, h * a.fh));
            return <ellipse key={i} cx={x + alt * 0.12} cy={geo.yEm(x) + 10} rx={alt * 0.36} ry={alt * 0.05} fill="rgba(70,95,140,0.45)" filter="url(#cen-suave)" />;
          })}
        <g fill="#fff">
          {brilhos.map((b, i) => (
            <circle key={i} cx={b.x} cy={b.y} r={b.r} opacity={0.5 + (i % 3) * 0.2} />
          ))}
        </g>
      </svg>

      {arvores
        .filter((a) => !a.fundo)
        .map((a, i) => {
          const alt = Math.min(460, Math.max(150, h * a.fh));
          const x = w * a.fx;
          return <Arvore key={`p${i}`} id={`cen-p${i}`} x={x} y={geo.yEm(x) + 8} h={alt} seed={a.seed} />;
        })}
      <Treno />
    </div>
  );
}

function Rena({ x, y, escala = 1, atraso = 0, lider = false }: { x: number; y: number; escala?: number; atraso?: number; lider?: boolean }) {
  const perna = (px: number, py: number, tras: boolean, d: number, longe: boolean) => (
    <g className={tras ? "natal-perna-tras" : "natal-perna"} style={{ animationDelay: `${d}s` }} opacity={longe ? 0.75 : 1}>
      <path d={`M${px} ${py} L${px - 1.5} ${py + 14}`} fill="none" stroke={longe ? "#3a2010" : "url(#tr-pelo-escuro)"} strokeWidth={5.4} strokeLinecap="round" />
      <path d={`M${px - 1.5} ${py + 14} L${px - 4} ${py + 29}`} fill="none" stroke={longe ? "#2a160a" : "url(#tr-pelo-escuro)"} strokeWidth={3.6} strokeLinecap="round" />
      <ellipse cx={px - 4.4} cy={py + 30} rx={2.8} ry={1.7} fill="#120a05" />
      <ellipse cx={px - 5} cy={py + 29.4} rx={1} ry={0.5} fill="rgba(255,255,255,0.35)" />
    </g>
  );
  return (
    <g transform={`translate(${x} ${y}) scale(${escala})`}>
      {perna(-18, 7, true, atraso + 0.22, true)}
      {perna(12, 7, false, atraso + 0.22, true)}
      <g filter="url(#tr-pelo-filtro)">
        <ellipse cx={-14} cy={0} rx={16} ry={12.5} fill="url(#tr-pelo)" />
        <ellipse cx={12} cy={-2} rx={15} ry={11.5} fill="url(#tr-pelo)" />
        <rect x={-14} y={-11} width={26} height={21} fill="url(#tr-pelo)" />
      </g>
      <ellipse cx={-1} cy={6} rx={21} ry={4.5} fill="#d6b48c" opacity={0.4} />
      <path d="M -24 -9 C -12 -14, 6 -14, 24 -10" fill="none" stroke="rgba(255,240,220,0.35)" strokeWidth={2.2} strokeLinecap="round" />
      <path d="M -26 -6 C -34 -10, -36 -2, -31 3" fill="none" stroke="#5a3715" strokeWidth={3.4} strokeLinecap="round" />
      <path d="M -29 -3 L -35 -1" stroke="#f1e3cf" strokeWidth={1.6} strokeLinecap="round" />
      {perna(-13, 8, true, atraso, false)}
      {perna(20, 8, false, atraso, false)}
      <path d="M 16 -10 C 22 -22, 30 -30, 38 -35 L 46 -27 C 38 -19, 32 -8, 28 2 Z" fill="url(#tr-pelo)" />
      <path d="M 20 -12 C 26 -22, 32 -28, 40 -33" fill="none" stroke="rgba(255,240,220,0.3)" strokeWidth={2} strokeLinecap="round" />
      <g transform="translate(47 -33) rotate(-10)">
        <ellipse cx={0} cy={0} rx={11} ry={7} fill="url(#tr-pelo)" />
        <ellipse cx={1} cy={-3.5} rx={7} ry={2.6} fill="rgba(255,240,220,0.25)" />
        <ellipse cx={10} cy={1.8} rx={4.4} ry={3.2} fill="#3a2412" />
        <circle cx={11.8} cy={1.2} r={lider ? 2.1 : 1.6} fill={lider ? "#ff2e2e" : "#120a05"} />
        {lider && <circle cx={11.8} cy={1.2} r={4.5} fill="#ff4040" opacity={0.45} filter="url(#tr-glow)" />}
        <circle cx={11.2} cy={0.4} r={0.6} fill="#fff" />
        <circle cx={1.5} cy={-2.2} r={1.8} fill="#120a05" />
        <circle cx={1} cy={-2.8} r={0.6} fill="#fff" />
        <path d="M -7 -5 C -12 -12, -5 -14, -2 -7 Z" fill="#8a5a2b" />
        <path d="M -6.5 -6 C -9 -10, -5 -11, -3.5 -7.5 Z" fill="#d9b48c" />
        <g fill="none" strokeLinecap="round">
          <g stroke="#9a7a52" strokeWidth={2.6}>
            <path d="M -2 -6 C -4 -15, -1 -22, 3 -28 M -3 -14 L -10 -17 M -1 -20 L -7 -26 M 0 -17 L 5 -22" />
            <path d="M 4 -5 C 6 -14, 11 -19, 15 -24 M 6 -12 L 13 -14 M 9 -17 L 15 -20 M 7 -15 L 3 -21" />
          </g>
          <g stroke="#e8d7bb" strokeWidth={1}>
            <path d="M -2 -6 C -4 -15, -1 -22, 3 -28 M -3 -14 L -10 -17 M -1 -20 L -7 -26" />
            <path d="M 4 -5 C 6 -14, 11 -19, 15 -24 M 6 -12 L 13 -14 M 9 -17 L 15 -20" />
          </g>
        </g>
      </g>
      <path d="M 10 -13 C 16 -3, 16 7, 10 13" fill="none" stroke="#b50e18" strokeWidth={3.6} />
      <path d="M 10 -13 C 16 -3, 16 7, 10 13" fill="none" stroke="rgba(255,255,255,0.3)" strokeWidth={1} transform="translate(-1 0)" />
      {[-9, -3, 3, 9].map((dy) => (
        <g key={dy}>
          <circle cx={14.6} cy={dy} r={1.7} fill="url(#tr-ouro)" />
          <circle cx={14.1} cy={dy - 0.5} r={0.5} fill="#fff" />
        </g>
      ))}
      <path d="M 30 -22 C 36 -20, 40 -22, 44 -26" fill="none" stroke="#b50e18" strokeWidth={2.6} strokeLinecap="round" />
    </g>
  );
}

function Treno() {
  return (
    <div className="natal-treno-voo absolute left-0 top-[11vh] will-change-transform max-sm:top-[7vh]">
      <div className="natal-treno-altura">
        <div className="natal-treno-flutua max-sm:scale-[0.58] max-sm:origin-left">
          <svg aria-hidden viewBox="0 0 540 180" width={540} height={180} style={{ overflow: "visible" }}>
            <defs>
              <linearGradient id="tr-pelo" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#b57c44" />
                <stop offset="0.55" stopColor="#7d4c22" />
                <stop offset="1" stopColor="#42250f" />
              </linearGradient>
              <linearGradient id="tr-pelo-escuro" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0" stopColor="#6a3e1c" />
                <stop offset="1" stopColor="#331c0d" />
              </linearGradient>
              <linearGradient id="tr-vermelho" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#ff6a6a" />
                <stop offset="0.45" stopColor="#d4141f" />
                <stop offset="1" stopColor="#5e0310" />
              </linearGradient>
              <linearGradient id="tr-vermelho-h" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0" stopColor="#8a0a14" />
                <stop offset="0.4" stopColor="#e3242f" />
                <stop offset="1" stopColor="#7a0410" />
              </linearGradient>
              <linearGradient id="tr-ouro" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#fff1b8" />
                <stop offset="0.45" stopColor="#d9a420" />
                <stop offset="1" stopColor="#6e4a07" />
              </linearGradient>
              <linearGradient id="tr-madeira" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#8a5a2b" />
                <stop offset="1" stopColor="#4a2c12" />
              </linearGradient>
              <radialGradient id="tr-pele" cx="0.4" cy="0.35" r="0.7">
                <stop offset="0" stopColor="#ffe3cc" />
                <stop offset="1" stopColor="#d6a080" />
              </radialGradient>
              <radialGradient id="tr-barba" cx="0.4" cy="0.3" r="0.8">
                <stop offset="0" stopColor="#ffffff" />
                <stop offset="0.7" stopColor="#e9eef5" />
                <stop offset="1" stopColor="#b3c0d2" />
              </radialGradient>
              <linearGradient id="tr-saco" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#5a8a48" />
                <stop offset="1" stopColor="#1c3a18" />
              </linearGradient>
              <filter id="tr-pelo-filtro" x="-30%" y="-30%" width="160%" height="160%">
                <feTurbulence type="fractalNoise" baseFrequency="0.16" numOctaves="2" seed="3" result="r" />
                <feDisplacementMap in="SourceGraphic" in2="r" scale="3.5" xChannelSelector="R" yChannelSelector="G" />
              </filter>
              <filter id="tr-pelo-macio" x="-30%" y="-30%" width="160%" height="160%">
                <feTurbulence type="fractalNoise" baseFrequency="0.09" numOctaves="3" seed="7" result="r" />
                <feDisplacementMap in="SourceGraphic" in2="r" scale="7" xChannelSelector="R" yChannelSelector="G" />
              </filter>
              <filter id="tr-suave" x="-50%" y="-50%" width="200%" height="200%">
                <feGaussianBlur stdDeviation="2" />
              </filter>
              <filter id="tr-sombra" x="-20%" y="-30%" width="140%" height="170%">
                <feDropShadow dx="0" dy="7" stdDeviation="6" floodColor="#000" floodOpacity="0.5" />
              </filter>
              <filter id="tr-glow" x="-100%" y="-100%" width="300%" height="300%">
                <feGaussianBlur stdDeviation="2.5" />
              </filter>
            </defs>

            <g>
              {Array.from({ length: 10 }, (_, i) => (
                <circle
                  key={i}
                  className="natal-rastro"
                  cx={20 + (i % 5) * 9}
                  cy={112 + (i % 4) * 7}
                  r={1.2 + (i % 3) * 0.7}
                  fill={i % 3 === 0 ? "#ffe9a8" : "#ffffff"}
                  style={{ animationDelay: `${i * 0.19}s` }}
                  filter="url(#tr-glow)"
                />
              ))}
            </g>

            <g filter="url(#tr-sombra)">
              <g fill="none" stroke="#4a2410" strokeWidth={1.7} strokeLinecap="round">
                <path d="M 154 92 C 200 76, 260 72, 304 76" />
                <path d="M 154 92 C 220 66, 330 58, 412 66" />
              </g>
              <g fill="none" stroke="rgba(255,220,180,0.3)" strokeWidth={0.7} strokeLinecap="round">
                <path d="M 154 91 C 200 75, 260 71, 304 75" />
              </g>

              <Rena x={430} y={78} escala={0.94} atraso={0.14} lider />
              <Rena x={318} y={88} escala={1} atraso={0} />

              <g transform="translate(36 128)">
                <path d="M -8 22 C -18 22, -18 8, -6 10 L 120 10 C 136 10, 142 -4, 130 -10" fill="none" stroke="url(#tr-ouro)" strokeWidth={4.5} strokeLinecap="round" />
                <path d="M -6 10 L 120 10" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth={1.2} transform="translate(0 -1.6)" />
                <path d="M 8 10 L 8 -2 M 112 10 L 112 -2" stroke="url(#tr-ouro)" strokeWidth={3.4} strokeLinecap="round" />
                <path d="M 0 -38 C -14 -52, -4 -70, 16 -64 C 8 -54, 10 -42, 20 -36 L 22 0 L 112 0 L 116 -32 C 124 -40, 136 -34, 136 -22 C 136 -10, 128 -6, 120 -6 L 118 2 C 90 8, 44 8, 14 2 C 2 -2, -4 -18, 0 -38 Z" fill="url(#tr-vermelho)" stroke="#4a0208" strokeWidth={0.9} strokeLinejoin="round" />
                <path d="M 6 -36 C 2 -20, 8 -8, 18 -4" fill="none" stroke="rgba(255,200,200,0.4)" strokeWidth={5} strokeLinecap="round" filter="url(#tr-suave)" />
                <path d="M 104 -8 C 112 -14, 126 -14, 130 -22" fill="none" stroke="rgba(0,0,0,0.3)" strokeWidth={5} strokeLinecap="round" filter="url(#tr-suave)" />
                <path d="M 20 -36 C 50 -42, 90 -42, 116 -32" fill="none" stroke="url(#tr-ouro)" strokeWidth={3.2} strokeLinecap="round" />
                <path d="M 16 -64 C 8 -54, 10 -42, 20 -36" fill="none" stroke="url(#tr-ouro)" strokeWidth={2.6} strokeLinecap="round" />
                <path d="M 14 0 L 118 0" stroke="url(#tr-ouro)" strokeWidth={3.4} />
                <path d="M 30 -20 C 36 -30, 48 -30, 52 -20 C 56 -12, 46 -8, 42 -14 C 38 -20, 46 -24, 48 -18" fill="none" stroke="url(#tr-ouro)" strokeWidth={1.8} strokeLinecap="round" />
                <path d="M 66 -22 C 72 -32, 86 -30, 90 -20 C 94 -12, 84 -8, 80 -14 C 76 -20, 84 -24, 86 -18" fill="none" stroke="url(#tr-ouro)" strokeWidth={1.8} strokeLinecap="round" />
                <path d="M 24 -34 L 110 -30 L 110 -24 L 24 -28 Z" fill="url(#tr-madeira)" />
              </g>

              <g transform="translate(60 84)">
                <path d="M -8 20 C -18 -8, 8 -20, 26 -14 C 40 -8, 42 10, 34 22 Z" fill="url(#tr-saco)" stroke="#102a10" strokeWidth={0.8} />
                <path d="M -2 14 C 4 -2, 20 -8, 30 -4" fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth={3} strokeLinecap="round" filter="url(#tr-suave)" />
                <g transform="rotate(-12 8 -14)">
                  <rect x={0} y={-22} width={16} height={13} rx={2} fill="#e8313a" />
                  <rect x={6.5} y={-22} width={3} height={13} fill="#f4c94d" />
                  <rect x={0} y={-16.5} width={16} height={2.4} fill="#f4c94d" />
                </g>
                <g transform="rotate(10 24 -12)">
                  <rect x={16} y={-20} width={13} height={11} rx={2} fill="#2a5197" />
                  <rect x={16} y={-15.4} width={13} height={2.2} fill="#fff" />
                </g>
                <path d="M 8 -16 C 14 -26, 26 -26, 30 -16" fill="none" stroke="#b58a2e" strokeWidth={2.4} strokeLinecap="round" />
              </g>

              <g transform="translate(110 72)">
                <path d="M -14 56 C -18 34, -8 16, 6 14 C 22 12, 30 26, 28 50 Z" fill="url(#tr-vermelho-h)" stroke="#4a0208" strokeWidth={0.8} />
                <path d="M 6 14 L 6 50" stroke="#fff" strokeWidth={4.5} strokeLinecap="round" filter="url(#tr-pelo-filtro)" />
                <path d="M -16 50 L 30 50" stroke="#151515" strokeWidth={5.5} strokeLinecap="round" />
                <rect x={2} y={46} width={9} height={8} rx={1.2} fill="url(#tr-ouro)" />
                <rect x={4.5} y={48.5} width={4} height={3} rx={0.6} fill="#2a1a08" />
                <path d="M 18 24 C 30 20, 38 18, 44 12" fill="none" stroke="url(#tr-vermelho)" strokeWidth={7.5} strokeLinecap="round" />
                <circle cx={44} cy={12} r={5} fill="#fff" filter="url(#tr-pelo-filtro)" />
                <circle cx={47} cy={11} r={4} fill="#1a1a1a" />
                <path d="M 48 11 C 56 16, 64 22, 72 30" fill="none" stroke="#4a2410" strokeWidth={1.4} />
                <circle cx={6} cy={2} r={12} fill="url(#tr-pele)" />
                <ellipse cx={6} cy={-2} rx={9} ry={4} fill="rgba(255,255,255,0.18)" />
                <g filter="url(#tr-pelo-macio)">
                  <ellipse cx={7} cy={14} rx={14} ry={11} fill="url(#tr-barba)" />
                  <ellipse cx={-1} cy={10} rx={7} ry={7} fill="url(#tr-barba)" />
                  <ellipse cx={15} cy={10} rx={7} ry={7} fill="url(#tr-barba)" />
                </g>
                <ellipse cx={7} cy={22} rx={6} ry={3} fill="rgba(150,170,200,0.35)" filter="url(#tr-suave)" />
                <circle cx={1.5} cy={0.5} r={1.5} fill="#1a1a1a" />
                <circle cx={11} cy={0.5} r={1.5} fill="#1a1a1a" />
                <circle cx={2} cy={0} r={0.5} fill="#fff" />
                <circle cx={11.5} cy={0} r={0.5} fill="#fff" />
                <path d="M -2 -3 C 0 -5, 4 -5, 5 -3 M 8 -3 C 9 -5, 13 -5, 15 -3" fill="none" stroke="#f4f6f9" strokeWidth={1.6} strokeLinecap="round" />
                <circle cx={6.5} cy={5} r={2.6} fill="#f08a8a" />
                <circle cx={5.8} cy={4.3} r={0.8} fill="rgba(255,255,255,0.7)" />
                <ellipse cx={-1} cy={6} rx={3} ry={1.8} fill="rgba(255,120,120,0.35)" filter="url(#tr-suave)" />
                <ellipse cx={14} cy={6} rx={3} ry={1.8} fill="rgba(255,120,120,0.35)" filter="url(#tr-suave)" />
                <g filter="url(#tr-pelo-filtro)">
                  <ellipse cx={2} cy={8.5} rx={4.5} ry={2} fill="#fff" transform="rotate(-14 2 8.5)" />
                  <ellipse cx={11} cy={8.5} rx={4.5} ry={2} fill="#fff" transform="rotate(14 11 8.5)" />
                </g>
                <path d="M -7 -6 C -3 -20, 16 -20, 20 -6 Z" fill="url(#tr-vermelho)" />
                <path d="M -2 -14 C 2 -17, 10 -17, 14 -14" fill="none" stroke="rgba(255,200,200,0.45)" strokeWidth={2.4} strokeLinecap="round" filter="url(#tr-suave)" />
                <path d="M 8 -16 C 18 -24, 30 -18, 32 -6" fill="none" stroke="url(#tr-vermelho)" strokeWidth={6} strokeLinecap="round" />
                <ellipse cx={6.5} cy={-6} rx={15} ry={4.5} fill="#fff" filter="url(#tr-pelo-macio)" />
                <ellipse cx={6.5} cy={-7} rx={11} ry={2} fill="rgba(255,255,255,0.9)" />
                <circle cx={33} cy={-4} r={4.4} fill="#fff" filter="url(#tr-pelo-macio)" />
                <circle cx={32} cy={-5.5} r={1.6} fill="rgba(255,255,255,0.95)" />
              </g>
            </g>
          </svg>
        </div>
      </div>
    </div>
  );
}
