import { cn } from "@/lib/utils";

interface MicroProps {
  className?: string;
  invertido?: boolean;
  rotuloAcessivel: string;
}

export function EscalaDePontos({
  valor,
  maximo = 100,
  className,
  invertido = false,
  rotuloAcessivel,
}: MicroProps & { valor: number | null; maximo?: number }) {
  const largura = 92;
  const altura = 26;
  const nos = 5;
  const fracao = valor === null ? 0 : Math.min(1, Math.max(0, valor / maximo));
  const ativos = valor === null ? 0 : Math.max(1, Math.round(fracao * nos));
  const apagado = invertido ? "rgba(255,255,255,0.28)" : "rgba(0,0,0,0.16)";

  return (
    <svg
      width={largura}
      height={altura}
      viewBox={`0 0 ${largura} ${altura}`}
      className={cn("overflow-visible", className)}
      role="img"
      aria-label={rotuloAcessivel}
    >
      <line
        x1={8}
        y1={altura / 2}
        x2={largura - 8}
        y2={altura / 2}
        stroke={apagado}
        strokeWidth={1}
      />
      {Array.from({ length: nos }).map((_, i) => {
        const x = 8 + (i * (largura - 16)) / (nos - 1);
        const raio = 2.5 + i * 0.9;
        const aceso = i < ativos;
        return (
          <circle
            key={i}
            cx={x}
            cy={altura / 2}
            r={raio}
            fill={aceso ? "var(--tal-warm)" : invertido ? "#0d0d0d" : "#ffffff"}
            stroke={aceso ? "var(--tal-warm)" : apagado}
            strokeWidth={1}
          />
        );
      })}
    </svg>
  );
}

export function BarrasMinimas({
  serie,
  className,
  invertido = false,
  rotuloAcessivel,
}: MicroProps & { serie: number[] }) {
  const barras = serie.slice(-8);
  const largura = 76;
  const altura = 30;
  const maximo = Math.max(...barras, 1);
  const passo = barras.length > 1 ? (largura - 2.5) / (barras.length - 1) : 0;
  const cor = invertido ? "rgba(255,255,255,0.78)" : "var(--tal-ink)";

  return (
    <svg
      width={largura}
      height={altura}
      viewBox={`0 0 ${largura} ${altura}`}
      className={cn("overflow-visible", className)}
      role="img"
      aria-label={rotuloAcessivel}
    >
      {barras.map((v, i) => {
        const h = Math.max(2.5, (v / maximo) * (altura - 4));
        const x = 1.25 + i * passo;
        return (
          <line
            key={i}
            x1={x}
            y1={altura - 1.25}
            x2={x}
            y2={altura - h}
            stroke={cor}
            strokeWidth={2.5}
            strokeLinecap="round"
            opacity={i === barras.length - 1 ? 1 : 0.42}
          />
        );
      })}
    </svg>
  );
}

function caminhoSuave(pontos: { x: number; y: number }[]): string {
  if (pontos.length === 0) return "";
  if (pontos.length < 3) {
    return pontos.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");
  }
  let d = `M ${pontos[0].x} ${pontos[0].y}`;
  for (let i = 0; i < pontos.length - 1; i++) {
    const p0 = pontos[Math.max(0, i - 1)];
    const p1 = pontos[i];
    const p2 = pontos[i + 1];
    const p3 = pontos[Math.min(pontos.length - 1, i + 2)];
    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${c1x.toFixed(2)} ${c1y.toFixed(2)}, ${c2x.toFixed(2)} ${c2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  return d;
}

export function CurvaComPicos({
  serie,
  className,
  invertido = false,
  rotuloAcessivel,
}: MicroProps & { serie: number[] }) {
  const largura = 86;
  const altura = 32;
  const dados = serie.length > 0 ? serie : [0];
  const maximo = Math.max(...dados);
  const minimo = Math.min(...dados);
  const amplitude = maximo - minimo || 1;
  const passo = dados.length > 1 ? (largura - 6) / (dados.length - 1) : 0;

  const pontos = dados.map((v, i) => ({
    x: 3 + i * passo,
    y: altura - 3 - ((v - minimo) / amplitude) * (altura - 8),
  }));

  const picos = pontos.filter((_, i) => {
    if (i === 0 || i === dados.length - 1) return false;
    return dados[i] >= dados[i - 1] && dados[i] >= dados[i + 1] && dados[i] === maximo;
  });

  const cor = invertido ? "rgba(255,255,255,0.85)" : "var(--tal-slate)";

  return (
    <svg
      width={largura}
      height={altura}
      viewBox={`0 0 ${largura} ${altura}`}
      className={cn("overflow-visible", className)}
      role="img"
      aria-label={rotuloAcessivel}
    >
      <path
        d={caminhoSuave(pontos)}
        fill="none"
        stroke={cor}
        strokeWidth={1.5}
        strokeLinecap="round"
      />
      {(picos.length > 0 ? picos : pontos.slice(-1)).map((p, i) => (
        <circle key={i} cx={p.x} cy={p.y} r={2.4} fill={cor} />
      ))}
    </svg>
  );
}

export function MatrizDePontos({
  total,
  ativos,
  className,
  invertido = false,
  rotuloAcessivel,
}: MicroProps & { total: number; ativos: number }) {
  const colunas = Math.max(1, Math.ceil(Math.min(total, 24) / 2));
  const celulas = Math.min(total, 24);
  const acesos = Math.max(0, Math.min(celulas, ativos));
  const apagado = invertido ? "rgba(255,255,255,0.26)" : "rgba(0,0,0,0.16)";
  const aceso = invertido ? "#ffffff" : "var(--tal-ink)";

  return (
    <div
      className={cn("inline-grid gap-[3px]", className)}
      style={{ gridTemplateColumns: `repeat(${colunas}, 4px)` }}
      role="img"
      aria-label={rotuloAcessivel}
    >
      {Array.from({ length: celulas }).map((_, i) => (
        <span
          key={i}
          className="block h-1 w-1 rounded-full"
          style={{ background: i < acesos ? aceso : apagado }}
        />
      ))}
    </div>
  );
}

export function BarraDeProporcao({
  valor,
  meta,
  className,
  invertido = false,
  rotuloAcessivel,
}: MicroProps & { valor: number; meta?: number }) {
  const largura = Math.min(100, Math.max(0, valor));
  return (
    <div
      className={cn(
        "relative h-1.5 w-full overflow-hidden rounded-full",
        invertido ? "bg-white/20" : "bg-black/[0.08]",
        className,
      )}
      role="img"
      aria-label={rotuloAcessivel}
    >
      <span
        className="absolute inset-y-0 left-0 rounded-full"
        style={{ width: `${largura}%`, background: "var(--tal-warm)" }}
      />
      {meta !== undefined && (
        <span
          className="absolute inset-y-0 w-[2px]"
          style={{
            left: `${Math.min(100, Math.max(0, meta))}%`,
            background: invertido ? "#ffffff" : "var(--tal-ink)",
          }}
        />
      )}
    </div>
  );
}
