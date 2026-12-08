/**
 * A linguagem visual dos estados de uma aula, num lugar só.
 *
 * O problema que isto resolve: com uma marca VERDE, usar o verde genérico do
 * Tailwind para "concluída" (era `bg-green-500`) põe dois verdes competindo, e
 * nenhum significa nada. A regra agora é:
 *
 *   sólido = aja agora     tinta = já foi     cinza = travado
 *
 * Concluída RECUA de propósito. Se ela ficasse sólida como a próxima aula, o
 * aluno perderia de vista onde continuar — que é a única pergunta que ele faz
 * ao abrir a trilha.
 *
 * Vive aqui, e não dentro de um componente, porque a trilha e o índice do curso
 * são telas diferentes que precisam concordar: um item marcado como concluído
 * de um lado e como disponível do outro é bug de percepção.
 */

export type EstadoAula = "concluida" | "atual" | "disponivel" | "bloqueada";

export function estadoDaAula(opts: {
  concluida: boolean;
  bloqueada: boolean;
  /** A aula aberta agora, ou a próxima sugerida na visão geral. */
  emFoco?: boolean;
}): EstadoAula {
  if (opts.bloqueada) return "bloqueada";
  if (opts.concluida) return "concluida";
  return opts.emFoco ? "atual" : "disponivel";
}

/** Classes do círculo do ícone à esquerda do título. */
export const CIRCULO_POR_ESTADO: Record<EstadoAula, string> = {
  atual: "bg-brl-primary text-white shadow-sm",
  disponivel: "bg-brl-primary/10 text-brl-primary",
  concluida: "bg-brl-primary/10 text-brl-primary",
  bloqueada: "bg-muted text-muted-foreground",
};

/** Classes da linha inteira (borda e fundo). */
export const LINHA_POR_ESTADO: Record<EstadoAula, string> = {
  // Só a atual ganha borda colorida: é o alvo do clique.
  atual: "border-brl-primary bg-brl-primary/5",
  disponivel: "border-border bg-card hover:bg-muted/50",
  concluida: "border-border bg-card hover:bg-muted/50",
  bloqueada: "border-border bg-muted/30 cursor-not-allowed",
};

/**
 * Texto de apoio abaixo do título. `duracao` entra quando existir.
 *
 * A duração vem SEMPRE acompanhada de "de vídeo". Sozinho, o valor do banco é
 * ambíguo até a leitura errada: "12:30" solto embaixo de um título lê como
 * horário de aula ao vivo, não como a duração da gravação. O campo é texto
 * livre preenchido pelo staff ("12:30", "8 min"), então a desambiguação tem de
 * vir da moldura, não do formato.
 */
export function legendaDoEstado(estado: EstadoAula, duracao?: string | null): string {
  const video = duracao ? `${duracao} de vídeo` : null;
  if (estado === "bloqueada") return "Bloqueada";
  if (estado === "concluida") return video ? `Concluída · ${video}` : "Concluída";
  if (estado === "atual") return video ? `Continuar · ${video}` : "Continuar";
  return video ?? "Vídeo aula";
}

/** Estado de um trecho da trilha — o pedaço de linha ENTRE duas aulas. */
export type EstadoConector = "feito" | "ativo" | "inerte";

/**
 * Que aparência tem o trecho que liga a aula de cima à de baixo.
 *
 * A regra segue a mesma lógica dos estados de aula: o caminho já percorrido é
 * sólido, o trecho que o aluno tem pela frente AGORA é o único que se move, e o
 * que vem depois fica inerte.
 *
 * Só existe UM trecho `ativo` por trilha, porque só existe uma aula `atual` —
 * é isso que faz a animação apontar um lugar em vez de virar enfeite. Se dois
 * trechos brilhassem, nenhum diria "vá por aqui".
 */
export function estadoDoConector(deCima: EstadoAula, _deBaixo: EstadoAula): EstadoConector {
  if (deCima === "atual") return "ativo";
  if (deCima === "concluida") return "feito";
  return "inerte";
}

/** Classes do trilho de cada trecho. O brilho do `ativo` é do componente. */
export const CONECTOR_POR_ESTADO: Record<EstadoConector, string> = {
  feito: "bg-brl-primary",
  ativo: "bg-brl-primary/30",
  inerte: "bg-border",
};
