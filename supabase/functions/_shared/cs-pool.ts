/**
 * Shared CS pool helpers for Core leader/owner interview booking.
 *
 * Encapsulates the "fan compute_cs_pool_availability across CS users +
 * pick a host at the chosen slot" logic so the public token
 * flow (core-book-leader-interview) and the authenticated owner flow
 * (core-book-dono-interview) stay in sync.
 *
 * Suporta também filtragem por Google Calendar pessoal:
 *   - Um CS candidato é descartado se tem evento GCal Busy sobrepondo o slot
 *   - Se `cycleConsultantId` for fornecido e ele tem evento GCal Busy
 *     sobrepondo, o slot inteiro é eliminado (não importa quantos CS estejam
 *     livres — sem o consultor vinculado, a reunião não pode ocorrer)
 *
 * Decisão de produto: pool em "Opção A" — slot continua disponível se
 * algum CS está livre, mesmo que outro CS do pool tenha conflito. Eventos
 * GCal marcados como "Free" (transparency=transparent) são ignorados.
 */
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  fetchGCalBusyMap,
  slotIsoBrazil,
  slotOverlapsBusy,
} from "./gcal-busy.ts";

export interface PoolSlotRow {
  available_date: string;
  start_time: string;
  end_time: string;
  host_uuid: string;
}

export interface DedupedSlot {
  available_date: string;
  start_time: string;
  end_time: string;
}

export interface FetchPoolSlotsOptions {
  /**
   * Consultor vinculado ao ciclo (cycles.consultant_user_id). Se setado e
   * ele tiver evento GCal Busy sobrepondo um slot, esse slot é eliminado
   * por inteiro.
   */
  cycleConsultantId?: string | null;
  /**
   * Quando true, descarta candidatos CS que têm GCal Busy sobreposto e
   * (se `cycleConsultantId` setado) elimina slots em que o consultor está
   * ocupado no GCal.
   */
  applyGCalFilter?: boolean;
  /** Qual roster consultar. Ver `PoolRpc`. */
  pool?: PoolRpc;
}

/**
 * Os dois rosters do CORE, cada um com sua RPC de disponibilidade:
 *
 *   • `compute_cs_pool_availability`          → core.cs_pool, o time de CS que
 *     conduz entrevista do dono e de líderes;
 *   • `compute_diagnostico_pool_availability` → core.diagnostico_pool, as
 *     consultoras que apresentam o Diagnóstico.
 *
 * Trocar a RPC (em vez de filtrar a saída da do CS) é o que mantém os times
 * independentes: quem apresenta Diagnóstico não precisa entrar no pool de
 * entrevistas — se precisasse, entraria no rodízio de entrevista do dono,
 * que não é o trabalho dela.
 *
 * As duas aplicam as mesmas garantias: pool ativo + is_active_core + Google
 * Calendar conectado.
 */
export type PoolRpc =
  | "compute_cs_pool_availability"
  | "compute_diagnostico_pool_availability";

export function normalizeTime(t: string): string {
  if (/^\d{2}:\d{2}$/.test(t)) return `${t}:00`;
  return t;
}

/** Time-key for deduping slots regardless of HH:MM vs HH:MM:SS. */
function slotKey(date: string, st: string, et: string): string {
  return `${date}|${normalizeTime(st)}|${normalizeTime(et)}`;
}

function dedupeRows(rows: PoolSlotRow[]): DedupedSlot[] {
  const seen = new Set<string>();
  const out: DedupedSlot[] = [];
  for (const row of rows) {
    const key = slotKey(row.available_date, row.start_time, row.end_time);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      available_date: row.available_date,
      start_time: row.start_time,
      end_time: row.end_time,
    });
  }
  return out;
}

/**
 * Fetch pool availability for [fromDate, untilDate] inclusive and return
 * the unique (date, start, end) tuples — caller doesn't need to know which
 * CS users are available behind each slot.
 *
 * Quando `opts.applyGCalFilter` é true, cruza com os eventos Busy do GCal
 * pessoal de cada CS (e do consultor do ciclo, se setado) antes de dedupar.
 */
