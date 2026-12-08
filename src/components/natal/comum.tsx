import { useEffect } from "react";
import { Pendulo, assinarTicker, criarRastreadorPonteiro } from "./fisica";
import { prefereMenosMovimento } from "./useNatalAtivo";

export const ESTILO_SVG: React.CSSProperties = { pointerEvents: "none", overflow: "visible" };
export const PEGAVEL: React.CSSProperties = { pointerEvents: "visiblePainted", cursor: "grab" };

export interface Alvo {
  pendulo: Pendulo;
  ganho: number;
  eixo?: "x" | "y";
  pivo?: [number, number];
  transformar?: (valor: number) => string;
}
export type Alvos = Record<string, Alvo>;

export function semente(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SEM_PAI: Record<string, string> = {};

export function usePendulos(
  ref: React.RefObject<SVGSVGElement>,
  alvos: Alvos,
  filhoDe: Record<string, string> = SEM_PAI,
) {
  useEffect(() => {
    const svg = ref.current;
    if (!svg) return;
    const grupos: Record<string, SVGGElement | null> = {};
    for (const nome of Object.keys(alvos)) {
      grupos[nome] = svg.querySelector(`[data-alvo="${nome}"]`);
    }
    const velAnterior: Record<string, number> = {};
    const acel: Record<string, number> = {};
    if (prefereMenosMovimento()) return;

    return assinarTicker((dt, t) => {
      for (const [nome, alvo] of Object.entries(alvos)) {
        const { pendulo } = alvo;
        const pai = filhoDe[nome];
        const externa = pai ? -(acel[pai] ?? 0) * 0.9 : 0;
        const v = pendulo.passo(dt, t, externa);
        acel[nome] = (pendulo.vel - (velAnterior[nome] ?? pendulo.vel)) / dt;
        velAnterior[nome] = pendulo.vel;
        const g = grupos[nome];
        if (!g) continue;
        if (alvo.transformar) g.setAttribute("transform", alvo.transformar(v));
        else if (alvo.pivo) g.setAttribute("transform", `rotate(${v.toFixed(3)} ${alvo.pivo[0]} ${alvo.pivo[1]})`);
      }
    });
  }, [ref, alvos, filhoDe]);

  return criarRastreadorPonteiro((nome, dx, dy) => {
    const a = alvos[nome];
    if (a) a.pendulo.impulso((a.eixo === "y" ? dy : dx) * a.ganho);
  });
}

export const PALETAS_BOLA = {
  vermelha: ["#ff9a92", "#ee3b3f", "#b3101e", "#5a0410"],
  dourada: ["#fff3c4", "#f1c452", "#b77d12", "#5e3d06"],
  verde: ["#b9f5c6", "#3fae5a", "#176b33", "#083a19"],
  azul: ["#cfe6ff", "#4a90e2", "#1f4f9c", "#0c2655"],
  prata: ["#ffffff", "#d9e1ec", "#8e9bb0", "#4a5466"],
} as const;
export type CorBola = keyof typeof PALETAS_BOLA;

export function BolaDeNatal({
  cx,
  cy,
  r,
  idBase,
  cor = "vermelha",
  semTampa = false,
}: {
  cx: number;
  cy: number;
  r: number;
  idBase: string;
  cor?: CorBola;
  semTampa?: boolean;
}) {
  const [luz, meio, escuro, borda] = PALETAS_BOLA[cor];
  return (
    <g>
      <defs>
        <radialGradient id={`${idBase}-corpo`} cx="0.36" cy="0.32" r="0.78">
          <stop offset="0" stopColor={luz} />
          <stop offset="0.28" stopColor={meio} />
          <stop offset="0.72" stopColor={escuro} />
          <stop offset="1" stopColor={borda} />
        </radialGradient>
        <radialGradient id={`${idBase}-borda`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0.78" stopColor="rgba(0,0,0,0)" />
          <stop offset="1" stopColor="rgba(0,0,20,0.5)" />
        </radialGradient>
        <radialGradient id={`${idBase}-reflexo`} cx="0.5" cy="1" r="0.7">
          <stop offset="0" stopColor="rgba(150,190,255,0.55)" />
          <stop offset="1" stopColor="rgba(150,190,255,0)" />
        </radialGradient>
        <linearGradient id={`${idBase}-ouro`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#8a6414" />
          <stop offset="0.3" stopColor="#f7df8c" />
          <stop offset="0.55" stopColor="#d7ad3c" />
          <stop offset="1" stopColor="#7d5810" />
        </linearGradient>
        <filter id={`${idBase}-blur`} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation={Math.max(0.6, r * 0.085)} />
        </filter>
      </defs>
      {!semTampa && (
        <>
          <circle cx={cx} cy={cy - r - r * 0.62} r={r * 0.17} fill="none" stroke={`url(#${idBase}-ouro)`} strokeWidth={Math.max(0.8, r * 0.075)} />
          <rect
            x={cx - r * 0.32}
            y={cy - r - r * 0.48}
            width={r * 0.64}
            height={r * 0.52}
            rx={r * 0.08}
            fill={`url(#${idBase}-ouro)`}
            stroke="#5e4208"
            strokeWidth={0.5}
          />
          {[-0.2, -0.07, 0.07, 0.2].map((k) => (
            <line key={k} x1={cx + r * k} y1={cy - r - r * 0.42} x2={cx + r * k} y2={cy - r} stroke="rgba(60,40,0,0.35)" strokeWidth={0.6} />
          ))}
        </>
      )}
      <circle cx={cx} cy={cy} r={r} fill={`url(#${idBase}-corpo)`} />
      <circle cx={cx} cy={cy} r={r} fill={`url(#${idBase}-borda)`} />
      <ellipse cx={cx} cy={cy + r * 0.55} rx={r * 0.62} ry={r * 0.3} fill={`url(#${idBase}-reflexo)`} />
      <ellipse
        cx={cx - r * 0.34}
        cy={cy - r * 0.38}
        rx={r * 0.26}
        ry={r * 0.16}
        fill="rgba(255,255,255,0.9)"
        transform={`rotate(-32 ${cx - r * 0.34} ${cy - r * 0.38})`}
        filter={`url(#${idBase}-blur)`}
      />
      <circle cx={cx - r * 0.42} cy={cy - r * 0.46} r={r * 0.07} fill="#fff" />
      <ellipse cx={cx + r * 0.45} cy={cy + r * 0.2} rx={r * 0.08} ry={r * 0.22} fill="rgba(255,255,255,0.28)" filter={`url(#${idBase}-blur)`} />
    </g>
  );
}

export type Pt = [number, number];
export const quad = (a: Pt, c: Pt, b: Pt, s: number): Pt => {
  const u = 1 - s;
  return [u * u * a[0] + 2 * u * s * c[0] + s * s * b[0], u * u * a[1] + 2 * u * s * c[1] + s * s * b[1]];
};
export const quadTangente = (a: Pt, c: Pt, b: Pt, s: number): Pt => {
  const dx = 2 * (1 - s) * (c[0] - a[0]) + 2 * s * (b[0] - c[0]);
  const dy = 2 * (1 - s) * (c[1] - a[1]) + 2 * s * (b[1] - c[1]);
  const n = Math.hypot(dx, dy) || 1;
  return [dx / n, dy / n];
};

export interface Agulha {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  cor: string;
  w: number;
}

export const VERDES_SOMBRA = ["#06230f", "#0a2f16", "#0d3a1c"];
export const VERDES = ["#124d26", "#176032", "#1d7039", "#237f42", "#2a8a49"];
export const VERDES_LUZ = ["#3da35a", "#55b86d", "#6fcb82", "#8ddc98"];

export interface OpcoesAgulhas {
  passo: number;
  compMin: number;
  compMax: number;
  afina: number;
  sInicio?: number;
  abertura?: [number, number];
  densidade?: number;
}

export function gerarAgulhas(
  rnd: () => number,
  a: Pt,
  c: Pt,
  b: Pt,
  opts: OpcoesAgulhas,
): { sombra: Agulha[]; meio: Agulha[]; luz: Agulha[] } {
  const sombra: Agulha[] = [];
  const meio: Agulha[] = [];
  const luz: Agulha[] = [];
  const [abMin, abMax] = opts.abertura ?? [38, 72];
  const densidade = opts.densidade ?? 2;
  for (let s = opts.sInicio ?? 0.04; s <= 1; s += opts.passo) {
    const [x, y] = quad(a, c, b, s);
    const [tx, ty] = quadTangente(a, c, b, s);
    const encolhe = 1 - opts.afina * s;
    for (const lado of [-1, 1]) {
      const quantas = 1 + Math.floor(rnd() * densidade);
      for (let k = 0; k < quantas; k++) {
        const ang = (lado * (abMin + rnd() * (abMax - abMin)) * Math.PI) / 180;
        const cosA = Math.cos(ang);
        const sinA = Math.sin(ang);
        const dx = tx * cosA - ty * sinA;
        const dy = tx * sinA + ty * cosA;
        const comp = (opts.compMin + rnd() * (opts.compMax - opts.compMin)) * encolhe;
        const jx = (rnd() - 0.5) * 3;
        const jy = (rnd() - 0.5) * 3;
        const agulha: Agulha = {
          x1: x + jx,
          y1: y + jy,
          x2: x + jx + dx * comp,
          y2: y + jy + dy * comp,
          cor: "",
          w: 1.1 + rnd() * 0.8,
        };
        const camada = rnd();
        if (camada < 0.3) {
          agulha.cor = VERDES_SOMBRA[Math.floor(rnd() * VERDES_SOMBRA.length)];
          sombra.push(agulha);
        } else if (camada < 0.82) {
          agulha.cor = VERDES[Math.floor(rnd() * VERDES.length)];
          meio.push(agulha);
        } else {
          agulha.cor = VERDES_LUZ[Math.floor(rnd() * VERDES_LUZ.length)];
          luz.push(agulha);
        }
      }
    }
  }
  return { sombra, meio, luz };
}

export function Agulhas({ lista, opacity }: { lista: Agulha[]; opacity?: number }) {
  return (
    <g strokeLinecap="round" opacity={opacity}>
      {lista.map((n, i) => (
        <line key={i} x1={n.x1} y1={n.y1} x2={n.x2} y2={n.y2} stroke={n.cor} strokeWidth={n.w} />
      ))}
    </g>
  );
}
