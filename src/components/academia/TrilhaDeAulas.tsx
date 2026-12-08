import { motion } from "framer-motion";
import {
  Check,
  ClipboardList,
  Clock,
  Lock,
  Paperclip,
  PencilLine,
  Play,
  type LucideIcon,
} from "lucide-react";
import { plural } from "@/lib/academia/plural";
import type { ContagemDaAula } from "@/lib/academia/separar-avaliacoes";
import { AulaThumb } from "@/components/academia/AulaThumb";
import {
  CIRCULO_POR_ESTADO,
  CONECTOR_POR_ESTADO,
  estadoDaAula,
  estadoDoConector,
  LINHA_POR_ESTADO,
  type EstadoAula,
} from "@/lib/academia/estado-aula";
import { cn } from "@/lib/utils";

/**
 * Um dado da aula: ícone e texto.
 *
 * Componente local, e não peça de design system. O repositório tem meia dúzia
 * de cópias inline deste mesmo padrão (`DayOverview.tsx:163`,
 * `MateriaisResumo.tsx:52`, `CoreEmpresaDetalhe.tsx:220`…) e nenhuma
 * compartilhada — unificar as seis é outro trabalho, e a Academia tem escala
 * própria de tipografia.
 */
function Dado({
  icone: Icone,
  children,
  grande,
}: {
  icone: LucideIcon;
  children: React.ReactNode;
  grande?: boolean;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap text-muted-foreground",
        grande ? "text-sm" : "text-xs",
      )}
    >
      <Icone className={cn("shrink-0", grande ? "h-4 w-4" : "h-3.5 w-3.5")} aria-hidden />
      {children}
    </span>
  );
}

/**
 * A fileira de dados da aula: o que ela pede do aluno, antes do clique.
 *
 * `flex-wrap` não é enfeite: numa aula com duração, atividades, Perguntas e
 * materiais são quatro itens, e na coluna estreita do módulo em telas pequenas
 * eles precisam quebrar em vez de espremer.
 *
 * Contagem zero não vira item. "0 atividades" é ruído — informar ausência ocupa
 * o mesmo espaço que informar presença e não ajuda a decidir nada.
 */
function DadosDaAula({
  aula,
  contagem,
  grande,
}: {
  aula: AulaDaTrilha;
  contagem: ContagemDaAula;
  grande?: boolean;
}) {
  const materiais = aula.materiais?.length ?? 0;
  if (!aula.duration && !contagem.atividades && !contagem.perguntas && !materiais) return null;

  return (
    <span
      className={cn(
        "flex flex-wrap items-center",
        // Os espaços eram de 4px entre tarja, título e descrição — apertado
        // para textos de 14 e 16px, que é o que fazia o cartão parecer
        // amontoado. Aqui a fileira de dados também respira mais.
        grande ? "mt-3 gap-x-4 gap-y-1.5" : "mt-2 gap-x-3 gap-y-1",
      )}
    >
      {/* O relógio troca o play que estava aqui, mas o "de vídeo" FICA: a
          duração é texto livre digitado pelo staff ("12:30", "8 min"), e
          "12:30" sozinho ao lado de um relógio lê como horário. Quem desambigua
          são as palavras, não o ícone — a decisão está em estado-aula.ts. */}
      {aula.duration && (
        <Dado icone={Clock} grande={grande}>
          {aula.duration} de vídeo
        </Dado>
      )}

      {/* O lápis não é escolha estética: abrir uma Atividade dispara uma
          travessia de lápis rabiscando a tela (TransicaoAcademia). O ícone aqui
          é a mesma promessa, feita antes do clique. */}
      {contagem.atividades > 0 && (
        <Dado icone={PencilLine} grande={grande}>
          {plural(contagem.atividades, "atividade", "atividades")}
        </Dado>
      )}

      {contagem.perguntas > 0 && (
        <Dado icone={ClipboardList} grande={grande}>
          {plural(contagem.perguntas, "pergunta", "perguntas")}
        </Dado>
      )}

      {materiais > 0 && (
        <Dado icone={Paperclip} grande={grande}>
          {plural(materiais, "material", "materiais")}
        </Dado>
      )}
    </span>
  );
}