export async function fetchPoolSlots(
  admin: SupabaseClient,
  fromDate: string,
  untilDate: string,
  opts: FetchPoolSlotsOptions = {},
): Promise<DedupedSlot[]> {
  const { data, error } = await admin
    .schema("core")
    .rpc(opts.pool ?? "compute_cs_pool_availability", {
      from_date: fromDate,
      until_date: untilDate,
    });
  if (error) throw error;
  const rows = (data ?? []) as PoolSlotRow[];

  if (!opts.applyGCalFilter || rows.length === 0) {
    return dedupeRows(rows);
  }

  const csIds = Array.from(new Set(rows.map((r) => r.host_uuid)));
  const usersToCheck = opts.cycleConsultantId
    ? Array.from(new Set([...csIds, opts.cycleConsultantId]))
    : csIds;

  // Range em ISO Brasil (-03:00) cobrindo todo o intervalo de busca.
  const fromIso = `${fromDate}T00:00:00-03:00`;
  const toIso = `${untilDate}T23:59:59-03:00`;
  // BRL-339: booking do CORE é fail-closed — conta conectada cuja agenda não
  // conseguimos ler é tratada como ocupada, nunca liberada por engano.
  const busyMap = await fetchGCalBusyMap(admin, usersToCheck, fromIso, toIso, true);

  const consultorBusy = opts.cycleConsultantId
    ? busyMap.get(opts.cycleConsultantId) ?? []
    : [];

  const filtered = rows.filter((r) => {
    const slotStartIso = slotIsoBrazil(r.available_date, r.start_time);
    const slotEndIso = slotIsoBrazil(r.available_date, r.end_time);
    // Elimina o slot inteiro se o consultor do ciclo está ocupado
    if (opts.cycleConsultantId && slotOverlapsBusy(slotStartIso, slotEndIso, consultorBusy)) {
      return false;
    }
    // Descarta esse candidato CS se ele tem conflito no GCal
    const hostBusy = busyMap.get(r.host_uuid) ?? [];
    if (slotOverlapsBusy(slotStartIso, slotEndIso, hostBusy)) return false;
    return true;
  });

  return dedupeRows(filtered);
}

/**
 * Modo STRICT: lê apenas a disponibilidade do `hostUserId` específico
 * (geralmente `cycles.cs_user_id` — o CS responsável do cliente). Filtra
 * por GCal do próprio host + do consultor do ciclo (se setado).
 *
 * Substitui `fetchPoolSlots` pra fluxos onde o cliente tem CS dedicado e
 * não queremos substituição automática por outro CS do pool.
 */
export async function fetchHostSlots(
  admin: SupabaseClient,
  hostUserId: string,
  fromDate: string,
  untilDate: string,
  cycleConsultantId?: string | null,
): Promise<DedupedSlot[]> {
  const { data, error } = await admin
    .schema("core")
    .rpc("compute_host_availability", {
      host_uuid: hostUserId,
      from_date: fromDate,
      until_date: untilDate,
    });
  if (error) throw error;
  const rows = ((data ?? []) as Array<{
    available_date: string;
    start_time: string;
    end_time: string;
  }>).map((r) => ({
    available_date: r.available_date,
    start_time: r.start_time,
    end_time: r.end_time,
    host_uuid: hostUserId,
  } satisfies PoolSlotRow));

  if (rows.length === 0) return [];

  const usersToCheck = cycleConsultantId
    ? [hostUserId, cycleConsultantId]
    : [hostUserId];
  const fromIso = `${fromDate}T00:00:00-03:00`;
  const toIso = `${untilDate}T23:59:59-03:00`;
  // BRL-339: booking do CORE é fail-closed — conta conectada cuja agenda não
  // conseguimos ler é tratada como ocupada, nunca liberada por engano.
  const busyMap = await fetchGCalBusyMap(admin, usersToCheck, fromIso, toIso, true);
  const hostBusy = busyMap.get(hostUserId) ?? [];
  const consultorBusy = cycleConsultantId
    ? busyMap.get(cycleConsultantId) ?? []
    : [];

  const filtered = rows.filter((r) => {
    const slotStartIso = slotIsoBrazil(r.available_date, r.start_time);
    const slotEndIso = slotIsoBrazil(r.available_date, r.end_time);
    if (slotOverlapsBusy(slotStartIso, slotEndIso, hostBusy)) return false;
    if (cycleConsultantId && slotOverlapsBusy(slotStartIso, slotEndIso, consultorBusy)) {
      return false;
    }
    return true;
  });
  return dedupeRows(filtered);
}

