import { useRef } from "react";
import { Pendulo } from "./fisica";
import { Alvos, ESTILO_SVG, PEGAVEL, Pt, semente, usePendulos } from "./comum";
import { FestaoCanto, FestaoCantoFundo } from "./FestaoCanto";

const GORRO_PIVO: Pt = [96, 174];
const GORRO_INCLINACAO = 25;
const POMPOM_PIVO: Pt = [239, 190];

const FIOS_PELO = (() => {
  const rnd = semente(7);
  return Array.from({ length: 34 }, () => ({ t: rnd(), comp: 4 + rnd() * 5, ang: (rnd() - 0.5) * 1.2, w: 0.5 + rnd() * 0.6 }));
})();

const GORRO_POSICAO = "absolute z-20 right-[-111px] top-[-133px] origin-[32%_62%] max-sm:right-[-84px] max-sm:top-[-118px] max-sm:scale-[0.5]";

export function Gorro({ className }: { className?: string } = {}) {
  const ref = useRef<SVGSVGElement>(null);
  const alvos = useRef<Alvos>({
    gorro: { pendulo: new Pendulo({ periodo: 2.6, zeta: 0.1, idleAmp: 1.3, idlePeriodos: [4.9, 7.3], fase: 2.2, limite: 13 }), ganho: 0.35, pivo: GORRO_PIVO },
    pompom: { pendulo: new Pendulo({ periodo: 1.05, zeta: 0.08, idleAmp: 3.5, idlePeriodos: [2.9, 4.3], fase: 0.7, limite: 70 }), ganho: 1.4, pivo: POMPOM_PIVO },
  }).current;
  const eventos = usePendulos(ref, alvos, { pompom: "gorro" });

  const [ppx, ppy] = POMPOM_PIVO;
  const pomX = ppx + 2;
  const pomY = ppy + 28;

  return (
    <svg
      ref={ref}
      aria-hidden
      viewBox="0 0 300 280"
      width={255}
      height={238}
      className={className ?? GORRO_POSICAO}
      style={ESTILO_SVG}
      {...eventos}
    >
      <defs>
        <linearGradient id="natal-veludo" x1="0" y1="0" x2="1" y2="0.3">
          <stop offset="0" stopColor="#ff6b6b" />
          <stop offset="0.25" stopColor="#e3242f" />
          <stop offset="0.6" stopColor="#b5101d" />
          <stop offset="1" stopColor="#6a0310" />
        </linearGradient>
        <radialGradient id="natal-pelo-grad" cx="0.38" cy="0.32" r="0.8">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.55" stopColor="#f3f5f8" />
          <stop offset="0.85" stopColor="#d3dae4" />
          <stop offset="1" stopColor="#aab4c3" />
        </radialGradient>
        <linearGradient id="natal-faixa-grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.5" stopColor="#f4f6f9" />
          <stop offset="1" stopColor="#bcc6d4" />
        </linearGradient>
        <filter id="natal-pelo" x="-25%" y="-25%" width="150%" height="150%">
          <feTurbulence type="fractalNoise" baseFrequency="0.07" numOctaves="3" seed="4" result="ruido" />
          <feDisplacementMap in="SourceGraphic" in2="ruido" scale="9" xChannelSelector="R" yChannelSelector="G" />
        </filter>
        <filter id="natal-pelo-pompom" x="-35%" y="-35%" width="170%" height="170%">
          <feTurbulence type="fractalNoise" baseFrequency="0.09" numOctaves="3" seed="9" result="ruido" />
          <feDisplacementMap in="SourceGraphic" in2="ruido" scale="14" xChannelSelector="R" yChannelSelector="G" />
        </filter>
        <filter id="natal-dobra" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="3.2" />
        </filter>
        <filter id="natal-sombra-gorro" x="-30%" y="-30%" width="160%" height="170%">
          <feDropShadow dx="5" dy="9" stdDeviation="5" floodColor="#000" floodOpacity="0.42" />
        </filter>
      </defs>

      <g data-alvo="gorro" style={PEGAVEL} filter="url(#natal-sombra-gorro)">
        <g transform={`rotate(${GORRO_INCLINACAO} ${GORRO_PIVO[0]} ${GORRO_PIVO[1]})`}>
          <path
            d="M 68 150
               C 76 104, 96 60, 134 36
               C 160 20, 196 24, 214 52
               C 230 76, 236 120, 242 180
               L 236 192
               C 226 140, 216 104, 198 84
               C 190 100, 184 126, 190 150 Z"
            fill="url(#natal-veludo)"
            stroke="#4d020b"
            strokeWidth={0.8}
            strokeLinejoin="round"
          />
          <g filter="url(#natal-dobra)" opacity={0.55}>
            <path d="M 150 60 C 172 74, 186 104, 190 140" fill="none" stroke="#4a0008" strokeWidth={7} strokeLinecap="round" />
            <path d="M 104 92 C 112 116, 118 134, 124 148" fill="none" stroke="#5e000c" strokeWidth={6} strokeLinecap="round" />
            <path d="M 206 70 C 218 100, 226 140, 232 176" fill="none" stroke="#3b0007" strokeWidth={6} strokeLinecap="round" />
          </g>
          <path d="M 90 130 C 98 96, 112 66, 140 46" fill="none" stroke="rgba(255,200,200,0.5)" strokeWidth={6} strokeLinecap="round" filter="url(#natal-dobra)" />
          <path d="M 160 38 C 184 30, 204 42, 216 70" fill="none" stroke="rgba(255,170,170,0.4)" strokeWidth={4} strokeLinecap="round" filter="url(#natal-dobra)" />
          <path d="M 222 90 C 230 120, 234 150, 238 178" fill="none" stroke="rgba(255,170,170,0.3)" strokeWidth={3} strokeLinecap="round" filter="url(#natal-dobra)" />

          <g filter="url(#natal-pelo)">
            <rect x={52} y={136} width={154} height={42} rx={21} fill="url(#natal-faixa-grad)" />
          </g>
          <ellipse cx={95} cy={150} rx={28} ry={9} fill="rgba(255,255,255,0.95)" filter="url(#natal-dobra)" />
          <ellipse cx={160} cy={160} rx={22} ry={7} fill="rgba(255,255,255,0.6)" filter="url(#natal-dobra)" />
          <path d="M 60 170 Q 128 184 198 168" fill="none" stroke="rgba(120,135,160,0.45)" strokeWidth={5} filter="url(#natal-dobra)" />
          <g stroke="rgba(255,255,255,0.9)" strokeLinecap="round">
            {FIOS_PELO.map((f, i) => {
              const x = 56 + f.t * 146;
              const emCima = i % 2 === 0;
              const y = emCima ? 137 : 177;
              const dy = (emCima ? -1 : 1) * f.comp;
              return <line key={i} x1={x} y1={y} x2={x + Math.sin(f.ang) * f.comp} y2={y + dy} strokeWidth={f.w} />;
            })}
          </g>

          <g data-alvo="pompom" style={PEGAVEL}>
            <path d={`M${ppx} ${ppy} Q${ppx + 3} ${ppy + 8} ${pomX} ${pomY - 16}`} fill="none" stroke="#7a0412" strokeWidth={4} strokeLinecap="round" />
            <g filter="url(#natal-pelo-pompom)">
              <circle cx={pomX} cy={pomY} r={21} fill="url(#natal-pelo-grad)" />
            </g>
            <circle cx={pomX - 6} cy={pomY - 7} r={7} fill="rgba(255,255,255,0.95)" filter="url(#natal-dobra)" />
            <circle cx={pomX + 7} cy={pomY + 9} r={9} fill="rgba(130,145,170,0.35)" filter="url(#natal-dobra)" />
            <g stroke="rgba(255,255,255,0.85)" strokeLinecap="round" strokeWidth={0.7}>
              {FIOS_PELO.slice(0, 18).map((f, i) => {
                const a = f.t * Math.PI * 2;
                const x1 = pomX + Math.cos(a) * 19;
                const y1 = pomY + Math.sin(a) * 19;
                return (
                  <line
                    key={i}
                    x1={x1}
                    y1={y1}
                    x2={pomX + Math.cos(a + f.ang * 0.3) * (19 + f.comp)}
                    y2={pomY + Math.sin(a + f.ang * 0.3) * (19 + f.comp)}
                  />
                );
              })}
            </g>
          </g>
        </g>
      </g>
    </svg>
  );
}