/** O mínimo que a trilha precisa saber de uma aula. */
interface AulaDaTrilha {
  id: string;
  title: string;
  description?: string | null;
  duration?: string | null;
  thumbnail_url?: string | null;
  panda_video_url?: string | null;
  /** Anexos da aula. Já vêm no objeto real; o tipo local os omitia. */
  materiais?: { id: string }[];
}

interface TrilhaDeAulasProps {
  aulas: AulaDaTrilha[];
  completedAulaIds: Set<string>;
  isUnlocked: (aulaId: string) => boolean;
  /** A aula que o aluno deve assistir agora — ganha a linha destacada. */
  proximaAulaId: string | null;
  /** Muda a copy de "Comece" para "Continue" quando já houve progresso. */
  comecou: boolean;
  onAbrirAula: (id: string) => void;
  /**
   * Quantas Perguntas e Atividades cada aula tem. Vem de cima porque o dado já
   * está em memória na página (`useAvaliacoes`) — buscar de novo aqui seria uma
   * query a mais para responder o que já se sabe.
   */
  contarPorAula: (aulaId: string) => ContagemDaAula;
  /** `false` sob `prefers-reduced-motion` — a página já calcula. */
  animar: boolean;
}

/**
 * As aulas de um módulo como uma trilha vertical.
 *
 * Antes eram duas colunas (`2xl:grid-cols-2`) com a aula atual RETIRADA da
 * lista para virar um cartão de destaque acima. Duas decisões que se anulavam:
 * em duas colunas o olho lê em zigue-zague e a sequência — a única coisa que o
 * produto impõe de verdade — some; e com a atual fora da lista, o caminho ficava
 * com um buraco justamente onde o aluno está.
 *
 * Agora é uma coluna só, cada aula ligada à seguinte, e a atual ocupa a posição
 * dela — apenas maior. O vazio que as duas colunas evitavam se resolve com teto
 * de largura e centralização, não com uma segunda coluna.
 *
 * A PRIMEIRA aula de cada módulo também sai grande. Antes só a atual crescia, e
 * como ela é uma só no curso inteiro, apenas o primeiro módulo abria com o vídeo
 * em destaque — os seguintes pareciam uma lista sem porta de entrada. O tamanho
 * é o mesmo; o que continua exclusivo da atual é o fundo verde, a sombra forte e
 * o brilho no trecho da trilha, porque "onde continuar" segue sendo um lugar só.
 *
 * O nó de cada aula e o trecho entre elas saem de `estado-aula.ts`, o mesmo
 * lugar que o índice do curso consulta: item concluído de um lado e disponível
 * do outro é bug de percepção.
 */
