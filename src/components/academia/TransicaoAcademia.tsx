import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { motion, useReducedMotion } from "framer-motion";
import simboloAcademia from "@/assets/academia/academia-simbolo.png";

/**
 * Folhas de caderno passando na frente da tela ao entrar numa aula.
 *
 * POR QUE EXISTE: abrir uma aula é um corte seco. A URL troca de
 * `/academia/trilha` para `/academia/trilha/:aulaId` e a mesma tela troca a
 * visão geral pelo player, sem passagem nenhuma — o aluno não sente que
 * ENTROU em lugar algum, a tela só virou outra.
 *
 * E por trás desse corte existe uma espera real e descoberta: o
 * `PandaVideoPlayer` monta o `<iframe>` direto, sem `onLoad` e sem
 * placeholder, então o que aparece no lugar do vídeo é um retângulo vazio até
 * o Panda responder.
 *
 * Cobrir a tela resolve os dois de uma vez. O gesto de virar a página dá o
 * "entrei numa aula", e a cobertura esconde o carregamento do player atrás
 * dela — a espera passa a ser ocupada em vez de exposta.
 *
 * O DETALHE QUE FAZ FUNCIONAR: a ação (o `navigate`) roda no instante em que a
 * tela está COBERTA, nunca antes. É isso que põe a troca de tela e o começo do
 * carregamento do iframe atrás das folhas.
 */

/** Fases da travessia. `null` = nada acontecendo. */
type Fase = "entrando" | "coberto" | "saindo" | null;

/**
 * As duas travessias da Academia.
 *
 * `folhas` — entrar numa aula. Folhas de caderno passando: material didático
 * sendo virado.
 * `lapis` — abrir a atividade de dentro da aula. Um lápis rabisca a tela de
 * cima a baixo, e é o rabisco que cobre.
 *
 * Compartilham a máquina de fases inteira (timers, reentrância, limpeza,
 * movimento reduzido) e diferem só no que é desenhado e em quanto tempo cada
 * fase leva.
 */
export type EstiloTravessia = "folhas" | "lapis";

/**
 * Os tempos, num lugar só e exportados, porque o teste precisa avançar os
 * timers exatamente por eles — repetir os números no teste faria a suíte
 * passar por coincidência depois de qualquer ajuste aqui.
 */
export const TEMPOS: Record<EstiloTravessia, {
  entrada: number;
  cobertura: number;
  saida: number;
}> = {
  folhas: {
    /** Folhas entram em cascata e param cobrindo a tela. */
    entrada: 620,
    /**
     * Tela coberta. A ação roda no começo desta fase; o símbolo aparece.
     *
     * 320 e não 360: o símbolo leva 280ms para entrar, e o que sobrava depois
     * disso era tela parada esperando o relógio. Continua havendo folga de
     * sobra para a ação — medido, um `navigate` pesado custou 166ms.
     */
    cobertura: 320,
    /** Folhas seguem para a esquerda e descobrem a tela nova. */
    saida: 620,
  },
  lapis: {
    // Mais curta que a das folhas: abrir a atividade acontece DENTRO da aula,
    // com o vídeo já carregado atrás. Não há espera de iframe para ocupar, e
    // uma cerimônia longa para um passo interno cansa.
    entrada: 560,
    cobertura: 240,
    saida: 420,
  },
};

/** Quantas folhas, e o atraso entre a entrada de cada uma, em segundos. */
const FOLHAS = 5;
const CASCATA = 0.07;

/**
 * A cascata da SAÍDA é mais curta que a da entrada, e isso não é simetria
 * quebrada por descuido.
 *
 * Na entrada a cascata é o efeito: as folhas cobrem uma de cada vez, e é isso
 * que se lê como "virando páginas". Na saída ela é só custo — a folha do meio,
 * que é a que está atrás do símbolo e para onde o olho está apontado, esperava
 * 140ms depois de a fase começar. Somados aos 320ms de tela coberta, o centro
 * ficava quase meio segundo imóvel antes de qualquer coisa acontecer.
 *
 * Com 45ms o centro começa a andar 90ms depois da fase, e a saída continua
 * sendo uma varredura em vez de um bloco só.
 */
