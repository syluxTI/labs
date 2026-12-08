import {
  assertEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { findHostConflict, pickNextCSForSlot } from "./cs-pool.ts";

// --- Stubs -----------------------------------------------------------------

interface Rows {
  /** core.meetings do host no dia */
  core?: Array<{ id: string; start_time: string; end_time: string }>;
  /** public.consulting_sessions (Vanguard) do host no dia */
  vanguard?: Array<{ start_time: string; end_time: string }>;
  /** shared.consultant_blocked_times do host no dia */
  blocks?: Array<{ start_time: string; end_time: string }>;
}

/**
 * Client mínimo que devolve a lista certa por nome de tabela e aceita
 * qualquer encadeamento de .select/.eq/.in — o helper não depende de
 * filtragem no stub, só de qual tabela foi consultada.
 */
function makeAdmin(rows: Rows) {
  const byTable: Record<string, unknown[]> = {
    meetings: rows.core ?? [],
    consulting_sessions: rows.vanguard ?? [],
    consultant_blocked_times: rows.blocks ?? [],
  };
  const builder = (table: string) => {
    const result = Promise.resolve({ data: byTable[table] ?? [], error: null });
    const chain: Record<string, unknown> = {
      select: () => chain,
      eq: () => chain,
      in: () => chain,
      then: (...args: unknown[]) =>
        // deno-lint-ignore no-explicit-any
        (result.then as any)(...args),
    };
    return chain;
  };
  const api = {
    from: (table: string) => builder(table),
    schema: (_s: string) => api,
  };
  // deno-lint-ignore no-explicit-any
  return api as any;
}

const DATE = "2026-08-05";
const HOST = "host-uuid";

// --- Testes ----------------------------------------------------------------

Deno.test("agenda vazia → sem conflito", async () => {
  const c = await findHostConflict(makeAdmin({}), HOST, DATE, "14:30", "15:30");
  assertEquals(c, null);
});

Deno.test("reunião CORE sobreposta → conflito 'core' com a janela ocupada", async () => {
  const admin = makeAdmin({
    core: [{ id: "m1", start_time: "14:00:00", end_time: "15:00:00" }],
  });
  const c = await findHostConflict(admin, HOST, DATE, "14:30", "15:30");
  assertEquals(c, { source: "core", window: "14:00-15:00" });
});

Deno.test("encostar sem sobrepor não é conflito (intervalo meia-aberto)", async () => {
  // A reunião existente termina 14:30; a nova começa 14:30.
  const admin = makeAdmin({
    core: [{ id: "m1", start_time: "13:30:00", end_time: "14:30:00" }],
  });
  assertEquals(await findHostConflict(admin, HOST, DATE, "14:30", "15:30"), null);
  // E o espelho: a nova termina onde a existente começa.
  const admin2 = makeAdmin({
    core: [{ id: "m1", start_time: "15:30:00", end_time: "16:30:00" }],
  });
  assertEquals(await findHostConflict(admin2, HOST, DATE, "14:30", "15:30"), null);
});

Deno.test("sem buffer de 30 min — reunião colada é permitida", async () => {
  // compute_host_availability esconderia esse slot pelo buffer; o guard-rail
  // do staff não: aqui só importa choque real.
  const admin = makeAdmin({
    core: [{ id: "m1", start_time: "15:30:00", end_time: "16:30:00" }],
  });
  assertEquals(await findHostConflict(admin, HOST, DATE, "14:30", "15:30"), null);
});

Deno.test("a própria reunião não conflita consigo mesma", async () => {
  const admin = makeAdmin({
    core: [{ id: "m1", start_time: "14:30:00", end_time: "15:30:00" }],
  });
  assertEquals(
    await findHostConflict(admin, HOST, DATE, "14:30", "15:30", {
      excludeMeetingId: "m1",
    }),
    null,
  );
});

Deno.test("sessão Vanguard sobreposta → conflito 'vanguard'", async () => {
  const admin = makeAdmin({
    vanguard: [{ start_time: "15:00:00", end_time: "16:00:00" }],
  });
  assertEquals(await findHostConflict(admin, HOST, DATE, "14:30", "15:30"), {
    source: "vanguard",
    window: "15:00-16:00",
  });
});

Deno.test("bloqueio manual sobreposto → conflito 'block'", async () => {
  const admin = makeAdmin({
    blocks: [{ start_time: "00:00:00", end_time: "23:59:00" }],
  });
  assertEquals(await findHostConflict(admin, HOST, DATE, "14:30", "15:30"), {
    source: "block",
    window: "00:00-23:59",
  });
});

Deno.test("janela longa (quinzenal 1h30) enxerga choque fora da grade fixa", async () => {
  // 14:30-16:00 não é um dos 5 slots de compute_host_availability, então
  // validateHostSlot reprovaria por definição. Aqui o que vale é a colisão.
  const admin = makeAdmin({
    core: [{ id: "m1", start_time: "15:30:00", end_time: "16:30:00" }],
  });
  assertEquals(await findHostConflict(admin, HOST, DATE, "14:30", "16:00"), {
    source: "core",
    window: "15:30-16:30",
  });
});

Deno.test("aceita HH:MM e HH:MM:SS indistintamente", async () => {
  const admin = makeAdmin({
    core: [{ id: "m1", start_time: "14:30", end_time: "15:30" }],
  });
  assertEquals(await findHostConflict(admin, HOST, DATE, "15:00:00", "16:00:00"), {
    source: "core",
    window: "14:30-15:30",
  });
});

// --- pickNextCSForSlot: o rodízio -------------------------------------------

interface PickRows {
  /** Saída da RPC de disponibilidade do pool no dia. */
  pool: Array<{ start_time: string; end_time: string; host_uuid: string }>;
  /** Reuniões do kind do rodízio, da mais recente para a mais antiga. */
  rotation?: Array<{ consultant_user_id: string; created_at: string }>;
  /** core.meetings dos próximos 7 dias (carga, só desempate). */
  coreLoad?: Array<{ consultant_user_id: string; session_date: string }>;
  /** public.consulting_sessions dos próximos 7 dias (carga, só desempate). */
  vanguardLoad?: Array<{ consultant_id: string; session_date: string }>;
}

/** O que a chamada pediu ao banco — para asserções sobre os filtros. */
interface PickSpy {
  rpc: string | null;
  rotationKinds: string[] | null;
}

/**
 * Client mínimo para o rodízio. Distingue as duas consultas a `meetings`
 * pelo `.in("kind", …)`: só a da fila filtra por tipo.
 */
// deno-lint-ignore no-explicit-any
function makePickAdmin(rows: PickRows): { admin: any; spy: PickSpy } {
  const spy: PickSpy = { rpc: null, rotationKinds: null };

  const builder = (table: string) => {
    const state = { kinds: null as string[] | null };
    const resolve = () => {
      if (table === "staff_profiles") return [];
      if (table === "consulting_sessions") return rows.vanguardLoad ?? [];
      if (table === "meetings") {
        return state.kinds !== null ? (rows.rotation ?? []) : (rows.coreLoad ?? []);
      }
      return [];
    };
    const chain: Record<string, unknown> = {
      select: () => chain,
      eq: () => chain,
      neq: () => chain,
      in: (col: string, vals: string[]) => {
        if (col === "kind") {
          state.kinds = vals;
          spy.rotationKinds = vals;
        }
        return chain;
      },
      gte: () => chain,
      lt: () => chain,
      order: () => chain,
      limit: () => chain,
      then: (...args: unknown[]) =>
        // deno-lint-ignore no-explicit-any
        (Promise.resolve({ data: resolve(), error: null }).then as any)(...args),
    };
    return chain;
  };

  const api = {
    from: (table: string) => builder(table),
    schema: (_s: string) => api,
    rpc: (name: string) => {
      spy.rpc = name;
      const data = rows.pool.map((s) => ({
        available_date: DATE,
        start_time: s.start_time,
        end_time: s.end_time,
        host_uuid: s.host_uuid,
      }));
      return Promise.resolve({ data, error: null });
    },
  };
  // deno-lint-ignore no-explicit-any
  return { admin: api as any, spy };
}

const A = "cs-a";
const B = "cs-b";
const bothFree = [
  { start_time: "14:30:00", end_time: "15:30:00", host_uuid: A },
  { start_time: "14:30:00", end_time: "15:30:00", host_uuid: B },
];

Deno.test("rodízio: a vez é de quem recebeu há mais tempo", async () => {
  const { admin } = makePickAdmin({
    pool: bothFree,
    rotation: [
      { consultant_user_id: A, created_at: "2026-08-19T12:00:00+00:00" },
      { consultant_user_id: B, created_at: "2026-08-18T12:00:00+00:00" },
    ],
  });
  const picked = await pickNextCSForSlot(admin, DATE, "14:30", "15:30");
  assertEquals(picked?.hostUserId, B);
});

Deno.test("rodízio alterna: depois de B receber, a vez volta para A", async () => {
  const { admin } = makePickAdmin({
    pool: bothFree,
    // Mesmo histórico do teste anterior, mais a reunião que B acabou de receber.
    rotation: [
      { consultant_user_id: B, created_at: "2026-08-20T09:00:00+00:00" },
      { consultant_user_id: A, created_at: "2026-08-19T12:00:00+00:00" },
      { consultant_user_id: B, created_at: "2026-08-18T12:00:00+00:00" },
    ],
  });
  const picked = await pickNextCSForSlot(admin, DATE, "14:30", "15:30");
  assertEquals(picked?.hostUserId, A);
});

Deno.test("quem nunca recebeu entra na frente de quem já recebeu", async () => {
  const { admin } = makePickAdmin({
    pool: bothFree,
    rotation: [{ consultant_user_id: A, created_at: "2026-01-02T12:00:00+00:00" }],
  });
  const picked = await pickNextCSForSlot(admin, DATE, "14:30", "15:30");
  assertEquals(picked?.hostUserId, B);
});

Deno.test("agenda cheia não tira ninguém da fila", async () => {
  // A é a próxima da vez e tem MUITO mais reunião marcada na semana. Pelo
  // critério antigo (menos carregada primeiro) B levaria sempre; agora não.
  const { admin } = makePickAdmin({
    pool: bothFree,
    rotation: [
      { consultant_user_id: B, created_at: "2026-08-19T12:00:00+00:00" },
      { consultant_user_id: A, created_at: "2026-08-10T12:00:00+00:00" },
    ],
    coreLoad: Array.from({ length: 12 }, () => ({
      consultant_user_id: A,
      session_date: DATE,
    })),
  });
  const picked = await pickNextCSForSlot(admin, DATE, "14:30", "15:30");
  assertEquals(picked?.hostUserId, A);
});

Deno.test("o slot manda mais que a fila: quem não está livre não concorre", async () => {
  const { admin } = makePickAdmin({
    pool: [{ start_time: "14:30:00", end_time: "15:30:00", host_uuid: A }],
    rotation: [{ consultant_user_id: B, created_at: "2026-01-02T12:00:00+00:00" }],
  });
  const picked = await pickNextCSForSlot(admin, DATE, "14:30", "15:30");
  assertEquals(picked?.hostUserId, A);
  assertEquals(picked?.ranking.length, 1);
});

Deno.test("sem histórico dos dois, desempata pela carga do dia", async () => {
  const { admin } = makePickAdmin({
    pool: bothFree,
    coreLoad: [{ consultant_user_id: A, session_date: DATE }],
  });
  const picked = await pickNextCSForSlot(admin, DATE, "14:30", "15:30");
  assertEquals(picked?.hostUserId, B);
});

Deno.test("ninguém livre no slot → null", async () => {
  const { admin } = makePickAdmin({ pool: [] });
  assertEquals(await pickNextCSForSlot(admin, DATE, "14:30", "15:30"), null);
});

Deno.test("os dois pools dividem UMA fila, com os dois kinds distribuídos", async () => {
  const entrevistas = makePickAdmin({ pool: bothFree });
  await pickNextCSForSlot(entrevistas.admin, DATE, "14:30", "15:30");
  assertEquals(entrevistas.spy.rpc, "compute_cs_pool_availability");
  assertEquals(entrevistas.spy.rotationKinds, ["entrevista_dono", "devolutiva"]);

  const diagnostico = makePickAdmin({ pool: bothFree });
  await pickNextCSForSlot(
    diagnostico.admin,
    DATE,
    "14:30",
    "15:30",
    null,
    "compute_diagnostico_pool_availability",
  );
  // Roster diferente, MESMA fila: é o que faz A e B alternarem de verdade
  // quando as duas atendem os dois tipos.
  assertEquals(diagnostico.spy.rpc, "compute_diagnostico_pool_availability");
  assertEquals(diagnostico.spy.rotationKinds, ["entrevista_dono", "devolutiva"]);
});

Deno.test("reunião de OUTRO tipo também consome a vez", async () => {
  // A recebeu uma devolutiva depois da entrevista do dono de B. Mesmo pedindo
  // uma entrevista do dono agora, a vez é de B — foi assim que a alternância
  // foi pedida.
  const { admin } = makePickAdmin({
    pool: bothFree,
    rotation: [
      { consultant_user_id: A, created_at: "2026-08-21T13:00:00+00:00" },
      { consultant_user_id: B, created_at: "2026-08-20T13:00:00+00:00" },
    ],
  });
  const picked = await pickNextCSForSlot(admin, DATE, "14:30", "15:30");
  assertEquals(picked?.hostUserId, B);
});