export interface HostConflict {
  /** Onde o choque foi encontrado — só para a mensagem de erro. */
  source: "core" | "vanguard" | "block";
  /** Janela ocupada, `HH:MM-HH:MM`. */
  window: string;
}

/** Sobreposição meia-aberta, SEM buffer: [aSt, aEt) ∩ [bSt, bEt) ≠ ∅. */
function overlaps(aSt: string, aEt: string, bSt: string, bEt: string): boolean {
  return !(normalizeTime(aSt) >= normalizeTime(bEt) ||
    normalizeTime(aEt) <= normalizeTime(bSt));
}

const hhmm = (t: string) => normalizeTime(t).slice(0, 5);

/**
 * Checagem de choque real na agenda de `hostUserId` para uma janela
 * arbitrária: reunião CORE ativa, sessão Vanguard ativa ou bloqueio manual
 * que sobreponha [startTime, endTime).
 *
 * Diferente de `validateHostSlot`, NÃO exige que a janela seja um dos 5
 * slots fixos de `compute_host_availability` nem aplica o buffer de 30 min:
 * é um guard-rail para o staff, que legitimamente marca fora da grade
 * (a quinzenal, por exemplo, dura 1h30). Aqui só interessa o que de fato
 * colide.
 *
 * `excludeMeetingId` tira a própria reunião da conta — reagendar para uma
 * janela que engloba a atual não é choque consigo mesma.
 *
 * Retorna o primeiro conflito encontrado, ou null se está livre.
 */
export async function findHostConflict(
  admin: SupabaseClient,
  hostUserId: string,
  sessionDate: string,
  startTime: string,
  endTime: string,
  opts: { excludeMeetingId?: string } = {},
): Promise<HostConflict | null> {
  const [coreRes, vanguardRes, blockRes] = await Promise.all([
    admin
      .schema("core")
      .from("meetings")
      .select("id, start_time, end_time")
      .eq("consultant_user_id", hostUserId)
      .eq("session_date", sessionDate)
      .in("status", ["scheduled", "confirmed"]),
    admin
      .from("consulting_sessions")
      .select("start_time, end_time")
      .eq("consultant_id", hostUserId)
      .eq("session_date", sessionDate)
      .in("status", ["scheduled", "confirmed"]),
    admin
      .schema("shared")
      .from("consultant_blocked_times")
      .select("start_time, end_time")
      .eq("consultant_id", hostUserId)
      .eq("block_date", sessionDate),
  ]);
  if (coreRes.error) throw coreRes.error;
  if (vanguardRes.error) throw vanguardRes.error;
  if (blockRes.error) throw blockRes.error;

  for (const m of (coreRes.data ?? []) as Array<{
    id: string;
    start_time: string;
    end_time: string;
  }>) {
    if (opts.excludeMeetingId && m.id === opts.excludeMeetingId) continue;
    if (overlaps(startTime, endTime, m.start_time, m.end_time)) {
      return { source: "core", window: `${hhmm(m.start_time)}-${hhmm(m.end_time)}` };
    }
  }
  for (const s of (vanguardRes.data ?? []) as Array<{
    start_time: string;
    end_time: string;
  }>) {
    if (overlaps(startTime, endTime, s.start_time, s.end_time)) {
      return { source: "vanguard", window: `${hhmm(s.start_time)}-${hhmm(s.end_time)}` };
    }
  }
  for (const b of (blockRes.data ?? []) as Array<{
    start_time: string;
    end_time: string;
  }>) {
    if (overlaps(startTime, endTime, b.start_time, b.end_time)) {
      return { source: "block", window: `${hhmm(b.start_time)}-${hhmm(b.end_time)}` };
    }
  }
  return null;
}