const CASCATA_SAIDA = 0.045;

/**
 * A última folha começa atrasada, então ela tem MENOS tempo para atravessar —
 * senão a cascata inteira estoura o fim da fase e a tela ainda estaria
 * descoberta na hora de rodar a ação. Descontar aqui mantém a soma
 * `atraso + duração` igual à fase para todas as folhas.
 */
const duracaoDaFolha = (faseMs: number, cascata: number) =>
  faseMs / 1000 - (FOLHAS - 1) * cascata;

interface TransicaoContexto {
  /**
   * Cobre a tela, roda `acao` com ela coberta, e descobre.
   *
   * Sob `prefers-reduced-motion` — ou com uma travessia já em curso — `acao`
   * roda direto, sem camada nenhuma.
   */
  atravessar: (acao: () => void, estilo?: EstiloTravessia) => void;
}

const Contexto = createContext<TransicaoContexto | null>(null);

/**
 * Fora do provider a transição simplesmente não acontece, e a ação roda
 * direto. Lançar erro aqui transformaria um enfeite em dependência dura: uma
 * tela da Academia montada fora da shell (num teste, num Storybook) quebraria
 * por causa de uma animação.
 */
export function useTransicaoAcademia(): TransicaoContexto {
  return useContext(Contexto) ?? { atravessar: (acao) => acao() };
}

export function TransicaoAcademiaProvider({ children }: { children: ReactNode }) {
  const semMovimento = useReducedMotion();
  const [fase, setFase] = useState<Fase>(null);
  const [estilo, setEstilo] = useState<EstiloTravessia>("folhas");

  // Os timers ficam num ref para o cleanup alcançá-los: se a shell desmontar
  // no meio da travessia, um `setTimeout` pendente chamaria `navigate` depois
  // do unmount.
  const timers = useRef<number[]>([]);
  // O mesmo motivo vale para os quadros pedidos: um `requestAnimationFrame`
  // pendente chamaria `acao` depois do unmount.
  const quadros = useRef<number[]>([]);
  // Guarda de reentrância. `fase` não serve: entre o clique e o re-render o
  // estado ainda é `null`, e dois cliques rápidos passariam os dois.
  const emCurso = useRef(false);

  const limpar = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    quadros.current.forEach(cancelAnimationFrame);
    quadros.current = [];
  }, []);

  useEffect(() => () => limpar(), [limpar]);

  const atravessar = useCallback(
    (acao: () => void, estiloPedido: EstiloTravessia = "folhas") => {
      // Quem pediu menos movimento não ganha uma tela coberta por 1,2s. E uma
      // travessia em curso já vai executar a sua ação — enfileirar outra
      // navegaria duas vezes.
      if (semMovimento || emCurso.current) {
        if (!emCurso.current) acao();
        return;
      }

      emCurso.current = true;
      setEstilo(estiloPedido);
      setFase("entrando");

      const tempos = TEMPOS[estiloPedido];

      const agendar = (ms: number, fn: () => void) => {
        timers.current.push(window.setTimeout(fn, ms));
      };

      agendar(tempos.entrada, () => {
        setFase("coberto");
        // Aqui, e só aqui: a tela está coberta, então a troca de conteúdo e o
        // começo do carregamento do iframe acontecem sem ninguém ver.
        //
        // MAS SÓ DEPOIS QUE O QUADRO COBERTO FOR PINTADO. `setFase` e `acao()`
        // no mesmo tick viram um commit só do React: o navegador só recalcula
        // estilo quando a ação termina, então a transição do símbolo nem
        // chegava a começar antes de o trabalho pesado travar a thread.
        // Medido no Chrome com uma ação de 180ms: 200ms sem nada se mover na
        // tela, bem no ponto em que o aluno está olhando para o símbolo.
        //
        // Dois `requestAnimationFrame` porque um só não basta: o primeiro cai
        // no quadro ATUAL, antes da pintura, e travar ali adiaria a pintura do
        // mesmo jeito. O segundo já é o quadro seguinte — com o estado coberto
        // na tela e a transição andando no compositor, que é outra thread.
        // Daí em diante a ação pode travar a thread principal à vontade.
        const emDoisQuadros = () => {
          quadros.current.push(requestAnimationFrame(acao));
        };
        quadros.current.push(requestAnimationFrame(emDoisQuadros));
      });
      agendar(tempos.entrada + tempos.cobertura, () => setFase("saindo"));
      agendar(tempos.entrada + tempos.cobertura + tempos.saida, () => {
        setFase(null);
        emCurso.current = false;
      });
    },
    [semMovimento],
  );

  return (
    <Contexto.Provider value={{ atravessar }}>
      {children}
      <Camada fase={fase} estilo={estilo} />
    </Contexto.Provider>
  );
}

