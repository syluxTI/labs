import {
  assertEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { fetchGCalBusyMap } from "./gcal-busy.ts";

// --- Stubs -----------------------------------------------------------------

type StaffRow = {
  id: string;
  google_refresh_token: string | null;
  google_calendar_connected: boolean | null;
};

/** Client mínimo que responde só à cadeia .from("staff_profiles").select().in(). */
function makeAdmin(rows: StaffRow[]) {
  return {
    from(_table: string) {
      return {
        select(_cols: string) {
          return {
            in(_col: string, _ids: string[]) {
              return Promise.resolve({ data: rows, error: null });
            },
          };
        },
      };
    },
    // deno-lint-ignore no-explicit-any
  } as any;
}

/**
 * Instala um fetch falso roteando por URL:
 *   - oauth2.googleapis.com/token  → refresh do access token
 *   - calendar/v3                  → listagem de eventos
 * `opts` controla o que cada rota devolve.
 */
function withFetch(
  opts: {
    tokenOk?: boolean;
    calendarOk?: boolean;
    calendarItems?: unknown[];
    calendarThrows?: boolean;
  },
  run: () => Promise<void>,
): () => Promise<void> {
  return async () => {
    const original = globalThis.fetch;
    Deno.env.set("GOOGLE_CLIENT_ID", "test-id");
    Deno.env.set("GOOGLE_CLIENT_SECRET", "test-secret");
    globalThis.fetch = ((input: string | URL | Request) => {
      const url = String(input);
      if (url.includes("oauth2.googleapis.com/token")) {
        if (opts.tokenOk === false) {
          return Promise.resolve(new Response("no", { status: 400 }));
        }
        return Promise.resolve(
          new Response(JSON.stringify({ access_token: "at" }), { status: 200 }),
        );
      }
      if (url.includes("calendar/v3")) {
        if (opts.calendarThrows) return Promise.reject(new Error("network"));
        if (opts.calendarOk === false) {
          return Promise.resolve(new Response("err", { status: 500 }));
        }
        return Promise.resolve(
          new Response(JSON.stringify({ items: opts.calendarItems ?? [] }), {
            status: 200,
          }),
        );
      }
      return Promise.resolve(new Response("nope", { status: 404 }));
      // deno-lint-ignore no-explicit-any
    }) as any;
    try {
      await run();
    } finally {
      globalThis.fetch = original;
    }
  };
}

const FROM = "2026-12-15T00:00:00-03:00";
const TO = "2026-12-15T23:59:59-03:00";
const UID = "user-1";

// --- Conta desconectada: sempre [] (confia no bloqueio manual) --------------

Deno.test(
  "desconectado → [] mesmo com failClosed=true (confia na tabela)",
  withFetch({}, async () => {
    const admin = makeAdmin([
      { id: UID, google_refresh_token: null, google_calendar_connected: false },
    ]);
    const map = await fetchGCalBusyMap(admin, [UID], FROM, TO, true);
    assertEquals(map.get(UID), []);
  }),
);

// --- Conectado + refresh falha ---------------------------------------------

Deno.test(
  "conectado, refresh falha, failClosed=true → ocupa a janela inteira",
  withFetch({ tokenOk: false }, async () => {
    const admin = makeAdmin([
      { id: UID, google_refresh_token: "rt", google_calendar_connected: true },
    ]);
    const map = await fetchGCalBusyMap(admin, [UID], FROM, TO, true);
    assertEquals(map.get(UID), [{ start: FROM, end: TO }]);
  }),
);

Deno.test(
  "conectado, refresh falha, failClosed=false → [] (fail-open legado)",
  withFetch({ tokenOk: false }, async () => {
    const admin = makeAdmin([
      { id: UID, google_refresh_token: "rt", google_calendar_connected: true },
    ]);
    const map = await fetchGCalBusyMap(admin, [UID], FROM, TO, false);
    assertEquals(map.get(UID), []);
  }),
);

// --- Conectado + fetch do calendário falha ----------------------------------

Deno.test(
  "conectado, calendário HTTP 500, failClosed=true → ocupa a janela inteira",
  withFetch({ calendarOk: false }, async () => {
    const admin = makeAdmin([
      { id: UID, google_refresh_token: "rt", google_calendar_connected: true },
    ]);
    const map = await fetchGCalBusyMap(admin, [UID], FROM, TO, true);
    assertEquals(map.get(UID), [{ start: FROM, end: TO }]);
  }),
);

Deno.test(
  "conectado, calendário lança exceção de rede, failClosed=true → ocupa a janela",
  withFetch({ calendarThrows: true }, async () => {
    const admin = makeAdmin([
      { id: UID, google_refresh_token: "rt", google_calendar_connected: true },
    ]);
    const map = await fetchGCalBusyMap(admin, [UID], FROM, TO, true);
    assertEquals(map.get(UID), [{ start: FROM, end: TO }]);
  }),
);

// --- Conectado + leitura OK: [] real não vira fail-closed -------------------

Deno.test(
  "conectado, calendário lido com sucesso e vazio → [] (não confunde com erro)",
  withFetch({ calendarOk: true, calendarItems: [] }, async () => {
    const admin = makeAdmin([
      { id: UID, google_refresh_token: "rt", google_calendar_connected: true },
    ]);
    const map = await fetchGCalBusyMap(admin, [UID], FROM, TO, true);
    assertEquals(map.get(UID), []);
  }),
);

Deno.test(
  "conectado, calendário com evento Busy → retorna o evento",
  withFetch({
    calendarOk: true,
    calendarItems: [
      {
        status: "confirmed",
        start: { dateTime: "2026-12-15T14:00:00-03:00" },
        end: { dateTime: "2026-12-15T15:00:00-03:00" },
      },
    ],
  }, async () => {
    const admin = makeAdmin([
      { id: UID, google_refresh_token: "rt", google_calendar_connected: true },
    ]);
    const map = await fetchGCalBusyMap(admin, [UID], FROM, TO, true);
    assertEquals(map.get(UID), [
      { start: "2026-12-15T14:00:00-03:00", end: "2026-12-15T15:00:00-03:00" },
    ]);
  }),
);
