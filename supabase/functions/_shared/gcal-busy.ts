/**
 * Busca eventos "Busy" do Google Calendar PESSOAL de um conjunto de usuários
 * pra usar como filtro de disponibilidade no booking do CORE.
 *
 * Diferente de `_shared/google-workspace.ts` (refresh_token compartilhado da
 * conta Workspace operacional usado pra criar eventos), aqui cada usuário
 * tem seu próprio `staff_profiles.google_refresh_token` (gerado pelo OAuth
 * popup em /core/agenda). Lemos a `calendars/primary` de cada um.
 *
 * Só eventos `transparency != "transparent"` (= Busy) contam — eventos
 * marcados como "Free" no Google são ignorados, conforme decisão de produto.
 */
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";

export interface BusyRange {
  /** ISO 8601 com TZ (ex: 2026-05-22T10:00:00-03:00) ou date-only (all-day). */
  start: string;
  end: string;
}

interface GCalEventTime {
  dateTime?: string;
  date?: string;
}

interface GCalEvent {
  status?: string;
  transparency?: string;
  start: GCalEventTime;
  end: GCalEventTime;
}

async function refreshAccessToken(refreshToken: string): Promise<string | null> {
  const clientId = Deno.env.get("GOOGLE_CLIENT_ID")!;
  const clientSecret = Deno.env.get("GOOGLE_CLIENT_SECRET")!;
  try {
    const resp = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: refreshToken,
        grant_type: "refresh_token",
      }),
    });
    if (!resp.ok) return null;
    const data = await resp.json();
    return data.access_token ?? null;
  } catch (_e) {
    return null;
  }
}

/**
 * Retorna os eventos Busy, ou `null` quando a leitura FALHOU (HTTP não-ok ou
 * exceção de rede). O `null` é distinto de `[]` (= calendário lido com sucesso,
 * sem nada ocupado): o chamador usa essa diferença pra decidir fail-open x
 * fail-closed (BRL-339).
 */
async function listBusyEventsForUser(
  accessToken: string,
  fromIso: string,
  toIso: string,
): Promise<BusyRange[] | null> {
  const params = new URLSearchParams({
    timeMin: fromIso,
    timeMax: toIso,
    singleEvents: "true",
    orderBy: "startTime",
    maxResults: "2500",
  });
  try {
    const resp = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/primary/events?${params.toString()}`,
      { headers: { Authorization: `Bearer ${accessToken}` } },
    );
    if (!resp.ok) return null;
    const data = await resp.json();
    const items = (data.items ?? []) as GCalEvent[];
    return items
      .filter((e) => e.status !== "cancelled")
      // transparency = "transparent" significa "marcado como Livre" no GCal.
      // Esses não bloqueiam. Default (undefined) é "opaque" = Busy.
      .filter((e) => e.transparency !== "transparent")
      .map((e) => ({
        start: e.start.dateTime ?? e.start.date ?? "",
        end: e.end.dateTime ?? e.end.date ?? "",
      }))
      .filter((b) => b.start && b.end);
  } catch (_e) {
    return null;
  }
}

/**
 * Resolve refresh_tokens dos `userIds` em `staff_profiles` e busca os
 * eventos Busy de cada um em paralelo. Map sempre tem chave pra cada userId,
 * com array possivelmente vazio.
 *
 * Semântica de falha (BRL-339), controlada por `failClosedOnError`:
 *   - Conta DESCONECTADA (sem token / google_calendar_connected=false):
 *     sempre [] — nunca esperamos enforcement por GCal aqui; a agenda depende
 *     do bloqueio manual (shared.consultant_blocked_times), que o trigger de
 *     banco garante. Vale nos dois modos.
 *   - Conta CONECTADA mas a leitura FALHOU (refresh ou fetch): não SABEMOS se
 *     está livre.
 *       failClosedOnError=false (default, legado): [] — assume livre (fail-open).
 *       failClosedOnError=true (booking do CORE): busy cobrindo a janela
 *         inteira [fromIso, toIso] — o slot é tratado como ocupado (fail-closed),
 *         evitando agendar por cima de um bloqueio que não conseguimos ler.
 */
export async function fetchGCalBusyMap(
  admin: SupabaseClient,
  userIds: string[],
  fromIso: string,
  toIso: string,
  failClosedOnError = false,
): Promise<Map<string, BusyRange[]>> {
  const result = new Map<string, BusyRange[]>();
  if (userIds.length === 0) return result;

  // Conta conectada cuja leitura falhou: no modo fail-closed, ocupa a janela
  // toda pra que qualquer slot dentro dela seja rejeitado.
  const onReadError = (): BusyRange[] =>
    failClosedOnError ? [{ start: fromIso, end: toIso }] : [];

  const uniqueIds = Array.from(new Set(userIds));
  const { data: staffRows } = await admin
    .from("staff_profiles")
    .select("id, google_refresh_token, google_calendar_connected")
    .in("id", uniqueIds);

  const tokenById = new Map<string, string>();
  for (const row of (staffRows ?? []) as Array<{
    id: string;
    google_refresh_token: string | null;
    google_calendar_connected: boolean | null;
  }>) {
    if (row.google_calendar_connected && row.google_refresh_token) {
      tokenById.set(row.id, row.google_refresh_token);
    }
  }

  await Promise.all(
    uniqueIds.map(async (uid) => {
      const refreshToken = tokenById.get(uid);
      // Desconectado → confia no bloqueio manual (fail-open intencional).
      if (!refreshToken) {
        result.set(uid, []);
        return;
      }
      const accessToken = await refreshAccessToken(refreshToken);
      if (!accessToken) {
        // Conectado mas o refresh do token falhou → leitura desconhecida.
        result.set(uid, onReadError());
        return;
      }
      const busy = await listBusyEventsForUser(accessToken, fromIso, toIso);
      // busy === null → fetch falhou (conectado). [] → lido, sem nada ocupado.
      result.set(uid, busy ?? onReadError());
    }),
  );

  return result;
}

/**
 * Confere se [slotStart, slotEnd) tem interseção com algum dos `busy`.
 * Trabalha com strings ISO — usa Date pra converter pra timestamp UTC
 * antes de comparar (cobre TZ diferentes e all-day events).
 */
export function slotOverlapsBusy(
  slotStartIso: string,
  slotEndIso: string,
  busy: BusyRange[],
): boolean {
  const ss = new Date(slotStartIso).getTime();
  const se = new Date(slotEndIso).getTime();
  for (const b of busy) {
    const bs = new Date(b.start).getTime();
    const be = new Date(b.end).getTime();
    if (!Number.isFinite(bs) || !Number.isFinite(be)) continue;
    // Overlap iff NOT (slot termina antes do busy começar OR slot começa depois do busy terminar)
    if (!(se <= bs || ss >= be)) return true;
  }
  return false;
}

/** Constrói o ISO do slot a partir de date + time locais Brasil (-03:00, sem DST). */
export function slotIsoBrazil(date: string, time: string): string {
  const t = /^\d{2}:\d{2}$/.test(time) ? `${time}:00` : time;
  return `${date}T${t}-03:00`;
}