/**
 * A camada vai para o `document.body`, e não fica na árvore.
 *
 * O `<Outlet/>` da Academia vive dentro do `PageTransition`, que é um
 * `motion.div` com `transform`. Um ancestral com `transform` faz
 * `position: fixed` se comportar como `absolute` — a camada "de tela cheia"
 * cobriria só o `<main>` e deixaria a barra lateral de fora. No `body` isso
 * não acontece, e o tema já é espelhado no `<html>` justamente para os portais
 * herdarem as CSS variables (é do que os Dialog/Sheet do Radix dependem).
 */
function Camada({ fase, estilo }: { fase: Fase; estilo: EstiloTravessia }) {
  if (typeof document === "undefined") return null;

  // Sem `AnimatePresence`: a camada não tem `exit`. As folhas terminam a fase
  // de saída já fora da tela, então desmontar no mesmo instante é invisível —
  // e um `AnimatePresence` sem `exit` só daria a impressão de que existe uma
  // animação de saída que ninguém escreveu.
  return createPortal(
    <>
      {fase && (
        <div
          aria-hidden
          // `z-[60]` fica acima do `z-50` de Dialog, Sheet, MiniPlayerDock e do
          // overlay de atividade. Captura o ponteiro enquanto cobre, para o
          // clique repetido não escapar para o que está por baixo.
          className="fixed inset-0 z-[60] overflow-hidden"
          style={{ pointerEvents: fase === "saindo" ? "none" : "auto" }}
        >
          {estilo === "folhas"
            ? Array.from({ length: FOLHAS }, (_, i) => (
                <Folha key={i} indice={i} fase={fase} />
              ))
            : <Rabisco fase={fase} />}

          {/* Centralização por flex, e NÃO por `-translate-x-1/2`: o framer
              escreve `transform` inline para animar a escala, e isso apaga as
              classes de translate do Tailwind — o símbolo ficava com o canto
              superior esquerdo no centro da tela, deslocado meia largura.

              O símbolo carrega halo próprio (`HALO_DO_SIMBOLO`): ele cruza
              folhas claras e escuras, e no rabisco cai sobre verde chapado.
              A versão BRANCA que estava aqui antes sumia sobre a folha branca
              — o "escondida atrás das folhas". */}
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <Simbolo fase={fase} />
          </div>

        </div>
      )}
    </>,
    document.body,
  );
}

