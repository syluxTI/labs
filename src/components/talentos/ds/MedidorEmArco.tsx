import { cn } from "@/lib/utils";

interface MedidorEmArcoProps {
  valor: number | null;
  minimo?: number;
  maximo?: number;
  tamanho?: number;
  faixas?: { ate: number; cor: string }[];
  className?: string;
  rotuloAcessivel: string;
  invertido?: boolean;
}

function pontoNoArco(cx: number, cy: number, raio: number, fracao: number) {
  const angulo = Math.PI * (1 - Math.min(1, Math.max(0, fracao)));
  return { x: cx + raio * Math.cos(angulo), y: cy - raio * Math.sin(angulo) };
}

function arco(cx: number, cy: number, raio: number, de: number, ate: number) {
  const inicio = pontoNoArco(cx, cy, raio, de);
  const fim = pontoNoArco(cx, cy, raio, ate);
  return `M ${inicio.x.toFixed(2)} ${inicio.y.toFixed(2)} A ${raio} ${raio} 0 0 1 ${fim.x.toFixed(2)} ${fim.y.toFixed(2)}`;
}

export function MedidorEmArco({
  valor,
  minimo = 0,
  maximo = 100,
  tamanho = 148,
  faixas,
  className,
  rotuloAcessivel,
  invertido = false,
}: MedidorEmArcoProps) {
  const largura = tamanho;
  const altura = tamanho / 2 + 14;
  const cx = largura / 2;
  const cy = altura - 10;
  const raio = largura / 2 - 10;

  const amplitude = maximo - minimo;
  const fracao =
    valor === null || amplitude <= 0
      ? 0
      : Math.min(1, Math.max(0, (valor - minimo) / amplitude));

  const trilha = invertido ? "rgba(255,255,255,0.25)" : "rgba(0,0,0,0.14)";
  const corAtiva =
    faixas?.find((f) => fracao * 100 <= f.ate)?.cor ??
    faixas?.at(-1)?.cor ??
    "var(--tal-warm)";

  const ponteiro = pontoNoArco(cx, cy, raio - 12, fracao);

  return (
    <svg
      width={largura}
      height={altura}
      viewBox={`0 0 ${largura} ${altura}`}
      className={cn("overflow-visible", className)}
      role="img"
      aria-label={rotuloAcessivel}
    >
      <path d={arco(cx, cy, raio, 0, 1)} fill="none" stroke={trilha} strokeWidth={1.5} />
      {valor !== null && fracao > 0 && (
        <path
          d={arco(cx, cy, raio, 0, fracao)}
          fill="none"
          stroke={corAtiva}
          strokeWidth={4}
          strokeLinecap="round"
        />
      )}
      {valor !== null && (
        <>
          <line
            x1={cx}
            y1={cy}
            x2={ponteiro.x}
            y2={ponteiro.y}
            stroke={invertido ? "#ffffff" : "var(--tal-ink)"}
            strokeWidth={1.25}
            strokeLinecap="round"
          />
          <circle
            cx={cx}
            cy={cy}
            r={2.5}
            fill={invertido ? "#ffffff" : "var(--tal-ink)"}
          />
        </>
      )}
    </svg>
  );
}