/**
 * Modo STRICT: valida que `hostUserId` está livre num slot específico,
 * respeitando compute_host_availability (que cobre consulting_sessions,
 * core.meetings, blocks, calendar_event_busy_slots) + GCal pessoal dele e
 * do consultor do ciclo (se setado). Retorna true se pode marcar.
 */
export async function validateHostSlot(
  admin: SupabaseClient,
  hostUserId: string,
  sessionDate: string,
  startTime: string,
  endTime: string,
  cycleConsultantId?: string | null,
): Promise<boolean> {
  const stNorm = normalizeTime(startTime);
  const etNorm = normalizeTime(endTime);

  const { data: slots, error } = await admin
    .schema("core")
    .rpc("compute_host_availability", {
      host_uuid: hostUserId,
      from_date: sessionDate,
      until_date: sessionDate,
    });
  if (error) throw error;
  const slotOk = ((slots ?? []) as Array<{
    start_time: string;
    end_time: string;
  }>).some(
    (s) => normalizeTime(s.start_time) === stNorm && normalizeTime(s.end_time) === etNorm,
  );
  if (!slotOk) return false;

  // GCal filter
  const usersToCheck = cycleConsultantId
    ? [hostUserId, cycleConsultantId]
    : [hostUserId];
  const slotStartIso = slotIsoBrazil(sessionDate, startTime);
  const slotEndIso = slotIsoBrazil(sessionDate, endTime);
  // BRL-339: fail-closed no booking do CORE (ver fetchPoolSlots).
  const busyMap = await fetchGCalBusyMap(
    admin,
    usersToCheck,
    `${sessionDate}T00:00:00-03:00`,
    `${sessionDate}T23:59:59-03:00`,
    true,
  );
  if (slotOverlapsBusy(slotStartIso, slotEndIso, busyMap.get(hostUserId) ?? [])) {
    return false;
  }
  if (cycleConsultantId) {
    const consultorBusy = busyMap.get(cycleConsultantId) ?? [];
    if (slotOverlapsBusy(slotStartIso, slotEndIso, consultorBusy)) return false;
  }
  return true;
}

/**
 * Quais reuniões consomem a vez de quem as recebe.
 *
 * É UMA fila só, compartilhada pelos dois pools: receber uma entrevista do
 * dono manda a pessoa para o fim da fila também da apresentação do
 * Diagnóstico, e vice-versa. Foi assim que a alternância foi pedida — "caiu
 * para a A, a PRÓXIMA reunião cai para a B" — e é o que faz sentido quando as
 * mesmas duas pessoas atendem os dois rosters: com uma fila por tipo, quem
 * está nos dois pode receber duas reuniões seguidas, uma de cada fila, e do
 * lado de fora isso parece a distribuição quebrada de novo.
 *
 * Só as reuniões que o pool distribui entram na conta. Ficam de fora:
 *
 *   • quinzenal, consolidação e afins — trabalho da carteira própria de cada
 *     uma. Se contassem, quem tem carteira grande seria empurrada para o fim
 *     da fila o tempo todo, que é exatamente o viés que este rodízio remove;
 *   • entrevista de líder — não passa por pool nenhum (o host é o CS do
 *     engagement, fixado no convite), então não é vez de ninguém.
 */
const ROTATION_KINDS = ["entrevista_dono", "devolutiva"];

/**
 * Quantas distribuições recentes olhar para montar a fila. Com 2-5 pessoas no
 * pool isso cobre meses de histórico; quem não aparece nesse recorte está há
 * tempo demais sem receber e entra na frente de qualquer forma.
 */
