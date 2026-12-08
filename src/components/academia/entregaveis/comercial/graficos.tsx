import { useEffect, useRef, type ReactNode } from "react";
import type { EtapaDoFunil, PontoDoRitmo } from "@/lib/academia/comercial/engine";
import { N, PCT, R$, dataCurta } from "@/lib/academia/comercial/engine";
import { carregarAnime, semMovimento } from "./animacoes";

export const Vazio = ({ children }: { children: ReactNode }) => (
  <div className="empty">{children}</div>
);

function escala(maximo: number) {
  if (maximo <= 0) return 1;
  const magnitude = Math.pow(10, Math.floor(Math.log10(maximo)));
  const passo = Math.ceil(maximo / magnitude / 0.2) * 0.2 * magnitude;
  return passo || maximo;
}

interface FunilProps {
  etapas: EtapaDoFunil[];
}

export function Funil({ etapas }: FunilProps) {
  const raiz = useRef<HTMLDivElement>(null);
  const topo = etapas[0]?.quantidade ?? 0;
  const chave = etapas.map((e) => e.quantidade).join("|");

  useEffect(() => {
    const no = raiz.current;
    if (!no || semMovimento()) return;
    const barras = no.querySelectorAll<HTMLElement>("[data-barra]");
    if (!barras.length) return;

    let vivo = true;
    carregarAnime().then(({ animate, stagger }) => {
      if (!vivo) return;
      animate(barras, {
        scaleX: [0.001, 1],
        opacity: [0, 1],
        duration: 900,
        ease: "outExpo",
        delay: stagger(70),
      });
    });
    return () => {
      vivo = false;
    };
  }, [chave]);

  if (!topo) return <Vazio>Lance leads e ligações para o funil aparecer.</Vazio>;

  return (
    <div className="funil" ref={raiz}>
      {etapas.map((etapa, i) => {
        const largura = Math.max(6, (etapa.quantidade / topo) * 100);
        return (
          <div className="funil-linha" key={etapa.chave}>
            <div className="funil-rot">
              <b>{etapa.rotulo}</b>
              <span>{etapa.legenda}</span>
            </div>
            <div className="funil-trilho">
              <i
                data-barra
                className={`funil-barra f${i + 1}`}
                style={{ width: `${largura}%` }}
              />
              <span className="funil-num" data-calc={`funil.${etapa.chave}`}>
                {N(etapa.quantidade)}
              </span>
            </div>
            <div className="funil-conv">
              {etapa.conversao === null ? "—" : PCT(etapa.conversao)}
            </div>
          </div>
        );
      })}
    </div>
  );
}

interface BarrasProps {
  itens: { rotulo: string; valor: number; tom: string }[];
  referencia?: number;
}

export function Barras({ itens, referencia }: BarrasProps) {
  const valores = itens.map((i) => i.valor).filter((v) => Number.isFinite(v));
  const maximo = Math.max(0, ...valores, referencia ?? 0);
  if (!maximo) return <Vazio>Defina a meta e lance o faturamento.</Vazio>;

  const teto = escala(maximo);
  const L = 64;
  const R = 12;
  const T = 16;
  const B = 34;
  const W = 520;
  const H = 240;
  const iw = W - L - R;
  const ih = H - T - B;
  const larguraBarra = Math.min(72, (iw / itens.length) * 0.56);
  const y = (v: number) => T + ih - (v / teto) * ih;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Meta, realizado e tendência">
      {[0, 0.25, 0.5, 0.75, 1].map((f) => (
        <g key={f}>
          <line className="gl" x1={L} x2={W - R} y1={y(teto * f)} y2={y(teto * f)} />
          <text className="ax" x={L - 8} y={y(teto * f) + 4} textAnchor="end">
            {R$(teto * f)}
          </text>
        </g>
      ))}
      {referencia > 0 && (
        <line className="ref" x1={L} x2={W - R} y1={y(referencia)} y2={y(referencia)} />
      )}
      {itens.map((item, i) => {
        const centro = L + (iw / itens.length) * (i + 0.5);
        const altura = Math.max(0, T + ih - y(item.valor));
        return (
          <g key={item.rotulo}>
            <rect
              className={`bar ${item.tom}`}
              x={centro - larguraBarra / 2}
              y={y(item.valor)}
              width={larguraBarra}
              height={altura}
              rx={4}
            />
            <text className="vl" x={centro} y={y(item.valor) - 6} textAnchor="middle">
              {R$(item.valor)}
            </text>
            <text className="ax" x={centro} y={H - 12} textAnchor="middle">
              {item.rotulo}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

interface RitmoProps {
  serie: PontoDoRitmo[];
  meta: number;
}

export function Ritmo({ serie, meta }: RitmoProps) {
  const traco = useRef<SVGPathElement>(null);

  useEffect(() => {
    const no = traco.current;
    if (!no || semMovimento() || typeof no.getTotalLength !== "function") return;
    const comprimento = no.getTotalLength();
    if (!comprimento) return;

    let vivo = true;
    carregarAnime().then(({ animate }) => {
      if (!vivo) return;
      animate(no, {
        strokeDasharray: [`0 ${comprimento}`, `${comprimento} ${comprimento}`],
        duration: 1100,
        ease: "inOutQuad",
      });
    });
    return () => {
      vivo = false;
    };
  }, [serie]);

  if (serie.length < 2) return <Vazio>Escolha o mês e a meta para ver o ritmo.</Vazio>;

  const teto = escala(Math.max(meta, ...serie.map((p) => Math.max(p.realizado, p.ideal))));
  const L = 64;
  const R = 12;
  const T = 16;
  const B = 34;
  const W = 520;
  const H = 240;
  const iw = W - L - R;
  const ih = H - T - B;
  const x = (i: number) => L + (iw * i) / (serie.length - 1);
  const y = (v: number) => T + ih - (v / teto) * ih;

  const decorridos = serie.filter((p) => p.decorrido);
  const caminho = (pontos: PontoDoRitmo[], campo: "realizado" | "ideal") =>
    pontos.map((p, i) => `${i ? "L" : "M"}${x(serie.indexOf(p))} ${y(p[campo])}`).join(" ");

  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Ritmo acumulado contra o ritmo ideal">
      {[0, 0.5, 1].map((f) => (
        <g key={f}>
          <line className="gl" x1={L} x2={W - R} y1={y(teto * f)} y2={y(teto * f)} />
          <text className="ax" x={L - 8} y={y(teto * f) + 4} textAnchor="end">
            {R$(teto * f)}
          </text>
        </g>
      ))}
      <path className="linha ideal" d={caminho(serie, "ideal")} fill="none" />
      {decorridos.length > 1 && (
        <path ref={traco} className="linha real" d={caminho(decorridos, "realizado")} fill="none" />
      )}
      {decorridos.length > 0 && (
        <circle
          className="ponta"
          cx={x(serie.indexOf(decorridos[decorridos.length - 1]))}
          cy={y(decorridos[decorridos.length - 1].realizado)}
          r={4}
        />
      )}
      <text className="ax" x={L} y={H - 12} textAnchor="start">
        {dataCurta(serie[0].data)}
      </text>
      <text className="ax" x={W - R} y={H - 12} textAnchor="end">
        {dataCurta(serie[serie.length - 1].data)}
      </text>
    </svg>
  );
}