/**
 * O símbolo no centro, em CSS puro — e é de propósito que ele NÃO usa framer.
 *
 * O framer anima na thread principal: ele calcula o valor a cada quadro e
 * escreve `style` no elemento. Medido no Chrome, este é exatamente o pior
 * lugar para isso — o símbolo anima durante a fase coberta, que é justamente
 * quando a ação (o `navigate`, montar o player, criar o `<iframe>`) roda. Com
 * uma ação de 180ms, a animação do símbolo congelou por 184ms.
 *
 * Transição de CSS em `opacity` e `transform` o Chrome roda no compositor, que
 * é outra thread: o trabalho pesado do React deixa de conseguir travá-la.
 *
 * O elemento MONTA na fase "entrando" já no estado inicial, e só muda quando a
 * fase vira "coberto" — então a transição dispara sozinha, sem o truque de
 * dois quadros que uma transição de CSS costuma exigir para animar na entrada.
 *
 * Opacidade e escala em tempos diferentes: a opacidade fecha rápido (240ms)
 * porque o símbolo precisa aparecer, não desabrochar; a escala leva 380ms e é
 * ela que impede o centro da tela de congelar, porque continua andando depois
 * que a opacidade terminou e ainda está andando quando as folhas voltam a se
 * mover.
 *
 * A ESCALA É LINEAR, e isso importa. A primeira versão usava
 * cubic-bezier(0.22, 1, 0.36, 1) — muito adiantada, quase toda a mudança
 * acontecia nos primeiros 150ms. Medido em pixels de tela: depois disso o
 * símbolo crescia menos de 0,5px por quadro, que é invisível, e sobrava uma
 * janela de 117ms em que nada na tela mudava de verdade. Justo depois de a
 * logo assentar, que é onde a travadinha era sentida. Linear ela cresce ~1px
 * por quadro do começo ao fim da fase.
 *
 * Na saída a escala CONTINUA crescendo (1,06) em vez de voltar para 0,92:
 * voltar inverteria o sentido do movimento no meio da travessia, e inversão de
 * sentido se lê como repique.
 */
function Simbolo({ fase }: { fase: Fase }) {
  const coberto = fase === "coberto";
  const escala = fase === "entrando" ? 0.92 : coberto ? 1.02 : 1.06;

  return (
    <img
      src={simboloAcademia}
      alt=""
      data-testid="simbolo-travessia"
      className="w-44 select-none md:w-56"
      style={{
        // O teto é `20vw` e não `45vw` porque a faixa clara atrás dele tem
        // exatamente um PASSO (24vw) de largura. Com 45vw o símbolo ficava
        // MAIOR que a própria faixa em telas estreitas e sangrava para dentro
        // do verde dos dois lados — medido: 221px de faixa para 224px de
        // símbolo.
        filter: HALO_DO_SIMBOLO,
        maxWidth: `${LARGURA_MAXIMA_SIMBOLO}vw`,
        opacity: coberto ? 1 : 0,
        transform: `scale(${escala})`,
        transition: [
          "opacity 240ms cubic-bezier(0, 0, 0.58, 1)",
          // 380ms na fase coberta, que dura 320: a escala tem que ainda estar
          // andando quando as folhas voltam a se mover, senão volta a sobrar a
          // fresta parada entre uma coisa e outra.
          `transform ${coberto ? 380 : 300}ms linear`,
        ].join(", "),
        willChange: "opacity, transform",
      }}
    />
  );
}

/**
 * Geometria de uma folha, medida no navegador e não estimada.
 *
 * Cada folha ocupa uma FAIXA própria, sobrepondo a anterior — não a tela
 * inteira. Com folhas do tamanho da tela, a primeira já tapava tudo em ~100ms
 * e as outras quatro caíam no vazio: a cascata existia no código e não na
 * tela. Com faixas de 52vw pousando de 24 em 24vw, a cobertura só fecha quando
 * a última pousa.
 *
 * Os números vêm de medição: com esta geometria a tela chega a 100% de
 * cobertura por volta dos 250ms — antes dos 450ms em que a ação roda, com
 * folga para trepidação de quadro — e os quatro cantos ficam cobertos durante
 * toda a fase coberta, que é o que a inclinação de 8° põe em risco.
 */
const LARGURA_FOLHA = 52; // vw
const PASSO = 24; // vw entre uma folha e a seguinte

/**
 * Onde a primeira folha para — e é ele que centraliza o símbolo.
 *
 * Cada folha só fica VISÍVEL do seu repouso até o repouso da seguinte, porque a
 * de cima pinta por cima: a faixa branca que aparece atrás do símbolo é
 * `[repouso(2), repouso(3)]`, larga de um PASSO. Com o valor antigo (-14) essa
 * faixa ia de 34vw a 58vw — centro em 46vw, e o símbolo em 50vw ficava
 * deslocado para a direita, encostando no verde. Não era o símbolo que estava
 * torto: era a faixa.
 *
 * -10 põe a faixa em [38, 62], centro exato em 50vw.
 */
