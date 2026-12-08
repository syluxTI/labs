/**
 * Pool de consultores da Academia do Gestor.
 *
 * Por que existe separado de `_shared/cs-pool.ts`: aquele arquivo consulta
 * `core.meetings` e `core.cycles` em quase toda função — generalizá-lo mexeria
 * no agendamento de um produto que já roda com clientes reais. Este é o mesmo
 * desenho, na escala do que a Academia precisa: sem ciclo, sem engagement, sem
 * consultor vinculado.
 *
 * O que É reusado sem cópia: `gcal-busy.ts` inteiro. Ler a ocupação real da
 * agenda de alguém não tem nada de específico de produto.
 *
 * ESSE DIA CHEGOU, e a fusão NÃO foi o caminho. Uma mesma professora passou a
 * atender Academia e CORE, e o trigger `tg_academia_pool_exclusivo` — que
 * recusava o cadastro cruzado — foi removido. O que fundiu não foram os pools:
 * foi a CONTA DE OCUPAÇÃO, que virou `shared.horario_ocupado_da_pessoa` e
 * `shared.reunioes_da_pessoa_no_dia`, enxergando Vanguard, CORE e Academia.
 * Os rosters seguem separados de propósito: quem atende cada produto é decisão
 * de operação, e a agenda da pessoa é uma só de qualquer jeito.
 *
 * A distribuição aqui é RODÍZIO (fila), e a fila MANDA: o aluno vê a agenda do
 * professor da vez, e só dela. Difere do CORE de propósito — lá a agenda manda e
 * a fila só desempata entre quem está livre no slot.
 *
 * E a fila é POR ÁREA DA DOR: o diagnóstico decide com que especialista o aluno
 * fala, e o rodízio só reparte a carga entre os que cobrem aquela área. Quem foi
 * pior em financeiro conversa com quem entende de financeiro. Consequência
 * aceita — e é dupla, porque as duas restrições se somam: área sem professor, ou
 * especialista da vez com a agenda cheia, significa NENHUM horário oferecido.
 * Em troca, a devolutiva nunca acontece com alguém de outra área.
 */
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  fetchGCalBusyMap,
  slotIsoBrazil,
  slotOverlapsBusy,
} from "./gcal-busy.ts";

export interface SlotSemHost {
  available_date: string;
  start_time: string;
  end_time: string;
}

function normalizarHora(t: string): string {
  return /^\d{2}:\d{2}$/.test(t) ? `${t}:00` : t;
}

function mesmaHora(a: string, b: string): boolean {
  return normalizarHora(a) === normalizarHora(b);
}

/** Quem pode receber reunião: pool ativo + Google Calendar conectado. */
export async function professoresElegiveis(admin: SupabaseClient): Promise<string[]> {
  const { data, error } = await admin.schema("academia").rpc("professores_elegiveis");
  if (error) throw error;
  return ((data ?? []) as { user_id: string }[]).map((r) => r.user_id);
}

/** A área em que o aluno foi pior no diagnóstico. */
export interface AreaDaDor {
  /** `financeiro | marketing | vendas | pessoas | processos | geral`. */
  area: string;
  bloco_id: string;
  bloco_titulo: string;
  nota: number;
}

/**
 * De que dor este aluno precisa falar.
 *
 * `null` = diagnóstico não concluído, ou nenhum bloco pontuado. Não é erro: é o
 * estado de quem ainda não chegou lá, e quem chama decide o que fazer (a
 * listagem já recusa antes, por outra regra).
 *
 * `area = 'geral'` é diferente de `null`: o diagnóstico existe, mas o título do
 * bloco mais fraco não casou com área nenhuma. Aí não há especialista a preferir
 * e o pool inteiro volta a valer — ver `professorDaVez`.
 */
export async function areaDaDor(
  admin: SupabaseClient,
  matriculaId: string,
): Promise<AreaDaDor | null> {
  const { data, error } = await admin
    .schema("academia")
    .rpc("area_da_dor", { p_matricula_id: matriculaId });
  if (error) throw error;
  const linhas = (data ?? []) as AreaDaDor[];
  return linhas[0] ?? null;
}

/**
 * De quem é a vez — dentro da área da dor do aluno.
 *
 * A REGRA VIVE NO SQL (`academia.professor_da_vez`), e não aqui, porque tem três
 * leitores: a listagem de horários, a confirmação do agendamento, e o painel do
 * admin (que mostra a próxima vez de cada área para a equipe conferir se o
 * rodízio está girando e se alguma dor ficou descoberta). Em TypeScript seriam
 * duas cópias divergindo em silêncio — o defeito que a migração de
 * `compute_host_availability` consertou.
 *
 * `area` null ou `'geral'` cai no pool inteiro. Área conhecida SEM professor que
 * a cubra devolve `null`, e é deliberado: a devolutiva é com quem entende da
 * dor, ou não é. Ver o cabeçalho da migração
 * `20260921200000_academia_devolutiva_com_especialista_da_dor`.
 */
export async function professorDaVez(
  admin: SupabaseClient,
  area?: string | null,
): Promise<string | null> {
  const { data, error } = await admin
    .schema("academia")
    .rpc("professor_da_vez", { p_area: area ?? null });
  if (error) throw error;
  return (data as string | null) ?? null;
}

/**
 * Os horários livres de UM professor, já cruzados com o Google Calendar dele.
 *
 * O aluno vê só horários, nunca nomes — mostrar o nome antes criaria a
 * expectativa de escolher a pessoa.
 */
export async function slotsDoProfessor(
  admin: SupabaseClient,
  professorId: string,
  fromDate: string,
  untilDate: string,
): Promise<SlotSemHost[]> {
  const { data, error } = await admin
    .schema("academia")
    .rpc("compute_host_availability", {
      host_uuid: professorId,
      from_date: fromDate,
      until_date: untilDate,
    });
  if (error) throw error;

  const slots = (data ?? []) as SlotSemHost[];
  if (slots.length === 0) return [];

  // Fail-closed (BRL-339): agenda que não conseguimos ler conta como ocupada.
  // Liberar por engano é marcar reunião em cima de compromisso real.
  const ocupacao = await fetchGCalBusyMap(
    admin,
    [professorId],
    `${fromDate}T00:00:00-03:00`,
    `${untilDate}T23:59:59-03:00`,
    true,
  );
  const ocupado = ocupacao.get(professorId) ?? [];

  return slots.filter(
    (s) =>
      !slotOverlapsBusy(
        slotIsoBrazil(s.available_date, s.start_time),
        slotIsoBrazil(s.available_date, s.end_time),
        ocupado,
      ),
  );
}

/**
 * O professor da vez está livre exatamente neste horário?
 *
 * Chamado na hora de MARCAR, e não na de listar. Entre uma coisa e outra a vez
 * pode ter passado para outra pessoa — outro aluno marcou no meio. Recomputar
 * aqui é o que impede o rodízio de ser furado por uma corrida.
 */
export async function professorLivreNoSlot(
  admin: SupabaseClient,
  professorId: string,
  sessionDate: string,
  startTime: string,
  endTime: string,
): Promise<boolean> {
  const livres = await slotsDoProfessor(admin, professorId, sessionDate, sessionDate);
  return livres.some((s) => mesmaHora(s.start_time, startTime) && mesmaHora(s.end_time, endTime));
}
