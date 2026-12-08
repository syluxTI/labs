import type { Etapa } from "@/hooks/academia/useAcademiaJornada";
import { localizarAula } from "./painel-inicial";
import { percentualTrilha } from "./trajetoria";

/**
 * A tela de Início do aluno: o próximo passo, o estado das disciplinas e o que
 * ficou pendente.
 *
 * As três perguntas moram aqui, fora do componente, porque as três erram
 * CALADAS — nenhuma quebra a tela, todas ficam simplesmente mentindo. Apontar o
 * botão para a aula errada, mostrar como concluída uma disciplina em que falta
 * a prova, ou cobrar uma pendência já resolvida são erros que, dentro do JSX,
 * só olho humano pegaria. No vitest, não.
 *
 * NÃO confundir com `painel-inicial.ts`, que decide outra coisa: quais painéis
 * da trilha nascem abertos. Os nomes são parecidos, o assunto não é.
 *
 * As funções devolvem ESTADO, nunca texto de tela. Copy é do componente — do
 * contrário todo ajuste de palavra quebraria um teste, e o teste passaria a ser
 * cobrado como burocracia em vez de rede.
 */

/** O mínimo de uma aula para o Início. Os campos de imagem alimentam `imagemDaAula`. */
export interface AulaDoInicio {
  id: string;
  title: string;
  duration?: string | null;
  capa_url?: string | null;
  thumbnail_url?: string | null;
  panda_video_url?: string | null;
}

export interface ModuloDoInicio {
  id: string;
  title: string;
  aulas: AulaDoInicio[];
}

export interface DisciplinaDoInicio {
  id: string;
  title: string;
  modulos: ModuloDoInicio[];
}

/* -------------------------------------------------------------------------- */
/* 1. O próximo passo                                                          */
/* -------------------------------------------------------------------------- */

/**
 * O que o aluno tem para fazer AGORA.
 *
 * Na EBAC o cartão equivalente sempre aponta para uma aula, porque lá a
 * plataforma é catálogo de cursos. Aqui é uma jornada com etapas, e o próximo
 * passo com frequência NÃO é uma aula — é fazer o diagnóstico ou esperar a
 * devolutiva. Um cartão que só soubesse falar de aula ficaria vazio justamente
 * para o aluno recém-chegado, que é quem mais precisa dele.
 */
export type ProximoPasso =
  | { tipo: "boas_vindas" }
  | { tipo: "diagnostico" }
  | { tipo: "devolutiva"; marcada: boolean }
  /**
   * A conversa já aconteceu e a trilha ainda não abriu — o relatório está com a
   * equipe. É o ÚNICO estado da jornada em que a espera não depende do aluno, e
   * por isso precisa de nome próprio: sem ele o cartão continuaria dizendo
   * "depois dela sua trilha abre" sobre uma reunião que já passou, por tempo
   * indeterminado, e o aluno ficaria procurando o que fazer.
   */
  | { tipo: "aguardando_relatorio" }
  | {
      tipo: "aula";
      aula: AulaDoInicio;
      disciplina: string | null;
      modulo: string | null;
      /** 0–100 do vídeo já assistido, para o cartão dizer onde ele parou. */
      percentAssistido: number;
    }
  /** Na trilha, com aula publicada, mas nenhuma liberada — prova de módulo trancando. */
  | { tipo: "trilha_travada" }
  /** Todas as aulas concluídas. */
  | { tipo: "trilha_concluida" }
  /** A trilha ainda não tem aula publicada. */
  | { tipo: "trilha_sem_conteudo" }
  | { tipo: "concluida" };

export interface EntradaDoPasso {
  etapa: Etapa;
  disciplinas: DisciplinaDoInicio[] | undefined;
  /** Já vem calculada de `buildAcademiaLockStatus` — não recalcular aqui. */
  proximaAula: AulaDoInicio | null;
  concluidas: Set<string>;
  /** Total de aulas publicadas e liberáveis (o `flatAulas` do lock). */
  totalAulas: number;
  percentAssistido: number;
  devolutivaMarcada: boolean;
  /** A devolutiva já terminou. Vem do servidor, não do relógio do browser. */
  devolutivaJaAconteceu: boolean;
}