const BENGALAS_PIVO: Pt = [80, 140];

function Bengala({ rot, id }: { rot: number; id: string }) {
  const [px, py] = BENGALAS_PIVO;
  const d = `M${px} ${py + 48} L${px} ${py - 78} C${px} ${py - 108}, ${px - 38} ${py - 108}, ${px - 38} ${py - 80} L${px - 38} ${py - 70}`;
  return (
    <g transform={`rotate(${rot} ${px} ${py})`}>
      <defs>
        <mask id={`${id}-mask`} maskUnits="userSpaceOnUse" x="-40" y="-40" width="260" height="300">
          <path d={d} fill="none" stroke="#fff" strokeWidth={14} strokeLinecap="round" />
        </mask>
      </defs>
      <g mask={`url(#${id}-mask)`}>
        <rect x={-40} y={-40} width={260} height={300} fill="url(#natal-listras)" />
        <rect x={-40} y={-40} width={260} height={300} fill="url(#natal-cilindro)" />
      </g>
      <path
        d={d}
        fill="none"
        stroke="rgba(255,255,255,0.55)"
        strokeWidth={2.4}
        strokeLinecap="round"
        transform="translate(-3.6 0)"
        filter="url(#natal-brilho-bengala)"
      />
    </g>
  );
}

function BolaDeNatalMini({ cx, cy }: { cx: number; cy: number }) {
  return (
    <g>
      <circle cx={cx} cy={cy} r={5.2} fill="url(#natal-baga)" stroke="#4a0008" strokeWidth={0.4} />
      <circle cx={cx - 1.6} cy={cy - 1.8} r={1.3} fill="rgba(255,255,255,0.9)" />
    </g>
  );
}