export function TrilhaDeAulas({
  aulas,
  completedAulaIds,
  isUnlocked,
  proximaAulaId,
  comecou,
  onAbrirAula,
  contarPorAula,
  animar,
}: TrilhaDeAulasProps) {
  if (aulas.length === 0) return null;

  const estados: EstadoAula[] = aulas.map((aula) =>
    estadoDaAula({
      concluida: completedAulaIds.has(aula.id),
      bloqueada: !isUnlocked(aula.id),
      emFoco: aula.id === proximaAulaId,
    }),
  );

  return (
    // Centrado e com teto — mas o teto subiu de `3xl` (768px) para `5xl`
    // (1024px). Medido num 1920: o painel do módulo oferece 1260px e a lista
    // usava 768, deixando 246px vazios de CADA lado. Em telas menores ela já
    // preenchia o painel, então o desperdício era só nas grandes.
    //
    // O teto continua existindo pelo motivo original: a linha da aula é
    // miniatura + título + descrição, e sem limite a descrição vira uma faixa
    // de texto larga demais para acompanhar. `5xl` deixa o bloco de texto em
    // ~670px depois da miniatura, que ainda se lê como parágrafo.
    <ol className="mx-auto max-w-5xl" aria-label="Aulas do módulo">
      {aulas.map((aula, i) => {
        const estado = estados[i];
        const atual = estado === "atual";
        const bloqueada = estado === "bloqueada";
        const primeiraDoModulo = i === 0;
        // Grande = a da vez OU a porta de entrada do módulo.
        const destaque = atual || primeiraDoModulo;
        const ultima = i === aulas.length - 1;
        const contagem = contarPorAula(aula.id);
        const conector = ultima ? null : estadoDoConector(estado, estados[i + 1]);

        return (
          <motion.li
            key={aula.id}
            // Âncora da rolagem automática: a tela desce até a aula atual
            // quando ela está longe do topo. O id fica aqui, e não no botão,
            // para o alvo incluir o nó da trilha — descer e mostrar o cartão
            // sem a bolinha do caminho perde a referência de "onde estou".
            id={`aula-${aula.id}`}
            initial={animar ? { opacity: 0, y: 6 } : false}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, delay: animar ? i * 0.04 : 0 }}
            className="flex scroll-mt-24 gap-3 sm:gap-4"
          >
            {/* Coluna do caminho: o nó e, abaixo dele, o trecho até a próxima.
                `flex-col` com o trecho em `flex-1` é o que faz a linha esticar
                até o fim da linha da aula, seja ela alta (a atual) ou baixa. */}
            <div className="flex w-7 shrink-0 flex-col items-center">
              <span
                className={cn(
                  "flex h-7 w-7 items-center justify-center rounded-full",
                  CIRCULO_POR_ESTADO[estado],
                )}
              >
                {bloqueada ? (
                  <Lock className="h-3.5 w-3.5" />
                ) : estado === "concluida" ? (
                  <Check className="h-4 w-4" />
                ) : (
                  <Play className="h-3 w-3 fill-current" />
                )}
              </span>

              {conector && (
                <span
                  aria-hidden
                  className={cn(
                    "relative my-1 w-0.5 flex-1 overflow-hidden rounded-full",
                    CONECTOR_POR_ESTADO[conector],
                  )}
                >
                  {/* O brilho que desce. Roda em UM trecho só — o que sai da
                      aula atual — porque animação que aponta para todo lado não
                      aponta para lugar nenhum. `repeatDelay` dá respiro: sem
                      ele o movimento perpétuo cansa numa tela que o aluno
                      reabre dezenas de vezes. */}
                  {conector === "ativo" && animar && (
                    <motion.span
                      className="absolute inset-x-0 h-1/2 rounded-full bg-gradient-to-b from-transparent via-brl-primary to-transparent"
                      initial={{ top: "-50%" }}
                      animate={{ top: "100%" }}
                      transition={{
                        duration: 1.4,
                        repeat: Infinity,
                        repeatDelay: 1.2,
                        ease: "easeInOut",
                      }}
                    />
                  )}
                </span>
              )}
            </div>

            {/* Coluna do conteúdo. O `pb` fecha o espaçamento entre as linhas
                por dentro, para o conector continuar encostando no nó de baixo
                — com `gap` na lista, a linha ficaria cortada entre as aulas. */}
            <div className={cn("min-w-0 flex-1", ultima ? "" : "pb-4")}>
              <button
                type="button"
                onClick={() => onAbrirAula(aula.id)}
                disabled={bloqueada}
                aria-current={atual ? "step" : undefined}
                className={cn(
                  "group flex w-full gap-3 rounded-xl border text-left transition-all",
                  LINHA_POR_ESTADO[estado],
                  // Verde por cima do mapa compartilhado: dentro do cartão
                  // branco do módulo, `bg-card` deixava as aulas invisíveis —
                  // um retângulo branco sobre outro. O `cn` usa tailwind-merge,
                  // então esta classe vence a do mapa sem depender da ordem do
                  // CSS gerado. O mapa em si não muda: ele é compartilhado com
                  // as trilhas do Vanguard.
                  !bloqueada && estado !== "atual" && "bg-brl-primary/[0.06] hover:bg-brl-primary/[0.12]",
                  bloqueada ? "" : "hover:shadow-sm",
                  atual
                    // Sem anel, e com a borda no MESMO cinza das outras aulas.
                    // O que separava a atual eram três coisas empilhadas na
                    // mesma beirada — traço verde-escuro, anel cinza grosso e
                    // sombra — e as duas primeiras brigavam entre si. O que
                    // anuncia a aula da vez já é o tamanho da miniatura, o sol
                    // girando em volta dela e a sombra do cartão; a borda pode
                    // recuar. `border-border` vence a do mapa compartilhado
                    // pelo tailwind-merge do `cn`, sem tocar no Vanguard.
                    ? "flex-col border-border bg-brl-primary/[0.10] p-4 shadow-md sm:flex-row sm:items-center sm:gap-5"
                    : destaque
                      // Primeira do módulo: mesmo desenho grande, mas o fundo
                      // fica o do estado dela (verde claro, ou cinza se
                      // travada) e a sombra é leve — a forte é da atual.
                      ? "flex-col p-4 shadow-sm sm:flex-row sm:items-center sm:gap-5"
                      : "items-center p-3",
                )}
              >
                <AulaThumb
                  titulo={aula.title}
                  thumbnailUrl={aula.thumbnail_url}
                  pandaVideoUrl={aula.panda_video_url}
                  duracao={aula.duration}
                  estado={estado}
                  tamanho={destaque ? "heroi" : "linha"}
                />

                <span className="min-w-0 flex-1">
                  {/* A tarja que o cartão-herói tinha. Ela era o que respondia
                      "onde eu parei" — some do topo da lista e vem para cá. */}
                  {atual ? (
                    <span className="block text-[11px] font-semibold uppercase tracking-wider text-brl-primary">
                      {comecou ? "Continue de onde parou" : "Comece por aqui"}
                    </span>
                  ) : (
                    primeiraDoModulo && (
                      <span
                        className={cn(
                          "block text-[11px] font-semibold uppercase tracking-wider",
                          bloqueada ? "text-muted-foreground" : "text-brl-primary",
                        )}
                      >
                        Primeira aula do módulo
                      </span>
                    )
                  )}
                  <span
                    className={cn(
                      "block",
                      destaque ? "mt-1.5 text-base font-semibold" : "truncate text-sm font-medium",
                      estado === "concluida" ? "text-muted-foreground" : "",
                    )}
                  >
                    {aula.title}
                  </span>

                  {destaque && aula.description && (
                    // SEM `block` aqui, de propósito. `line-clamp-3` já
                    // declara `display: -webkit-box`, e `block` declara
                    // `display: block` — grupos diferentes para o
                    // tailwind-merge, então as duas classes sobrevivem ao `cn`
                    // e quem decide é a ordem do CSS gerado. `.block` vem
                    // depois, vencia, e o corte em 3 linhas simplesmente não
                    // acontecia: medido no Chrome, a descrição saía com 6
                    // linhas. `-webkit-box` já é de nível de bloco.
                    <span className="mt-2 line-clamp-3 text-sm leading-relaxed text-muted-foreground">
                      {aula.description}
                    </span>
                  )}

                  {/* A fileira de dados. Na atual ela vem em escala maior,
                      entre a descrição e o botão; nas outras, logo abaixo do
                      título e no lugar da legenda de uma linha só que existia
                      aqui — a legenda dizia menos ocupando o mesmo espaço. */}
                  <DadosDaAula aula={aula} contagem={contagem} grande={destaque} />

                  {atual ? (
                    <span className="mt-4 inline-flex items-center gap-2 rounded-md bg-brl-primary px-3 py-1.5 text-sm font-medium text-white">
                      <Play className="h-3.5 w-3.5 fill-current" />
                      {comecou ? "Continuar assistindo" : "Assistir agora"}
                    </span>
                  ) : destaque && !bloqueada ? (
                    // Primeira do módulo liberada: o convite existe, mas em
                    // contorno — botão sólido é só o da aula da vez.
                    <span className="mt-4 inline-flex items-center gap-2 rounded-md border border-brl-primary/40 px-3 py-1.5 text-sm font-medium text-brl-primary">
                      <Play className="h-3.5 w-3.5 fill-current" />
                      {estado === "concluida" ? "Assistir de novo" : "Assistir agora"}
                    </span>
                  ) : (
                    bloqueada && (
                      // A bloqueada diz o que FAZER, e não só que está travada:
                      // o cadeado no nó já disse "travada". Nas liberadas a
                      // fileira de dados acima já substituiu a legenda.
                      <span className="mt-1.5 block text-xs text-muted-foreground">
                        Conclua a aula anterior para abrir
                      </span>
                    )
                  )}
                </span>
              </button>
            </div>
          </motion.li>
        );
      })}
    </ol>
  );
}