const REPOUSO_INICIAL = -10;

/**
 * Sangria da PRIMEIRA folha.
 *
 * Inclinadas 8°, as folhas viram losangos: o canto de cima entra para um lado e
 * o de baixo para o outro. Quem está no meio não sente, porque as vizinhas
 * tapam — mas a primeira faz fronteira com a borda esquerda da tela, e ali o
 * desvio abre um triângulo de fundo. Ela ganha largura extra só para esse lado.
 * O desvio cresce com a altura da tela, então a sangria é folgada de propósito:
 * em retrato ela é bem maior que em paisagem.
 *
 * A ÚLTIMA FOLHA NÃO GANHA SANGRIA, e já ganhou. Isso era um defeito com
 * sintoma visível no fim da travessia: com os 60vw extras ela ficava com 112vw
 * de largura e, saindo para os mesmos -70vw das estreitas, a conta
 * `esquerda + largura + destino` dava +42 — ou seja, ela terminava a animação
 * AINDA COBRINDO quase metade da tela. Medido num 1440: parava aos 1407ms
 * cobrindo até 47,4vw e ficava imóvel ali até a camada desmontar, 144ms
 * depois, quando meia tela era descoberta de estalo.
 *
 * E a sangria não fazia falta nenhuma: em repouso a última folha vai de 86 a
 * 138vw mesmo sem ela, e a folha 3 já cobre de 62 a 114 — a borda direita está
 * coberta duas vezes. A largura extra só servia para atrasar a saída dela.
 *
 * `bordaDireitaNaSaida` guarda a invariante, e tem teste.
 */
const SANGRIA_BORDA = 60; // vw
const FORA_DIREITA = 135; // vw
const FORA_ESQUERDA = -70; // vw

/** Onde a folha `i` para, em vw. */
const repousoDa = (i: number) => REPOUSO_INICIAL + i * PASSO;

/** Quantas folhas a travessia tem. Exportado para o teste da invariante. */
export const QUANTAS_FOLHAS = FOLHAS;

/** Onde a folha `i` começa, em vw — só a primeira sangra para a esquerda. */
export const esquerdaDa = (i: number) => (i === 0 ? -SANGRIA_BORDA : 0);

/** Largura da folha `i`, em vw. */
export const larguraDa = (i: number) => LARGURA_FOLHA + (i === 0 ? SANGRIA_BORDA : 0);

/**
 * Onde a borda DIREITA da folha `i` termina depois da saída, em vw.
 *
 * Precisa ser ≤ 0, senão a folha acaba a animação ainda por cima da tela e
 * some de estalo quando a camada desmonta. Foi exatamente o que aconteceu com
 * a última folha, e é uma conta que erra CALADA: a animação roda inteira, no
 * tempo certo, e mesmo assim sobra tela coberta.
 */
export const bordaDireitaNaSaida = (i: number) =>
  esquerdaDa(i) + larguraDa(i) + FORA_ESQUERDA;

/** Folhas pares são claras; ímpares, o degradê verde. */
export const folhaEClara = (i: number) => i % 2 === 0;

/** Teto do símbolo, em vw — precisa caber dentro de um PASSO. */
export const LARGURA_MAXIMA_SIMBOLO = 20;

/**
 * A faixa clara que aparece atrás do símbolo, em vw.
 *
 * Cada folha só fica VISÍVEL do repouso dela até o repouso da seguinte, porque
 * a de cima pinta por cima. A faixa atrás do símbolo é a da folha 2, e ela tem
 * um PASSO de largura.
 *
 * Existe exportada porque foi aqui que o desalinhamento apareceu: o símbolo
 * estava certo, no centro da tela; a FAIXA é que estava deslocada, com centro
 * em 46vw, e o símbolo encostava no verde da direita. O teste amarra as duas
 * coisas — mexer em `PASSO` ou em `REPOUSO_INICIAL` sem recentralizar cai.
 */