const BENGALAS_POSICAO = "absolute z-20 left-[-98px] bottom-[-58px] origin-[50%_70%] max-sm:left-[-50px] max-sm:bottom-[-80px] max-sm:scale-[0.65]";

export function Bengalas({ className }: { className?: string } = {}) {
  const ref = useRef<SVGSVGElement>(null);
  const alvos = useRef<Alvos>({
    bengalas: { pendulo: new Pendulo({ periodo: 2.1, zeta: 0.11, idleAmp: 0.9, idlePeriodos: [5.3, 8.1], fase: 3.1, limite: 16 }), ganho: 0.4, pivo: BENGALAS_PIVO },
  }).current;
  const eventos = usePendulos(ref, alvos);
  const [px, py] = BENGALAS_PIVO;

  return (
    <svg
      ref={ref}
      aria-hidden
      viewBox="0 0 160 200"
      width={160}
      height={200}
      className={className ?? BENGALAS_POSICAO}
      style={ESTILO_SVG}
      {...eventos}
    >
      <defs>
        <pattern id="natal-listras" width="24" height="24" patternUnits="userSpaceOnUse" patternTransform="rotate(-38)">
          <rect width="24" height="24" fill="#fbfbfb" />
          <rect width="10" height="24" fill="#d8101f" />
          <rect x="14.5" width="2.4" height="24" fill="#1b8a3f" />
        </pattern>
        <linearGradient id="natal-cilindro" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0.28" stopColor="rgba(255,255,255,0.35)" />
          <stop offset="0.5" stopColor="rgba(255,255,255,0)" />
          <stop offset="0.72" stopColor="rgba(60,0,10,0.42)" />
        </linearGradient>
        <linearGradient id="natal-folha" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#5cc46f" />
          <stop offset="0.5" stopColor="#1f8a3e" />
          <stop offset="1" stopColor="#0b4a22" />
        </linearGradient>
        <radialGradient id="natal-baga" cx="0.35" cy="0.3" r="0.8">
          <stop offset="0" stopColor="#ff8a80" />
          <stop offset="0.5" stopColor="#d81b26" />
          <stop offset="1" stopColor="#6a0310" />
        </radialGradient>
        <filter id="natal-brilho-bengala" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="0.9" />
        </filter>
        <filter id="natal-sombra-bengalas" x="-30%" y="-30%" width="160%" height="160%">
          <feDropShadow dx="4" dy="7" stdDeviation="4" floodColor="#000" floodOpacity="0.4" />
        </filter>
      </defs>
      <g data-alvo="bengalas" style={PEGAVEL} filter="url(#natal-sombra-bengalas)">
        <Bengala rot={-19} id="natal-bengala-a" />
        <Bengala rot={21} id="natal-bengala-b" />
        <g transform={`translate(${px} ${py})`}>
          <path
            d="M -4 -2 C -12 -16, -30 -16, -38 -4 L -32 -3 C -34 2, -36 8, -36 12 L -28 8 C -24 12, -16 14, -4 -2 Z"
            fill="url(#natal-folha)"
            stroke="#073a1a"
            strokeWidth={0.7}
            strokeLinejoin="round"
          />
          <path d="M -6 -2 C -14 0, -24 2, -32 6" fill="none" stroke="rgba(220,255,225,0.55)" strokeWidth={0.8} />
          <path
            d="M 4 0 C 12 -14, 30 -14, 38 -2 L 32 -1 C 34 4, 36 10, 36 14 L 28 10 C 24 14, 16 16, 4 0 Z"
            fill="url(#natal-folha)"
            stroke="#073a1a"
            strokeWidth={0.7}
            strokeLinejoin="round"
          />
          <path d="M 6 0 C 14 2, 24 4, 32 8" fill="none" stroke="rgba(220,255,225,0.55)" strokeWidth={0.8} />
          <BolaDeNatalMini cx={-4} cy={7} />
          <BolaDeNatalMini cx={5} cy={9} />
          <BolaDeNatalMini cx={1} cy={-1} />
        </g>
      </g>
    </svg>
  );
}

