/**
 * Tradução dos eventos de `academia.atividade_log` para a linha do tempo.
 *
 * O log é escrito por `academia.log_evento` a partir das RPCs do aluno, com
 * `event_type` em snake_case. A tela do CS mostra isso para uma pessoa, então a
 * tradução precisa existir em algum lugar — aqui, testável, e não espalhada em
 * ternários dentro do JSX.
 */

export const EVENTOS_CONHECIDOS = [
  "matricula_criada",
  "boas_vindas_concluidas",
  "diagnostico_iniciado",
  "diagnostico_concluido",
  "aula_concluida",
  "tentativa_iniciada",
  "tentativa_submetida",
  "tentativa_corrigida",
  "etapa_alterada_pelo_admin",
] as const;

export type EventoConhecido = (typeof EVENTOS_CONHECIDOS)[number];

const ROTULOS: Record<EventoConhecido, string> = {
  matricula_criada: "Entrou na Academia",
  boas_vindas_concluidas: "Concluiu as boas-vindas",
  diagnostico_iniciado: "Começou o diagnóstico",
  diagnostico_concluido: "Concluiu o diagnóstico",
  aula_concluida: "Concluiu uma aula",
  tentativa_iniciada: "Começou uma avaliação",
  tentativa_submetida: "Enviou uma avaliação",
  tentativa_corrigida: "Avaliação corrigida",
  etapa_alterada_pelo_admin: "Etapa alterada pelo admin",
};

/**
 * Agrupa os eventos para colorir a linha do tempo.
 *
 * `alerta` existe para o que NÃO foi o aluno que fez: hoje só a troca de etapa
 * pelo admin, que é a única forma de a jornada andar para trás e a primeira
 * coisa a procurar quando um aluno reclama de ter perdido acesso.
 */
export type CategoriaEvento = "jornada" | "conteudo" | "avaliacao" | "alerta";

const CATEGORIAS: Record<EventoConhecido, CategoriaEvento> = {
  matricula_criada: "jornada",
  boas_vindas_concluidas: "jornada",
  diagnostico_iniciado: "jornada",
  diagnostico_concluido: "jornada",
  aula_concluida: "conteudo",
  tentativa_iniciada: "avaliacao",
  tentativa_submetida: "avaliacao",
  tentativa_corrigida: "avaliacao",
  etapa_alterada_pelo_admin: "alerta",
};

/**
 * Rótulo do evento.
 *
 * Evento desconhecido NÃO some da linha do tempo: vira o próprio `event_type`
 * com os underscores trocados por espaço. Esconder faria um evento novo (de um
 * bloco futuro) desaparecer da trajetória sem ninguém notar — que é o oposto do
 * que a tela existe para fazer.
 */
export function rotuloEvento(eventType: string): string {
  return ROTULOS[eventType as EventoConhecido] ?? eventType.replace(/_/g, " ");
}

export function categoriaEvento(eventType: string): CategoriaEvento {
  return CATEGORIAS[eventType as EventoConhecido] ?? "jornada";
}

export function eventoConhecido(eventType: string): boolean {
  return eventType in ROTULOS;
}

/** Nome da etapa da jornada para leitura humana. */
export const ROTULOS_ETAPA: Record<string, string> = {
  boas_vindas: "Boas-vindas",
  diagnostico: "Diagnóstico",
  devolutiva: "Devolutiva",
  trilha: "Trilha",
  concluida: "Concluída",
};

export function rotuloEtapa(etapa: string): string {
  return ROTULOS_ETAPA[etapa] ?? etapa;
}

/**
 * Percentual de conclusão da trilha.
 *
 * Divisão por zero acontece de verdade: antes de existir aula publicada,
 * `total_aulas` é 0 e o percentual seria NaN, que o React renderiza como
 * "NaN%".
 */
export function percentualTrilha(concluidas: number, total: number): number {
  if (!total || total <= 0) return 0;
  return Math.min(100, Math.round((concluidas / total) * 100));
}

/**
 * Há quanto tempo foi a última atividade, em texto curto.
 *
 * É o sinal que o CS usa para achar quem parou — por isso a saída é grosseira
 * de propósito ("há 3 dias" basta; "há 3 dias e 4 horas" não ajuda a decidir
 * nada).
 */
export function tempoRelativo(iso: string | null, agora: Date): string {
  if (!iso) return "sem atividade";
  const ms = agora.getTime() - new Date(iso).getTime();
  if (Number.isNaN(ms)) return "sem atividade";
  const min = Math.floor(ms / 60000);
  if (min < 1) return "agora";
  if (min < 60) return `há ${min} min`;
  const horas = Math.floor(min / 60);
  if (horas < 24) return `há ${horas}h`;
  const dias = Math.floor(horas / 24);
  if (dias === 1) return "ontem";
  if (dias < 30) return `há ${dias} dias`;
  const meses = Math.floor(dias / 30);
  return meses === 1 ? "há 1 mês" : `há ${meses} meses`;
}

/** true quando o aluno sumiu — o corte que a tela usa para destacar a linha. */
export const DIAS_PARA_INATIVO = 14;

export function alunoInativo(ultimaAtividade: string | null, agora: Date): boolean {
  if (!ultimaAtividade) return true;
  const ms = agora.getTime() - new Date(ultimaAtividade).getTime();
  if (Number.isNaN(ms)) return true;
  return ms > DIAS_PARA_INATIVO * 24 * 60 * 60 * 1000;
}