const ROTATION_LOOKBACK = 200;

/**
 * Escolhe quem conduz o slot entre as pessoas do pool livres nele, por
 * RODÍZIO: a vez é sempre de quem está há mais tempo sem receber uma reunião
 * distribuída por pool — entrevista do dono e apresentação do Diagnóstico
 * dividem a MESMA fila, ver `ROTATION_KINDS`.
 *
 * Isto era antes "menos carregada primeiro" (reuniões no dia + nos 7 dias
 * seguintes). Na prática o efeito saiu invertido: quem já tem carteira grande
 * — e por isso muitas reuniões à frente — perde toda comparação e para de
 * receber entrevistas novas, enquanto a agenda mais vazia recebe todas. O
 * critério agora é a ordem da fila, não o tamanho da agenda: se a última
 * reunião caiu para a A, a próxima cai para a B, e depois volta para a A —
 * mesmo que as duas sejam de tipos diferentes.
 *
 * A fila é derivada das próprias reuniões já distribuídas (`created_at` da
 * última que cada candidata recebeu) em vez de um ponteiro guardado: não há
 * estado para dessincronizar, e quem acabou de entrar no pool — ou ficou de
 * fora um tempo — entra na frente, que é o comportamento certo.
 *
 * Reunião cancelada não conta: ela não virou trabalho, então não consome a
 * vez de quem a recebeu.
 *
 * O slot manda mais que a fila: se a próxima da vez está ocupada no horário
 * escolhido, ela é descartada antes do ranking e mantém a posição — recebe a
 * próxima em que estiver livre.
 *
 * Empate (duas candidatas sem histórico) desempata pela carga do dia, depois
 * da semana, e por fim aleatoriamente.
 *
 * Quando `cycleConsultantId` é fornecido e ele tem GCal Busy no slot, retorna
 * null (slot inviável). Candidatos CS com conflito GCal no slot também são
 * descartados antes do ranking.
 *
 * Returns null when no CS is free at the slot.
 */
export async function pickNextCSForSlot(
  admin: SupabaseClient,
  sessionDate: string,
  startTime: string,
  endTime: string,
  cycleConsultantId?: string | null,
  pool: PoolRpc = "compute_cs_pool_availability",
): Promise<
  {
    hostUserId: string;
    ranking: Array<
      { id: string; lastAssignedAt: string | null; today: number; week: number }
    >;
  } | null