export function proximoPasso(e: EntradaDoPasso): ProximoPasso {
  switch (e.etapa) {
    case "boas_vindas":
      return { tipo: "boas_vindas" };
    case "diagnostico":
      return { tipo: "diagnostico" };
    case "devolutiva":
      // A ordem importa: quem já teve a conversa não pode ler "depois dela sua
      // trilha abre".
      if (e.devolutivaJaAconteceu) return { tipo: "aguardando_relatorio" };
      return { tipo: "devolutiva", marcada: e.devolutivaMarcada };
    case "concluida":
      return { tipo: "concluida" };
  }

  if (e.proximaAula) {
    const onde = localizarAula(e.disciplinas, e.proximaAula.id);
    return {
      tipo: "aula",
      aula: e.proximaAula,
      disciplina: onde ? tituloDaDisciplina(e.disciplinas, onde.disciplina) : null,
      modulo: onde ? tituloDoModulo(e.disciplinas, onde.modulo) : null,
      percentAssistido: e.percentAssistido,
    };
  }

  // Sem próxima aula há TRÊS motivos diferentes, e eles têm a mesma cara na
  // ausência de `proximaAula`. Dizer "parabéns, você terminou" para quem está
  // travado numa prova — ou para quem entrou antes de existir conteúdo — é o
  // erro que esta separação evita.
  if (e.totalAulas === 0) return { tipo: "trilha_sem_conteudo" };
  const feitas = contarConcluidas(e.disciplinas, e.concluidas);
  if (feitas >= e.totalAulas) return { tipo: "trilha_concluida" };
  return { tipo: "trilha_travada" };
}

function tituloDaDisciplina(
  disciplinas: DisciplinaDoInicio[] | undefined,
  id: string,
): string | null {
  return (disciplinas ?? []).find((d) => d.id === id)?.title ?? null;
}

function tituloDoModulo(
  disciplinas: DisciplinaDoInicio[] | undefined,
  id: string,
): string | null {
  for (const d of disciplinas ?? []) {
    const m = d.modulos.find((x) => x.id === id);
    if (m) return m.title;
  }
  return null;
}

function contarConcluidas(
  disciplinas: DisciplinaDoInicio[] | undefined,
  concluidas: Set<string>,
): number {
  let n = 0;
  for (const d of disciplinas ?? []) {
    for (const m of d.modulos) {
      for (const a of m.aulas) if (concluidas.has(a.id)) n += 1;
    }
  }
  return n;
}

/* -------------------------------------------------------------------------- */
/* 2. As disciplinas                                                           */
/* -------------------------------------------------------------------------- */

export type EstadoDaDisciplina = "concluida" | "em_curso" | "disponivel" | "bloqueada";

export interface ResumoDaDisciplina {
  id: string;
  titulo: string;
  feitas: number;
  total: number;
  percentual: number;
  estado: EstadoDaDisciplina;
  /**
   * Aula que o clique abre, ou null.
   *
   * Null tem dois significados legítimos — disciplina bloqueada e disciplina
   * sem aula — e nos dois o cartão manda para a trilha em vez de montar
   * `/academia/trilha/undefined`, que renderiza uma tela de aula inexistente.
   */
  aulaParaAbrir: string | null;
}

export interface Liberacao {
  disciplinaLiberada: (id: string) => boolean;
  aulaLiberada: (id: string) => boolean;
}

export function resumirDisciplinas(
  disciplinas: DisciplinaDoInicio[] | undefined,
  concluidas: Set<string>,
  liberacao: Liberacao,
): ResumoDaDisciplina[] {
  return (disciplinas ?? []).map((d) => {
    const aulas = d.modulos.flatMap((m) => m.aulas);
    const feitas = aulas.filter((a) => concluidas.has(a.id)).length;
    const liberada = liberacao.disciplinaLiberada(d.id);

    // `percentualTrilha` e não a divisão à mão: com zero aula publicada a conta
    // dá NaN, e o React imprime "NaN%" sem reclamar de nada.
    const percentual = percentualTrilha(feitas, aulas.length);

    let estado: EstadoDaDisciplina;
    if (!liberada) estado = "bloqueada";
    else if (aulas.length > 0 && feitas >= aulas.length) estado = "concluida";
    else if (feitas > 0) estado = "em_curso";
    else estado = "disponivel";

    // Retomar é mais útil do que recomeçar: primeiro a aula liberada que falta;
    // não havendo nenhuma (disciplina inteira feita), a primeira liberada.
    const aulaParaAbrir = liberada
      ? aulas.find((a) => liberacao.aulaLiberada(a.id) && !concluidas.has(a.id))?.id ??
        aulas.find((a) => liberacao.aulaLiberada(a.id))?.id ??
        null
      : null;

    return { id: d.id, titulo: d.title, feitas, total: aulas.length, percentual, estado, aulaParaAbrir };
  });
}

