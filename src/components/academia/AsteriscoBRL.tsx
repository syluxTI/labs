import { cn } from "@/lib/utils";

/**
 * O asterisco da BRL, em contorno.
 *
 * POR QUE É SVG E NÃO A IMAGEM. O asterisco existe no repositório como
 * `src/assets/vanguard-asterisk.webp` — 6032×6000, bordô, com transparência.
 * Dela dá para tirar halo (`drop-shadow`, como o símbolo da travessia faz) ou
 * silhueta cheia (`mask-image`, como a página de Consultorias faz), mas **não
 * um contorno**: não há como pedir a uma imagem que desenhe só a borda do
 * desenho. Como aqui ele aparece grande e vazado, precisa ser vetor.
 *
 * DE ONDE SAEM OS NÚMEROS. Foram medidos na própria arte, não estimados. A
 * silhueta é a UNIÃO DE CINCO BARRAS retangulares cruzando o centro a cada 36°,
 * de pontas chatas e mesmo comprimento, com `meia-largura / raio = 0,151`.
 * Confirmado traçando a borda da arte por 3600 raios: as arestas são retas e os
 * entalhes caem exatamente na bissetriz entre duas pontas, a `w / sen(18°)` do
 * centro. O caminho abaixo é a união exata — 30 vértices, 3 por ponta (os dois
 * cantos da ponta e o entalhe seguinte).
 *
 * O caminho é o CONTORNO DA UNIÃO, e é por isso que ele é um `path` só. Cinco
 * retângulos com `stroke` desenhariam também as arestas internas do cruzamento,
 * e o asterisco viraria uma teia.
 *
 * Os pequenos desvios entre a arte traçada e este polígono (décimos de
 * unidade, e só em alguns braços) são irregularidades do próprio logo. Aqui vale
 * a forma simétrica: vazado e girando, qualquer assimetria vira trepidação.
 */

/** 30 vértices: por braço, os dois cantos da ponta e o entalhe até o próximo. */
const CONTORNO =
  "M -7.473 -49.438 L 7.473 -49.438 L 7.473 -22.999 L 23.014 -44.389 L 35.105 -35.604 " +
  "L 19.564 -14.214 L 44.710 -22.384 L 49.328 -8.170 L 24.182 0.000 L 49.328 8.170 " +
  "L 44.710 22.384 L 19.564 14.214 L 35.105 35.604 L 23.014 44.389 L 7.473 22.999 " +
  "L 7.473 49.438 L -7.473 49.438 L -7.473 22.999 L -23.014 44.389 L -35.105 35.604 " +
  "L -19.564 14.214 L -44.710 22.384 L -49.328 8.170 L -24.182 0.000 L -49.328 -8.170 " +
  "L -44.710 -22.384 L -19.564 -14.214 L -35.105 -35.604 L -23.014 -44.389 L -7.473 -22.999 Z";

interface AsteriscoBRLProps {
  className?: string;
  /**
   * Espessura do traço, em PIXELS DE TELA — não em unidades do viewBox.
   *
   * `vector-effect: non-scaling-stroke` no path: sem isso, um asterisco de
   * 500px de largura multiplicaria o traço por ~5 e o contorno viraria um
   * borrão grosso. Assim ele continua um fio fino em qualquer tamanho.
   */
  espessura?: number;
}

export function AsteriscoBRL({ className, espessura = 1.5 }: AsteriscoBRLProps) {
  return (
    <svg
      viewBox="-52 -52 104 104"
      fill="none"
      aria-hidden="true"
      focusable="false"
      // A cor vem de `currentColor` para o asterisco seguir o token de quem o
      // monta, em vez de trazer o bordô do Vanguard para dentro da Academia.
      className={cn("h-full w-full", className)}
    >
      <path
        d={CONTORNO}
        stroke="currentColor"
        strokeWidth={espessura}
        strokeLinejoin="miter"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