export function faixaSobOSimbolo(): { de: number; ate: number; clara: boolean } {
  const indice = 2;
  return {
    de: repousoDa(indice),
    ate: repousoDa(indice + 1),
    clara: folhaEClara(indice),
  };
}

/**
 * O halo que torna o símbolo legível sobre qualquer folha.
 *
 * Não é enfeite. O traço escuro do símbolo é `rgb(35, 63, 38)` e o
 * `--brl-primary` que fecha o degradê da folha verde é `rgb(34, 63, 37)`:
 * contraste de 1,00:1 — a MESMA cor. Sobre a folha verde o símbolo
 * simplesmente não existe. Com o halo, o traço passa a ser lido contra branco:
 * 11,6:1 no verde, 5,6:1 no cinza.
 *
 * `drop-shadow` e não `box-shadow`: o PNG tem fundo transparente, então a
 * sombra precisa seguir o contorno do desenho, não o retângulo — com
 * `box-shadow` o que se veria era uma moldura branca em volta da imagem. Duas
 * camadas, uma justa e uma larga, para o traço fino não sumir.
 */
export const HALO_DO_SIMBOLO =
  "drop-shadow(0 0 6px hsl(0 0% 100% / 0.95)) drop-shadow(0 0 18px hsl(0 0% 100% / 0.8))";

/** A inclinação das folhas, em graus. */
const GIRO = -8;

/**
 * Uma folha — em CSS puro, e é aqui que mora a diferença entre "fluido num PC
 * rápido" e "fluido em qualquer PC".
 *
 * A versão anterior usava `motion.div`. O framer anima na THREAD PRINCIPAL:
 * calcula o valor a cada quadro e escreve `style` no elemento, o que põe a
 * animação na fila atrás do trabalho do React — e o trabalho do React aqui é
 * justamente trocar de rota e montar o player, no meio da travessia. Medido no
 * Chrome, as cinco folhas custavam 26ms de script e 27ms de recálculo de
 * estilo por travessia, com `getAnimations()` devolvendo ZERO: nada disso
 * estava no compositor.
 *
 * Com `@keyframes` (em `index.css`) o Chrome entrega a animação ao compositor,
 * que é outra thread. Daí em diante a thread principal pode travar que as
 * folhas continuam andando.
 *
 * Keyframes e não `transition`: uma transição de CSS precisa que o estado
 * inicial seja PINTADO antes de mudar para o final, o que obriga ao truque de
 * dois quadros. Uma keyframe traz o estado inicial dentro de si e começa
 * sozinha, no quadro em que o elemento monta.
 *
 * A fase coberta não troca a animação: a da entrada termina e fica segurando
 * a folha no lugar (`both`). Trocar para `none` ali faria a folha voltar de
 * um salto para a posição base.
 */