> {
  const stNorm = normalizeTime(startTime);
  const etNorm = normalizeTime(endTime);

  const { data: poolSlots, error } = await admin
    .schema("core")
    .rpc(pool, {
      from_date: sessionDate,
      until_date: sessionDate,
    });
  if (error) throw error;

  let candidateUuids = Array.from(
    new Set(
      ((poolSlots ?? []) as PoolSlotRow[])
        .filter(
          (s) =>
            normalizeTime(s.start_time) === stNorm &&
            normalizeTime(s.end_time) === etNorm,
        )
        .map((s) => s.host_uuid),
    ),
  );
  if (candidateUuids.length === 0) return null;

  // GCal filter
  const usersToCheck = cycleConsultantId
    ? Array.from(new Set([...candidateUuids, cycleConsultantId]))
    : candidateUuids;
  const slotStartIso = slotIsoBrazil(sessionDate, startTime);
  const slotEndIso = slotIsoBrazil(sessionDate, endTime);
  const fromIso = `${sessionDate}T00:00:00-03:00`;
  const toIso = `${sessionDate}T23:59:59-03:00`;
  // BRL-339: booking do CORE é fail-closed — conta conectada cuja agenda não
  // conseguimos ler é tratada como ocupada, nunca liberada por engano.
  const busyMap = await fetchGCalBusyMap(admin, usersToCheck, fromIso, toIso, true);

  if (cycleConsultantId) {
    const consultorBusy = busyMap.get(cycleConsultantId) ?? [];
    if (slotOverlapsBusy(slotStartIso, slotEndIso, consultorBusy)) {
      return null;
    }
  }

  candidateUuids = candidateUuids.filter((csId) => {
    const busy = busyMap.get(csId) ?? [];
    return !slotOverlapsBusy(slotStartIso, slotEndIso, busy);
  });
  if (candidateUuids.length === 0) return null;

  const weekEnd = new Date(`${sessionDate}T00:00:00Z`);
  weekEnd.setUTCDate(weekEnd.getUTCDate() + 7);
  const weekEndStr = weekEnd.toISOString().slice(0, 10);

  const [rotation, coreLoad, vanguardLoad] = await Promise.all([
    // A fila: últimas reuniões distribuídas por pool, da mais recente para a
    // mais antiga, sem separar por tipo. `created_at` (e não a data da sessão)
    // porque a vez é consumida na hora em que a reunião é marcada, não na hora
    // em que ela acontece.
    admin
      .schema("core")
      .from("meetings")
      .select("consultant_user_id, created_at")
      .in("kind", ROTATION_KINDS)
      .in("consultant_user_id", candidateUuids)
      .neq("status", "cancelled")
      .order("created_at", { ascending: false })
      .limit(ROTATION_LOOKBACK),
    admin
      .schema("core")
      .from("meetings")
      .select("consultant_user_id, session_date")
      .in("consultant_user_id", candidateUuids)
      .gte("session_date", sessionDate)
      .lt("session_date", weekEndStr)
      .in("status", ["scheduled", "confirmed"]),
    admin
      .from("consulting_sessions")
      .select("consultant_id, session_date")
      .in("consultant_id", candidateUuids)
      .gte("session_date", sessionDate)
      .lt("session_date", weekEndStr)
      .in("status", ["scheduled", "confirmed"]),
  ]);
  if (rotation.error) throw rotation.error;

  // Ordenado desc, então a primeira ocorrência de cada uma é a mais recente.
  const lastAssignedAt = new Map<string, string>();
  for (
    const r of (rotation.data ?? []) as Array<{
      consultant_user_id: string;
      created_at: string;
    }>
  ) {
    if (!r.consultant_user_id) continue;
    if (!lastAssignedAt.has(r.consultant_user_id)) {
      lastAssignedAt.set(r.consultant_user_id, r.created_at);
    }
  }

  const todayCount = new Map<string, number>();
  const weekCount = new Map<string, number>();
  for (const id of candidateUuids) {
    todayCount.set(id, 0);
    weekCount.set(id, 0);
  }
  const tally = (id: string, d: string) => {
    weekCount.set(id, (weekCount.get(id) ?? 0) + 1);
    if (d === sessionDate) todayCount.set(id, (todayCount.get(id) ?? 0) + 1);
  };
  for (const r of (coreLoad.data ?? []) as Array<{
    consultant_user_id: string;
    session_date: string;
  }>) tally(r.consultant_user_id, r.session_date);
  for (const r of (vanguardLoad.data ?? []) as Array<{
    consultant_id: string;
    session_date: string;
  }>) tally(r.consultant_id, r.session_date);

  const ranked = candidateUuids
    .map((id) => {
      const last = lastAssignedAt.get(id) ?? null;
      return {
        id,
        lastAssignedAt: last,
        // Sem histórico = está na frente de quem já recebeu.
        lastMs: last ? Date.parse(last) : Number.NEGATIVE_INFINITY,
        today: todayCount.get(id) ?? 0,
        week: weekCount.get(id) ?? 0,
        jitter: Math.random(),
      };
    })
    .sort((a, b) => {
      if (a.lastMs !== b.lastMs) return a.lastMs - b.lastMs;
      if (a.today !== b.today) return a.today - b.today;
      if (a.week !== b.week) return a.week - b.week;
      return a.jitter - b.jitter;
    });

  return {
    hostUserId: ranked[0].id,
    ranking: ranked.map((r) => ({
      id: r.id,
      lastAssignedAt: r.lastAssignedAt,
      today: r.today,
      week: r.week,
    })),
  };
}