const NEVE_TOPO = (() => {
  const alturas = [12, 8, 13, 9, 12, 7, 12, 9, 11];
  const passo = 600 / (alturas.length - 1);
  let d = `M0 18 L0 ${alturas[0]}`;
  for (let i = 1; i < alturas.length; i++) {
    const x0 = (i - 1) * passo;
    const x1 = i * passo;
    d += ` C${x0 + passo / 2} ${alturas[i - 1]}, ${x1 - passo / 2} ${alturas[i]}, ${x1} ${alturas[i]}`;
  }
  return `${d} L600 18 Z`;
})();

const BRILHOS_NEVE = (() => {
  const rnd = semente(99);
  return Array.from({ length: 26 }, () => ({ x: rnd() * 600, y: 10 + rnd() * 9, r: 0.5 + rnd() * 0.7 }));
})();

export function NeveNoTopo() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 600 22"
      preserveAspectRatio="none"
      className="pointer-events-none absolute left-1 right-1 z-10"
      style={{ top: -8, height: 22, width: "calc(100% - 8px)" }}
    >
      <defs>
        <filter id="natal-neve-blur" x="-5%" y="-50%" width="110%" height="200%">
          <feGaussianBlur stdDeviation="1.4" />
        </filter>
        <linearGradient id="natal-neve-topo" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.7" stopColor="#f4f8fd" />
          <stop offset="1" stopColor="#d6e2f0" />
        </linearGradient>
      </defs>
      <path d={NEVE_TOPO} fill="#8fa6c2" transform="translate(0 2.5)" opacity={0.45} filter="url(#natal-neve-blur)" />
      <path d={NEVE_TOPO} fill="url(#natal-neve-topo)" />
      <g fill="#fff">
        {BRILHOS_NEVE.map((b, i) => (
          <circle key={i} cx={b.x} cy={b.y} r={b.r} />
        ))}
      </g>
    </svg>
  );
}

export function EnfeitesCard() {
  return (
    <>
      <FestaoCantoFundo largura={250} />
      <NeveNoTopo />
      <FestaoCanto largura={250} />
      <Gorro />
      <Bengalas />
    </>
  );
}