function Folha({ indice, fase }: { indice: number; fase: Fase }) {
  const saindo = fase === "saindo";
  // Na saída a ordem se inverte: a última a cobrir é a primeira a descobrir,
  // então o movimento continua para a esquerda em vez de "desfazer".
  const cascata = saindo ? CASCATA_SAIDA : CASCATA;
  const atraso = (saindo ? FOLHAS - 1 - indice : indice) * cascata;
  // SEM compensar o `left` negativo da primeira folha: é justamente esse
  // deslocamento que faz a sangria dela ir para a ESQUERDA. Compensando, a
  // largura extra ia toda para a direita — onde não faltava nada — e a borda
  // esquerda continuava aberta. Medido num 390x844: um triângulo de 16px no
  // canto inferior esquerdo, por onde a tela de baixo aparecia.
  const repouso = repousoDa(indice);
  const duracao = duracaoDaFolha(
    saindo ? TEMPOS.folhas.saida : TEMPOS.folhas.entrada,
    cascata,
  );

  return (
    <div
      // Mais alta que a tela: inclinada 8°, uma folha da altura exata do
      // viewport deixaria triângulos descobertos em cima e embaixo.
      className="absolute -inset-y-[18%]"
      style={{
        left: `${esquerdaDa(indice)}vw`,
        width: `${larguraDa(indice)}vw`,
        // Alterna as folhas brancas com as verdes do tema. As cores saem das
        // CSS variables da Academia: `src/index.css` é o ponto único de cor
        // dela, e hex fixo aqui furaria o rebrand.
        background:
          folhaEClara(indice)
            ? "hsl(var(--card))"
            : `linear-gradient(160deg, hsl(var(--academia-aurora)) 0%, hsl(var(--brl-primary)) 100%)`,
        boxShadow: "0 0 40px hsl(0 0% 0% / 0.18)",
        willChange: "transform",
        // Os pontos do percurso viram custom properties porque cada folha para
        // num lugar diferente, e porcentagem de keyframe não aceita `var()` —
        // a variação tem que estar no valor, não no tempo.
        ["--folha-de" as string]: `${FORA_DIREITA}vw`,
        ["--folha-repouso" as string]: `${repouso}vw`,
        ["--folha-ate" as string]: `${FORA_ESQUERDA}vw`,
        ["--folha-giro" as string]: `${GIRO}deg`,
        // Na entrada, um ease-out suave: o expo-out que estava aqui antes
        // percorria 85% da distância no primeiro terço, e o que se via era a
        // folha aparecendo pronta em vez de varrendo.
        //
        // NA SAÍDA ESTAVA A TRAVADA. A curva anterior era
        // cubic-bezier(0.7, 0, 0.84, 0): um ease-in exponencial, com os dois
        // pontos de controle em y=0. Isso dá derivada ZERO na largada e uma
        // região plana longa — medido, a folha andava 0px nos dois primeiros
        // quadros e 6px em 100ms, de 1555px que tinha para percorrer. O olho
        // lê isso como a animação engasgando e depois saltando.
        //
        // Esta sai do lugar no primeiro quadro (26px) e SEGUE acelerando, então
        // continua se lendo como folha indo embora, não como folha freando.
        animation: `${saindo ? "academia-folha-sai" : "academia-folha-entra"} ${duracao}s ${
          saindo
            ? "cubic-bezier(0.35, 0.1, 0.75, 0.6)"
            : "cubic-bezier(0.33, 1, 0.68, 1)"
        } ${atraso}s both`,
      }}
    />
  );
}

/* ==========================================================================
 * O rabisco — abrir a atividade
 * ========================================================================== */

/** Quantas passadas do lápis cobrem a tela. */
const RISCOS = 6;

/**
 * Fração da fase de entrada em que o rabisco TERMINA de cobrir.
 *
 * Não pode ser 1: com os riscos fechando exatamente no instante em que a ação
 * roda, qualquer quadro atrasado deixa a troca de tela aparecer por uma fresta.
 * Medido no navegador — com o rabisco ocupando a fase inteira, a cobertura
 * chegava a 100% só aos 560ms, que é o milissegundo exato da ação. Com 0,78
 * sobram ~120ms de folga.
 */
const COBRE_EM = 0.78;

/**
 * Um lápis rabiscando a tela, de cima para baixo.
 *
 * Cada passada é uma faixa horizontal que CRESCE atrás da ponta do lápis —
 * `scaleX` de 0 a 1, com a origem alternando entre esquerda e direita para o
 * traço ir e voltar. É por isso que a cobertura é progressiva de verdade e não
 * um bloco aparecendo: o que cobre é o próprio risco.
 *
 * As faixas se sobrepõem 1% de propósito (`altura` maior que `100/RISCOS`).
 * Faixas encostadas deixam fios do fundo aparecendo entre elas por
 * arredondamento de subpixel — e um fio claro no meio da tela coberta denuncia
 * a troca que a travessia existe para esconder.
 */
