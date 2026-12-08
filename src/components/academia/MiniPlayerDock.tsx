import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { GripVertical, Maximize2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  alturaDe,
  gravarJanela,
  janelaInicial,
  lerJanela,
  prenderNaTela,
  redimensionar,
  type Direcao,
  type Janela,
} from "@/lib/academia/janela-flutuante";

/**
 * O berço do vídeo da aula: em fluxo na página, ou flutuando como uma janelinha
 * que o aluno move e redimensiona.
 *
 * ⚠️ Existe para NÃO desmontar o player. Mover um `<iframe>` de lugar no DOM —
 * trocar de rota, mandar para um portal, renderizar em outro galho — faz o
 * navegador recarregar o documento de dentro dele, e o vídeo volta para o
 * segundo zero. Como a ideia toda é o aluno responder a atividade **enquanto**
 * assiste, reiniciar o vídeo mataria o recurso.
 *
 * A saída é esta: o iframe fica sempre no mesmo lugar da árvore React, e o que
 * muda são as classes e o `style` deste container. Arrastar e redimensionar
 * mexem em `left`/`top`/`width` do berço — nunca na posição do iframe na
 * árvore.
 *
 * Por isso este componente recebe `children` e não renderiza player nenhum: se
 * ele criasse o player, quem o usasse em dois lugares teria dois players — e a
 * armadilha voltaria pela porta dos fundos.
 */

/**
 * As oito alças.
 *
 * Medidas no navegador, as bordas tinham 6px e os cantos 12px — fino demais
 * para o ponteiro acertar sem mirar. Um redimensionamento que exige pontaria
 * lê como "não dá para redimensionar", que foi exatamente o relato. Bordas de
 * 12px e cantos de 20px se pegam sem procurar, e continuam invisíveis: quem
 * anuncia é o cursor.
 */
const ALCAS: { dir: Direcao; classe: string; cursor: string }[] = [
  { dir: "n", classe: "left-5 right-5 -top-1 h-3", cursor: "ns-resize" },
  { dir: "s", classe: "left-5 right-5 -bottom-1 h-3", cursor: "ns-resize" },
  { dir: "o", classe: "top-5 bottom-5 -left-1 w-3", cursor: "ew-resize" },
  { dir: "e", classe: "top-5 bottom-5 -right-1 w-3", cursor: "ew-resize" },
  { dir: "no", classe: "-left-1 -top-1 h-6 w-6", cursor: "nwse-resize" },
  { dir: "ne", classe: "-right-1 -top-1 h-6 w-6", cursor: "nesw-resize" },
  { dir: "so", classe: "-bottom-1 -left-1 h-6 w-6", cursor: "nesw-resize" },
  { dir: "se", classe: "-bottom-1 -right-1 h-6 w-6", cursor: "nwse-resize" },
];

const viewportAtual = () => ({ largura: window.innerWidth, altura: window.innerHeight });

/**
 * No celular a janelinha flutuante não serve.
 *
 * Medido num viewport de 375px: o dock de 304px ocupa 81% da largura da tela —
 * ele cobre justamente a atividade que o aluno precisa responder ao lado do
 * vídeo. E arrastar um vídeo com o dedo pela tela briga com a rolagem da
 * página, que é o gesto que o dedo realmente quer fazer ali.
 *
 * Abaixo de 640px o vídeo vira uma barra ancorada no rodapé, ocupando a
 * largura toda: o padrão que todo player de celular usa, e que deixa a tela
 * inteira acima livre para a atividade. Sem arrastar e sem redimensionar.
 */
const CELULAR = "(max-width: 639px)";

function useCelular() {
  const [celular, setCelular] = useState(
    () => typeof window !== "undefined" && window.matchMedia(CELULAR).matches,
  );
  useEffect(() => {
    const mq = window.matchMedia(CELULAR);
    const aoMudar = (e: MediaQueryListEvent) => setCelular(e.matches);
    mq.addEventListener("change", aoMudar);
    setCelular(mq.matches);
    return () => mq.removeEventListener("change", aoMudar);
  }, []);
  return celular;
}

