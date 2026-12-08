/**
 * Modelo puro (sem React/JSX) da Imersão — extraído de `ImersaoPage.tsx` para
 * ser reaproveitado tanto pela página do cliente quanto pelo painel do
 * consultor (`ImersaoPanel`). Mantém uma única fonte de verdade para o estágio
 * de cada líder e o agrupamento do kanban.
 */
import type { LeaderContact } from "@/hooks/core/useLeaderContacts";
import type { CoreMeeting } from "@/hooks/core/useCoreMeetings";
import type { LeaderInviteStatusRow } from "@/hooks/core/useLeaderInviteStatus";

export type LeaderStage = "awaiting_booking" | "scheduled" | "interviewed";

// Promotion to platform-access happens in a later cycle phase — the Imersão
// kanban only tracks invite → schedule → interview.
export function getLeaderStage(
  _contact: LeaderContact,
  meetings: CoreMeeting[],
): LeaderStage {
  if (meetings.some((m) => m.extraction_status === "ready")) return "interviewed";
  if (meetings.some((m) => m.status !== "cancelled")) return "scheduled";
  return "awaiting_booking";
}

export const STAGE_META: Record<
  LeaderStage,
  { title: string; subtitle: string; accent: string }
> = {
  awaiting_booking: {
    title: "Convite enviado",
    subtitle: "Aguardando o líder escolher um horário",
    accent: "bg-muted-foreground/50",
  },
  scheduled: {
    title: "Entrevista agendada",
    subtitle: "Sessão marcada com o time CS",
    accent: "bg-muted-foreground/70",
  },
  interviewed: {
    title: "Entrevista concluída",
    subtitle: "Sessão registrada com o time CS",
    accent: "bg-primary/70",
  },
};

export const STAGE_ORDER: LeaderStage[] = [
  "awaiting_booking",
  "scheduled",
  "interviewed",
];

export type LeaderGroups = Record<
  LeaderStage,
  Array<{ contact: LeaderContact; meetings: CoreMeeting[] }>
>;

/** Agrupa os contatos ativos por estágio, anexando as reuniões de cada um. */
export function buildLeaderGroups(
  activeContacts: LeaderContact[],
  liderMeetings: CoreMeeting[],
): LeaderGroups {
  const grouped: LeaderGroups = {
    awaiting_booking: [],
    scheduled: [],
    interviewed: [],
  };
  for (const c of activeContacts) {
    const ms = liderMeetings.filter((m) => m.leader_contact_id === c.id);
    grouped[getLeaderStage(c, ms)].push({ contact: c, meetings: ms });
  }
  return grouped;
}

/* ── Estado do convite de agendamento ─────────────────────────────────────
 *
 * O link do email vale 14 dias e morria em silêncio: ninguém no lado do
 * cliente sabia se o líder tinha aberto, se ainda dava tempo, ou por que a
 * entrevista nunca acontecia. Este modelo traduz a linha de `booking_tokens`
 * na frase que o dono lê no card do kanban.
 */

/**
 * Janela mínima entre dois envios para o mesmo líder. Espelhada em
 * `COOLDOWN_MINUTES` de `supabase/functions/core-resend-leader-invite/index.ts`
 * (Deno não importa de `src/`) — mudar aqui exige mudar lá.
 */
export const RESEND_COOLDOWN_MINUTES = 10;

export type InviteStateKind =
  | "not_sent"
  | "sent"
  | "opened"
  | "expired_unopened"
  | "expired_opened"
  | "booked"
  | "booked_cancelled";

export interface InviteState {
  kind: InviteStateKind;
  /** Frase pronta para o card. `null` quando não há nada a dizer. */
  label: string | null;
  tone: "ok" | "warn" | "danger" | "muted";
  canResend: boolean;
  /** Antes disso o botão fica desabilitado (cooldown do servidor). */
  resendAvailableAt: Date | null;
}

function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

/**
 * "expira hoje" / "expira amanhã" / "expira em N dias".
 *
 * Conta dias de CALENDÁRIO, não janelas de 24h: um link que morre hoje às 18h
 * expira hoje, não "em 1 dia". `round` em vez de `floor` para não escorregar
 * no horário de verão.
 */
function expiryPhrase(expiresAt: string, now: Date): string {
  const days = Math.round(
    (startOfDay(new Date(expiresAt)).getTime() - startOfDay(now).getTime()) /
      86_400_000,
  );
  if (days <= 0) return "expira hoje";
  if (days === 1) return "expira amanhã";
  return `expira em ${days} dias`;
}

/**
 * Traduz o último token do líder no estado exibido no card.
 *
 * `hasActiveMeeting` vem das reuniões, não do `consumed_at`: uma entrevista
 * agendada e depois cancelada deixa o token consumido para sempre, e é
 * justamente o caso em que o dono precisa reenviar.
 */
export function getInviteState(
  row: LeaderInviteStatusRow | undefined,
  hasActiveMeeting: boolean,
  now: Date = new Date(),
): InviteState {
  if (hasActiveMeeting) {
    // O card já está na coluna "Entrevista agendada" — nada a dizer aqui.
    return {
      kind: "booked",
      label: null,
      tone: "ok",
      canResend: false,
      resendAvailableAt: null,
    };
  }

  if (!row) {
    return {
      kind: "not_sent",
      label: "Convite ainda não enviado",
      tone: "warn",
      canResend: true,
      resendAvailableAt: null,
    };
  }

  const resendAvailableAt = new Date(
    new Date(row.sent_at).getTime() + RESEND_COOLDOWN_MINUTES * 60_000,
  );

  if (row.consumed_at) {
    return {
      kind: "booked_cancelled",
      label: "A entrevista foi agendada e depois cancelada",
      tone: "warn",
      canResend: true,
      resendAvailableAt,
    };
  }

  const expired = new Date(row.expires_at).getTime() <= now.getTime();
  const opened = row.opened_at !== null;

  if (expired) {
    // `ever_opened` cobre o caso de o líder ter aberto um link ANTERIOR: o
    // token atual nasce sem `opened_at` e sozinho diria que ninguém abriu.
    return opened || row.ever_opened
      ? {
          kind: "expired_opened",
          label: "Link aberto, mas a entrevista não foi agendada — o link expirou",
          tone: "danger",
          canResend: true,
          resendAvailableAt,
        }
      : {
          kind: "expired_unopened",
          label: "O link expirou sem ser aberto",
          tone: "danger",
          canResend: true,
          resendAvailableAt,
        };
  }

  if (opened) {
    return {
      kind: "opened",
      label: `Link aberto mas não agendou a entrevista · ${expiryPhrase(row.expires_at, now)}`,
      tone: "warn",
      canResend: true,
      resendAvailableAt,
    };
  }

  return {
    kind: "sent",
    label: `Convite enviado · o link ${expiryPhrase(row.expires_at, now)}`,
    tone: "muted",
    canResend: true,
    resendAvailableAt,
  };
}
