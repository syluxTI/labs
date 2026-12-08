/**
 * O que a tela do diagnóstico deve mostrar.
 *
 * Existe por causa de um bug que custou 50 respostas jogadas fora. A tela tinha
 * um guard para quem ainda está nas boas-vindas — `matricula.etapa ===
 * "boas_vindas"` —, mas ele só dispara quando EXISTE matrícula. Um usuário do
 * time abrindo a tela para conferir não tem matrícula nenhuma: o guard passava
 * batido, o questionário aparecia, e cada resposta ia para uma RPC que
 * respondia "Nenhum diagnóstico em andamento", porque a sessão nunca tinha sido
 * aberta. O erro só ficava evidente no fim, ao clicar em concluir.
 *
 * A regra que resolve é uma só, e é ela que este arquivo guarda: **sem sessão
 * aberta, não se desenha o questionário**. Aceitar resposta que não tem onde ser
 * gravada é pior do que não aceitar — some sem avisar e o aluno refaz tudo.
 */

export type EstadoTelaDiagnostico =
  | "carregando"
  | "sem_matricula"
  | "aguardando_boas_vindas"
  | "sem_conteudo"
  | "abrindo_sessao"
  | "respondendo"
  | "concluido";

export function estadoTelaDiagnostico(opts: {
  carregando: boolean;
  /** `null`/`undefined` = quem olha não é aluno (staff, por exemplo). */
  matricula: { etapa: string } | null | undefined;
  /** Blocos publicados COM perguntas. */
  blocosPublicados: number;
  sessao: { status: string } | null | undefined;
  /** A abertura da sessão está em voo. */
  iniciando: boolean;
}): EstadoTelaDiagnostico {
  if (opts.carregando) return "carregando";

  // Antes de qualquer coisa: sem matrícula não há sessão possível, porque toda
  // RPC do diagnóstico resolve o aluno por `my_matricula_id()`.
  if (!opts.matricula) return "sem_matricula";

  if (opts.matricula.etapa === "boas_vindas") return "aguardando_boas_vindas";
  if (opts.blocosPublicados === 0) return "sem_conteudo";

  if (opts.sessao?.status === "concluido") return "concluido";
  if (opts.sessao?.status === "em_andamento") return "respondendo";

  // Tem matrícula, tem conteúdo, etapa certa — mas a sessão ainda não voltou.
  // Não é "respondendo": responder agora seria escrever no vazio.
  return "abrindo_sessao";
}

/**
 * O que a área do relatório mostra, depois do diagnóstico concluído.
 *
 * São três estados, e o que separa os dois primeiros é sutil o bastante para
 * merecer nome próprio: enquanto a resposta do servidor não chega, mostrar
 * "estamos preparando" faria a tela piscar uma promessa de espera para quem já
 * tem o documento pronto na mão.
 *
 * `preparando` cobre rascunho, geração em curso e falha — do lado do aluno os
 * três são a mesma coisa: alguém do time ainda precisa agir, e não há nada que
 * ele possa fazer a respeito. Quem enxerga a diferença é a fila de revisão do
 * staff, que é onde ela muda alguma decisão.
 */
export type EstadoDoRelatorio = "carregando" | "preparando" | "pronto";

export function estadoDoRelatorio(opts: {
  carregando: boolean;
  /** O relatório APROVADO. A RPC já filtra: rascunho nunca chega aqui. */
  relatorio: unknown | null | undefined;
}): EstadoDoRelatorio {
  if (opts.carregando) return "carregando";
  return opts.relatorio ? "pronto" : "preparando";
}
