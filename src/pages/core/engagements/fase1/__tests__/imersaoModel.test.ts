import { describe, it, expect } from "vitest";
import {
  getInviteState,
  RESEND_COOLDOWN_MINUTES,
} from "../imersaoModel";
import type { LeaderInviteStatusRow } from "@/hooks/core/useLeaderInviteStatus";

const NOW = new Date("2026-08-04T12:00:00Z");

function row(over: Partial<LeaderInviteStatusRow> = {}): LeaderInviteStatusRow {
  return {
    leader_contact_id: "c1",
    sent_at: "2026-08-01T12:00:00Z",
    expires_at: "2026-08-15T12:00:00Z",
    opened_at: null,
    consumed_at: null,
    ever_opened: false,
    send_count: 1,
    ...over,
  };
}

describe("getInviteState", () => {
  it("não diz nada quando o líder já tem entrevista ativa", () => {
    const s = getInviteState(row(), true, NOW);
    expect(s.kind).toBe("booked");
    expect(s.label).toBeNull();
    expect(s.canResend).toBe(false);
  });

  it("sem token: convite ainda não enviado, e dá para enviar sem cooldown", () => {
    const s = getInviteState(undefined, false, NOW);
    expect(s.kind).toBe("not_sent");
    expect(s.label).toBe("Convite ainda não enviado");
    expect(s.canResend).toBe(true);
    expect(s.resendAvailableAt).toBeNull();
  });

  it("link válido e não aberto: mostra quantos dias faltam", () => {
    const s = getInviteState(row(), false, NOW);
    expect(s.kind).toBe("sent");
    expect(s.label).toBe("Convite enviado · o link expira em 11 dias");
    expect(s.tone).toBe("muted");
  });

  it("aberto sem agendar: fala que abriu e não agendou", () => {
    const s = getInviteState(
      row({ opened_at: "2026-08-02T09:00:00Z" }),
      false,
      NOW,
    );
    expect(s.kind).toBe("opened");
    expect(s.label).toContain("Link aberto mas não agendou a entrevista");
    expect(s.label).toContain("expira em 11 dias");
    expect(s.canResend).toBe(true);
  });

  it("expirado sem nunca ter sido aberto", () => {
    const s = getInviteState(
      row({ expires_at: "2026-07-20T12:00:00Z" }),
      false,
      NOW,
    );
    expect(s.kind).toBe("expired_unopened");
    expect(s.label).toBe("O link expirou sem ser aberto");
    expect(s.tone).toBe("danger");
  });

  it("expirado depois de aberto", () => {
    const s = getInviteState(
      row({ expires_at: "2026-07-20T12:00:00Z", opened_at: "2026-07-10T12:00:00Z" }),
      false,
      NOW,
    );
    expect(s.kind).toBe("expired_opened");
    expect(s.label).toContain("Link aberto");
  });

  it("expirado com o token ATUAL fechado, mas um anterior aberto (ever_opened)", () => {
    // Reenvio mintou token novo: opened_at nasce nulo. Sem ever_opened o card
    // mentiria dizendo que ninguém abriu.
    const s = getInviteState(
      row({ expires_at: "2026-07-20T12:00:00Z", opened_at: null, ever_opened: true }),
      false,
      NOW,
    );
    expect(s.kind).toBe("expired_opened");
  });

  it("agendou e depois cancelaram: libera reenvio mesmo com token consumido", () => {
    const s = getInviteState(
      row({ consumed_at: "2026-08-02T10:00:00Z" }),
      false,
      NOW,
    );
    expect(s.kind).toBe("booked_cancelled");
    expect(s.canResend).toBe(true);
  });

  describe("frase de validade", () => {
    it("último dia vira 'expira hoje'", () => {
      const s = getInviteState(
        row({ expires_at: "2026-08-04T18:00:00Z" }),
        false,
        NOW,
      );
      expect(s.label).toContain("expira hoje");
    });

    it("24h vira 'expira amanhã'", () => {
      const s = getInviteState(
        row({ expires_at: "2026-08-05T12:00:00Z" }),
        false,
        NOW,
      );
      expect(s.label).toContain("expira amanhã");
    });

    it("dois dias já vem no plural", () => {
      const s = getInviteState(
        row({ expires_at: "2026-08-06T12:00:00Z" }),
        false,
        NOW,
      );
      expect(s.label).toContain("expira em 2 dias");
    });

    it("expirado exatamente agora conta como expirado", () => {
      const s = getInviteState(
        row({ expires_at: NOW.toISOString() }),
        false,
        NOW,
      );
      expect(s.kind).toBe("expired_unopened");
    });
  });

  it("cooldown: resendAvailableAt é sent_at + a janela do servidor", () => {
    const sentAt = "2026-08-04T11:55:00Z";
    const s = getInviteState(row({ sent_at: sentAt }), false, NOW);
    expect(s.resendAvailableAt?.toISOString()).toBe(
      new Date(
        new Date(sentAt).getTime() + RESEND_COOLDOWN_MINUTES * 60_000,
      ).toISOString(),
    );
    // Enviado há 5 min, janela de 10 → ainda dentro do cooldown.
    expect(s.resendAvailableAt!.getTime()).toBeGreaterThan(NOW.getTime());
  });
});
