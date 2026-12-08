import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import type { EventAttendee } from "./google-workspace.ts";

/**
 * Gestor(a) da consultoria (shared.consultoria_gestores).
 *
 * Entra como convidado(a) em TODA reunião do Vanguard e do CORE, além do
 * consultor que atende. Os eventos do Google são da conta de serviço do
 * Workspace e as pessoas da BRL são só convidadas — então é estar na lista de
 * convidados que faz a reunião aparecer na agenda Google da pessoa (e
 * reagendar/cancelar/transferir já chega para ela também).
 *
 * Quem monta lista de convidados (create-calendar-event, core-create-meeting,
 * core-reschedule-meeting, core-transfer-meeting, transfer-agendas) passa a
 * lista por `withGestores`.
 */

export interface GestorConsultoria {
  user_id: string;
  email: string;
  full_name: string | null;
}

/**
 * Gestores com e-mail cadastrado. Nunca lança: se a leitura falhar, a reunião
 * segue sem eles — melhor um convidado a menos do que uma reunião que não é
 * criada.
 */
export async function fetchGestoresConsultoria(
  admin: SupabaseClient,
): Promise<GestorConsultoria[]> {
  try {
    const { data: rows, error } = await admin
      .schema("shared")
      .from("consultoria_gestores")
      .select("user_id");
    if (error) throw error;
    const ids = (rows ?? []).map((r: { user_id: string }) => r.user_id);
    if (ids.length === 0) return [];

    const { data: profiles, error: profErr } = await admin
      .schema("shared")
      .from("profiles")
      .select("id, email, full_name")
      .in("id", ids);
    if (profErr) throw profErr;

    return (profiles ?? [])
      .filter((p: { email: string | null }) => !!p.email)
      .map((p: { id: string; email: string; full_name: string | null }) => ({
        user_id: p.id,
        email: p.email,
        full_name: p.full_name,
      }));
  } catch (err) {
    console.warn(
      "[consultoria-gestores] não foi possível ler os gestores; seguindo sem eles",
      err,
    );
    return [];
  }
}

/**
 * Acrescenta ao fim da lista os gestores que ainda não estão nela (compara
 * e-mail sem diferenciar maiúsculas — o gestor que é o próprio host da
 * reunião não aparece duas vezes). Pura: devolve um array novo.
 */
export function withGestores<T extends { email?: string }>(
  attendees: T[],
  gestores: GestorConsultoria[],
): Array<T | { email: string; displayName?: string }> {
  const present = new Set(
    attendees.map((a) => a.email?.toLowerCase()).filter(Boolean),
  );
  const extra: Array<{ email: string; displayName?: string }> = [];
  for (const g of gestores) {
    const key = g.email.toLowerCase();
    if (present.has(key)) continue;
    present.add(key);
    extra.push({ email: g.email, displayName: g.full_name ?? undefined });
  }
  return [...attendees, ...extra];
}

/**
 * A lista de convidados com (`present = true`) ou sem a pessoa, ou `null`
 * quando ela já está como deveria — o caller pula o PATCH. Pura.
 */
export function toggleAttendee(
  attendees: EventAttendee[] | null | undefined,
  person: { email: string; displayName?: string },
  present: boolean,
): EventAttendee[] | null {
  const list = attendees ?? [];
  const key = person.email.toLowerCase();
  const has = list.some((a) => a.email?.toLowerCase() === key);
  if (has === present) return null;
  return present
    ? [...list, { email: person.email, displayName: person.displayName }]
    : list.filter((a) => a.email?.toLowerCase() !== key);
}

/** Data de hoje em São Paulo (YYYY-MM-DD) — "reunião futura" é daqui em diante. */
export function hojeEmSaoPaulo(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
  }).format(now);
}