export function MiniPlayerDock({
  reduzido,
  onExpandir,
  titulo,
  onFechar,
  children,
}: {
  reduzido: boolean;
  /** Chamado pelo botão de voltar ao tamanho normal. */
  onExpandir: () => void;
  /** Aparece na barrinha do modo reduzido. */
  titulo?: string;
  /** Some com o vídeo. Sem isto, o X não aparece. */
  onFechar?: () => void;
  children: React.ReactNode;
}) {
  const celular = useCelular();
  const cabecalhoRef = useRef<HTMLDivElement>(null);
  const [alturaCabecalho, setAlturaCabecalho] = useState(30);
  const [janela, setJanela] = useState<Janela | null>(null);
  // Espelho da janela para o fim do gesto ler. Ler pelo `setJanela(j => ...)`
  // seria efeito colateral dentro de um updater de estado — o React pode
  // executá-lo duas vezes (StrictMode), e a gravação aconteceria em dobro.
  const janelaRef = useRef<Janela | null>(null);
  const aplicar = useCallback((j: Janela) => {
    janelaRef.current = j;
    setJanela(j);
  }, []);
  // Enquanto o gesto corre, a transição de CSS precisa sair do caminho: com ela
  // ligada a janela persegue o cursor com 300ms de atraso e o arraste fica
  // elástico.
  const [emGesto, setEmGesto] = useState(false);

  // A altura real da barrinha, medida em vez de chumbada: ela muda com a fonte
  // e com o zoom do navegador, e a conta da altura total depende dela.
  useLayoutEffect(() => {
    if (!reduzido || !cabecalhoRef.current) return;
    const h = cabecalhoRef.current.getBoundingClientRect().height;
    if (h > 0) setAlturaCabecalho(h);
  }, [reduzido]);

  // Ao reduzir, retoma onde o aluno deixou. `prenderNaTela` roda sempre na
  // leitura: a posição pode ter sido guardada num monitor maior, e sem isso a
  // janela reabriria fora da tela — sem a barra de arrastar ao alcance, não
  // haveria como trazê-la de volta.
  useEffect(() => {
    if (!reduzido || celular) return;
    const vp = viewportAtual();
    const guardada = lerJanela();
    aplicar(guardada ? prenderNaTela(guardada, vp, alturaCabecalho) : janelaInicial(vp, alturaCabecalho));
  }, [reduzido, celular, alturaCabecalho, aplicar]);

  // Encolher a janela do navegador também pode deixar o vídeo fora da tela.
  useEffect(() => {
    if (!reduzido || celular) return;
    const aoRedimensionar = () => {
      if (janelaRef.current) aplicar(prenderNaTela(janelaRef.current, viewportAtual(), alturaCabecalho));
    };
    window.addEventListener("resize", aoRedimensionar);
    return () => window.removeEventListener("resize", aoRedimensionar);
  }, [reduzido, celular, alturaCabecalho, aplicar]);

  /**
   * Um gesto de ponteiro, de arraste ou de borda.
   *
   * `setPointerCapture` é o que faz isso funcionar sobre o vídeo. Sem ele, no
   * instante em que o cursor passa por cima do `<iframe>` os eventos vão para o
   * documento DE DENTRO dele e o arraste morre no meio — o defeito clássico de
   * arrastar qualquer coisa por cima de um iframe.
   */
  const iniciarGesto = useCallback(
    (e: React.PointerEvent, direcao: Direcao | "mover") => {
      if (e.button !== 0 || !janela) return;
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);

      const partida = { x: e.clientX, y: e.clientY };
      const inicial = janela;
      const vp = viewportAtual();
      setEmGesto(true);

      const alvo = e.currentTarget;
      const mover = (ev: PointerEvent) => {
        const dx = ev.clientX - partida.x;
        const dy = ev.clientY - partida.y;
        aplicar(
          direcao === "mover"
            ? prenderNaTela({ ...inicial, x: inicial.x + dx, y: inicial.y + dy }, vp, alturaCabecalho)
            : redimensionar(inicial, direcao, dx, dy, vp, alturaCabecalho),
        );
      };
      const soltar = () => {
        setEmGesto(false);
        alvo.removeEventListener("pointermove", mover);
        alvo.removeEventListener("pointerup", soltar);
        alvo.removeEventListener("pointercancel", soltar);
        // Grava no fim do gesto, e não a cada quadro: são dezenas de escritas
        // síncronas por segundo em algo que só precisa do valor final.
        if (janelaRef.current) gravarJanela(janelaRef.current);
      };
      alvo.addEventListener("pointermove", mover);
      alvo.addEventListener("pointerup", soltar);
      alvo.addEventListener("pointercancel", soltar);
    },
    [janela, alturaCabecalho, aplicar],
  );

  const flutuando = reduzido && !celular && janela;
  const naBarra = reduzido && celular;

  return (
    // DUAS CAIXAS, e a separação tem motivo medido.
    //
    // A de fora POSICIONA e não recorta nada; a de dentro RECORTA o vídeo nos
    // cantos arredondados. Quando as duas eram a mesma, as alças de
    // redimensionar ficavam dentro do `overflow-hidden` e, pior, dentro do
    // `rounded-xl`: o `border-radius` também recorta o hit-test, então a 3px da
    // quina o clique ATRAVESSAVA a janela e acertava a página atrás. Só ~10px
    // para dentro é que pegava — e a quina é exatamente onde se mira para
    // redimensionar. Era isso o "não consigo redimensionar".
    //
    // A estrutura é idêntica nos dois modos de propósito: mudar o aninhamento
    // entre reduzido e normal reparentaria o <iframe> e recarregaria o vídeo.
    <div
      className={cn(
        !reduzido && "relative",
        // `z-50` para ficar sobre o conteúdo da atividade.
        reduzido && "fixed z-50",
        naBarra && "inset-x-0 bottom-0",
        !emGesto && "transition-[width,height,left,top] duration-300",
      )}
      style={
        flutuando
          ? {
              left: janela.x,
              top: janela.y,
              width: janela.largura,
              height: alturaDe(janela.largura, alturaCabecalho),
            }
          : undefined
      }
    >
      <div
        className={cn(
          "h-full",
          reduzido && "overflow-hidden border border-border bg-card shadow-2xl",
          // No celular, barra colada no rodapé ocupando a largura toda; no
          // desktop, janelinha arredondada solta na tela.
          naBarra && "rounded-t-xl border-x-0 border-b-0",
          flutuando && "rounded-xl",
        )}
      >
      {reduzido && (
        <div
          ref={cabecalhoRef}
          // Na barra do celular não há arraste: o dedo que desliza ali quer
          // rolar a atividade, não mudar o vídeo de lugar.
          onPointerDown={naBarra ? undefined : (e) => iniciarGesto(e, "mover")}
          className={cn(
            "flex select-none items-center justify-between gap-2 border-b border-border bg-card px-3",
            // `touch-none` só no desktop: no celular ele impediria a rolagem.
            naBarra ? "py-2" : "cursor-grab touch-none py-1.5 active:cursor-grabbing",
          )}
        >
          {/* A pega. A barra sempre arrastou, mas só o `cursor: grab` dizia
              isso — e cursor só aparece depois de já estar em cima. Sem uma
              pista visível, "dá para arrastar" vira segredo. No celular ela
              some junto com o arraste. */}
          {!naBarra && (
            <GripVertical className="h-4 w-4 shrink-0 text-muted-foreground/60" aria-hidden />
          )}
          <span className="min-w-0 flex-1 truncate text-xs font-medium text-foreground/80">
            {titulo ?? "Aula"}
          </span>
          {onFechar && (
            <button
              type="button"
              onClick={onFechar}
              onPointerDown={(e) => e.stopPropagation()}
              aria-label="Fechar o vídeo"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground sm:h-7 sm:w-7"
            >
              <X className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onExpandir}
            // O botão vive dentro da área de arraste: sem isto, apertá-lo
            // começaria um arraste e o clique nunca aconteceria.
            onPointerDown={(e) => e.stopPropagation()}
            aria-label="Voltar o vídeo ao tamanho normal"
            // 36px de alvo no celular: medido, este botão tinha 22x22 — perto
            // do limite do que um polegar acerta, e ele é a única saída do modo
            // reduzido.
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground sm:h-7 sm:w-7"
          >
            <Maximize2 className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
          </button>
        </div>
      )}

      {children}
      </div>

      {flutuando &&
        ALCAS.map(({ dir, classe, cursor }) => (
          <div
            key={dir}
            role="presentation"
            onPointerDown={(e) => iniciarGesto(e, dir)}
            style={{ cursor }}
            // Ficam POR CIMA do vídeo (`z-10`): o iframe pinta sobre tudo que
            // estiver abaixo dele na ordem do DOM, e alças atrás do vídeo não
            // recebem clique nenhum nas bordas.
            data-direcao={dir}
            className={cn("absolute z-10 touch-none", classe)}
          />
        ))}

      {/* A pega do canto: as alças são invisíveis de propósito (quem anuncia é
          o cursor), mas UMA precisa ser vista, senão ninguém descobre que a
          janela redimensiona. Fica sobre o canto inferior direito, que é onde
          todo mundo já procura. */}
      {flutuando && (
        <span
          aria-hidden
          className="pointer-events-none absolute bottom-0.5 right-0.5 z-10 h-3 w-3 rounded-sm border-b-2 border-r-2 border-white/70 mix-blend-difference"
        />
      )}
    </div>
  );
}