function Rabisco({ fase }: { fase: Fase }) {
  const saindo = fase === "saindo";
  const tempos = TEMPOS.lapis;
  const porRisco = ((saindo ? tempos.saida : tempos.entrada) / 1000) * COBRE_EM / RISCOS;
  const altura = 100 / RISCOS + 1;

  return (
    <>
      {Array.from({ length: RISCOS }, (_, i) => {
        const daEsquerda = i % 2 === 0;
        return (
          <motion.div
            key={i}
            className="absolute inset-x-0"
            style={{
              top: `${(i * 100) / RISCOS}%`,
              height: `${altura}%`,
              // A origem do `scaleX` é o que faz o traço nascer de um lado: sem
              // ela a faixa cresceria a partir do meio, para os dois lados, e o
              // movimento pareceria uma cortina abrindo ao contrário.
              transformOrigin: daEsquerda ? "left center" : "right center",
              // Branco, e não o verde das folhas: a atividade é uma página em
              // branco para escrever, e o verde chapado deixava a travessia
              // pesada para um passo que acontece dentro da aula.
              background: "hsl(var(--card))",
              // O fio de sombra no rodapé de cada passada é o que faz as seis
              // se lerem como seis. Branco sobre branco, sem ele, o rabisco
              // vira um retângulo aparecendo — some justamente o movimento.
              boxShadow: "inset 0 -1px 0 hsl(var(--border)), 0 2px 10px hsl(0 0% 0% / 0.06)",
              willChange: "transform",
            }}
            initial={{ scaleX: 0 }}
            animate={{ scaleX: saindo ? 0 : 1 }}
            transition={{
              duration: porRisco,
              // Na saída os riscos se apagam na ordem inversa, como se o lápis
              // voltasse desfazendo o que escreveu.
              delay: (saindo ? RISCOS - 1 - i : i) * porRisco,
              ease: "linear",
            }}
          />
        );
      })}

      {!saindo && <Lapis />}
    </>
  );
}

/**
 * A ponta do lápis, andando em zigue-zague à frente dos riscos.
 *
 * Os `times` amarram o lápis aos riscos: ele chega na ponta de cada faixa
 * exatamente quando aquela faixa termina de crescer. Sem isso, lápis e risco
 * andam em velocidades diferentes e o desenho vira "faixa aparecendo, lápis
 * passeando por cima".
 */
function Lapis() {
  const passos = Array.from({ length: RISCOS + 1 }, (_, i) => i / RISCOS);

  // Vai e volta: termina cada linha do lado oposto ao que começou, e desce.
  const x = passos.map((_, i) => (i % 2 === 0 ? "-6vw" : "100vw"));
  const y = passos.map((_, i) => `${Math.min(i, RISCOS - 0.5) * (100 / RISCOS)}vh`);

  return (
    <motion.div
      className="absolute left-0 top-0"
      initial={{ x: x[0], y: y[0] }}
      animate={{ x, y }}
      transition={{
        // A mesma fração dos riscos: o lápis e o traço têm que chegar juntos,
        // senão o desenho vira "faixa aparecendo, lápis passeando por cima".
        duration: (TEMPOS.lapis.entrada / 1000) * COBRE_EM,
        times: passos,
        ease: "linear",
      }}
    >
      {/* Inclinado como se estivesse na mão, com a ponta embaixo à esquerda. */}
      <Icone />
    </motion.div>
  );
}

function Icone() {
  return (
    <svg
      width="64"
      height="64"
      viewBox="0 0 24 24"
      className="-translate-y-1/2 drop-shadow-[0_2px_6px_rgba(0,0,0,0.35)]"
      style={{ rotate: "0deg" }}
      aria-hidden
    >
      {/* Corpo do lápis em amarelo de lapiseira escolar: é a única cor fora do
          tema no arquivo inteiro, e de propósito — um lápis verde não se lê
          como lápis sobre um rabisco verde. */}
      <g transform="rotate(45 12 12)">
        <rect x="10" y="3" width="4" height="12" fill="#f5c344" />
        <rect x="10" y="15" width="4" height="1.5" fill="#e8b23a" />
        <polygon points="10,16.5 14,16.5 12,21" fill="#f2e2c4" />
        <polygon points="11.1,19 12.9,19 12,21" fill="#3a3a3a" />
        <rect x="10" y="1.5" width="4" height="1.5" fill="#d95d5d" />
      </g>
    </svg>
  );
}