/* -------------------------------------------------------------------------- */
/* 3. As pendências                                                            */
/* -------------------------------------------------------------------------- */

export type Pendencia =
  | { tipo: "diagnostico" }
  | { tipo: "devolutiva_sem_data" }
  | { tipo: "prova_modulo"; moduloId: string; moduloTitulo: string; avaliacaoId: string }
  | {
      tipo: "atividade_modulo";
      moduloId: string;
      moduloTitulo: string;
      avaliacaoId: string;
      titulo: string;
    }
  | { tipo: "mensagens"; quantidade: number };

export interface EntradaDasPendencias {
  /** O que o cartão de cima já está dizendo — para a lista não repetir. */
  passo: ProximoPasso;
  etapa: Etapa;
  disciplinas: DisciplinaDoInicio[] | undefined;
  concluidas: Set<string>;
  devolutivaMarcada: boolean;
  naoLidas: number;
  moduloLiberado: (id: string) => boolean;
  /** "Vencido" no sentido de superado: aulas feitas E prova aprovada. Vem do servidor. */
  moduloVencido: (id: string) => boolean;
  provaDoModulo: (moduloId: string) => { id: string } | null;
  atividadesDoModulo: (moduloId: string) => { id: string; title: string }[];
  aprovadoEm: (avaliacaoId: string) => boolean;
  entregue: (avaliacaoId: string) => boolean;
}

/**
 * O que trava o avanço, em ordem de quanto trava.
 *
 * Duas regras que valem mais que a lista em si:
 *
 * NÃO REPETE O CARTÃO DE CIMA. Quando o próximo passo já é "faça o
 * diagnóstico", listar "diagnóstico pendente" logo abaixo é a mesma frase duas
 * vezes na mesma tela. As entradas continuam existindo na função porque ela
 * precisa ser total — some a duplicata, não o caso.
 *
 * PROVA DE MÓDULO SÓ ENTRA QUANDO AS AULAS ACABARAM. Um módulo com aulas pela
 * metade não tem "prova pendente": tem aula pendente, que é o que o cartão de
 * cima já manda fazer. Cobrar a prova ali seria cobrar algo que o servidor nem
 * deixa abrir.
 */
export function pendencias(e: EntradaDasPendencias): Pendencia[] {
  const lista: Pendencia[] = [];

  if (e.etapa === "diagnostico" && e.passo.tipo !== "diagnostico") {
    lista.push({ tipo: "diagnostico" });
  }

  if (e.etapa === "devolutiva" && !e.devolutivaMarcada && e.passo.tipo !== "devolutiva") {
    lista.push({ tipo: "devolutiva_sem_data" });
  }

  for (const d of e.disciplinas ?? []) {
    for (const m of d.modulos) {
      if (!e.moduloLiberado(m.id)) continue;

      const aulasFeitas = m.aulas.every((a) => e.concluidas.has(a.id));
      const prova = e.provaDoModulo(m.id);
      if (prova && aulasFeitas && !e.moduloVencido(m.id) && !e.aprovadoEm(prova.id)) {
        lista.push({
          tipo: "prova_modulo",
          moduloId: m.id,
          moduloTitulo: m.title,
          avaliacaoId: prova.id,
        });
      }

      for (const atividade of e.atividadesDoModulo(m.id)) {
        if (e.entregue(atividade.id)) continue;
        lista.push({
          tipo: "atividade_modulo",
          moduloId: m.id,
          moduloTitulo: m.title,
          avaliacaoId: atividade.id,
          titulo: atividade.title,
        });
      }
    }
  }

  if (e.naoLidas > 0) lista.push({ tipo: "mensagens", quantidade: e.naoLidas });

  return lista;
}
