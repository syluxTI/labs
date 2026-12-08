/**
 * Trava as condições que liberam o agendamento da devolutiva, e o piso de
 * data que a carência impõe.
 *
 * O risco real aqui não é a tela quebrar — é ela ABRIR cedo demais e o cliente
 * marcar a apresentação de um diagnóstico que ainda não existe, ou FICAR
 * fechada para sempre por uma condição que na prática nunca acontece (foi
 * exatamente o que quase aconteceu ao gatear por `status='completed'`, que
 * nenhuma entrevista de dono em produção tem).
 */
import { describe, expect, it } from "vitest";
import {
  canScheduleDevolutiva,
  isLeaderInterviewed,
  type DevolutivaGateInput,
} from "../devolutiva-gate";
import {
  DEVOLUTIVA_MIN_DAYS_AFTER_IMERSAO,
  devolutivaEarliestDate,
  devolutivaUnlockDate,
  isDevolutivaDateAllowed,
} from "../booking-rules";

const SIGNOFF = "2026-08-01T12:00:00Z";

function input(over: Partial<DevolutivaGateInput> = {}): DevolutivaGateInput {
  return {
    currentFase: "diagnostico",
    imersaoDocsValidatedAt: SIGNOFF,
    lideresSkipped: false,
    leaders: [{ id: "l1" }],
    liderMeetings: [{ leader_contact_id: "l1", extraction_status: "ready" }],
    ...over,
  };
}

describe("canScheduleDevolutiva", () => {
  it("libera quando a Imersão fechou e os líderes foram entrevistados", () => {
    const r = canScheduleDevolutiva(input());
    expect(r.allowed).toBe(true);
    expect(r.reason).toBeNull();
  });

  // O ponto da regra: a carência é tempo de trabalho da consultoria, não uma
  // espera do cliente. Ele agenda no dia seguinte ao sign-off — o que a
  // carência faz é empurrar a DATA da reunião, via `unlockDate`.
  it("libera no dia seguinte ao sign-off, e entrega a data-piso em vez de bloquear", () => {
    const r = canScheduleDevolutiva(input());
    expect(r.allowed).toBe(true);
    expect(r.unlockDate?.toISOString().slice(0, 10)).toBe("2026-08-16");
  });

  it("bloqueia enquanto a fase ainda é imersao", () => {
    const r = canScheduleDevolutiva(input({ currentFase: "imersao" }));
    expect(r.allowed).toBe(false);
    expect(r.reason).toBe("imersao_incompleta");
  });

  it("bloqueia com fase ausente (ciclo recém-criado)", () => {
    expect(canScheduleDevolutiva(input({ currentFase: null })).reason).toBe(
      "imersao_incompleta",
    );
  });

  // A entrevista de líder é displayOnly em fase_complete, então o ciclo CHEGA
  // ao diagnóstico com líder pendente. Esta tela checa explicitamente.
  it("bloqueia com líder registrado ainda não entrevistado", () => {
    const r = canScheduleDevolutiva(
      input({
        leaders: [{ id: "l1" }, { id: "l2" }],
        liderMeetings: [{ leader_contact_id: "l1", extraction_status: "ready" }],
      }),
    );
    expect(r.allowed).toBe(false);
    expect(r.reason).toBe("lideres_pendentes");
    expect(r.leadersInterviewed).toBe(1);
    expect(r.leadersTotal).toBe(2);
  });

  it("entrevista agendada mas não extraída não conta como feita", () => {
    const r = canScheduleDevolutiva(
      input({
        liderMeetings: [
          { leader_contact_id: "l1", extraction_status: "processing" },
        ],
      }),
    );
    expect(r.reason).toBe("lideres_pendentes");
  });

  it("lideres_skipped satisfaz a condição mesmo sem nenhum líder", () => {
    const r = canScheduleDevolutiva(
      input({ lideresSkipped: true, leaders: [], liderMeetings: [] }),
    );
    expect(r.allowed).toBe(true);
  });

  // Sem líderes e sem skip: o cliente não declarou nada. Não liberamos —
  // "zero líderes" seria satisfeito por vacuidade e passaria batido.
  it("bloqueia com zero líderes quando o cliente não marcou 'não tenho líderes'", () => {
    const r = canScheduleDevolutiva(
      input({ lideresSkipped: false, leaders: [], liderMeetings: [] }),
    );
    expect(r.allowed).toBe(false);
    expect(r.reason).toBe("lideres_pendentes");
  });

  // Reabrir/mover um documento zera o sign-off SEM voltar a fase. Se o gate
  // olhasse só a fase, a tela liberaria o calendário a partir de hoje (minDate
  // cai em hoje sem unlockDate) e o servidor recusaria toda data escolhida.
  it("bloqueia quando o sign-off foi solto, mesmo com a fase já avançada", () => {
    const r = canScheduleDevolutiva(
      input({ currentFase: "diagnostico", imersaoDocsValidatedAt: null }),
    );
    expect(r.allowed).toBe(false);
    expect(r.reason).toBe("imersao_incompleta");
    expect(r.unlockDate).toBeNull();
  });

  it("sem sign-off da Imersão não há data de liberação", () => {
    const r = canScheduleDevolutiva(
      input({ currentFase: "imersao", imersaoDocsValidatedAt: null }),
    );
    expect(r.unlockDate).toBeNull();
  });

  // A razão é o que o card mostra: com duas pendências, mostra a mais
  // estrutural primeiro, senão o cliente resolve uma e descobre a outra.
  it("prioriza a pendência mais estrutural", () => {
    const r = canScheduleDevolutiva(
      input({
        currentFase: "imersao",
        leaders: [{ id: "l1" }],
        liderMeetings: [],
      }),
    );
    expect(r.reason).toBe("imersao_incompleta");
  });
});

describe("isLeaderInterviewed", () => {
  it("casa pelo leader_contact_id e exige extração pronta", () => {
    const meetings = [
      { leader_contact_id: "l1", extraction_status: "ready" },
      { leader_contact_id: "l2", extraction_status: "failed" },
    ];
    expect(isLeaderInterviewed("l1", meetings)).toBe(true);
    expect(isLeaderInterviewed("l2", meetings)).toBe(false);
    expect(isLeaderInterviewed("l3", meetings)).toBe(false);
  });
});

describe("carência da devolutiva", () => {
  it("são 15 dias", () => {
    expect(DEVOLUTIVA_MIN_DAYS_AFTER_IMERSAO).toBe(15);
  });

  it("devolutivaUnlockDate soma os dias ao sign-off", () => {
    const d = devolutivaUnlockDate(SIGNOFF);
    expect(d?.toISOString().slice(0, 10)).toBe("2026-08-16");
  });

  // O caso que o time descreve: fecha a Imersão no dia 1, marca a partir do 16.
  it("sign-off no dia 1 libera a partir do dia 16, e recusa o dia 15", () => {
    expect(devolutivaEarliestDate(SIGNOFF)).toBe("2026-08-16");
    expect(isDevolutivaDateAllowed(SIGNOFF, "2026-08-15")).toBe(false);
    expect(isDevolutivaDateAllowed(SIGNOFF, "2026-08-16")).toBe(true);
    expect(isDevolutivaDateAllowed(SIGNOFF, "2026-09-02")).toBe(true);
  });

  // Dia contra dia: um sign-off de fim de expediente não empurra a liberação
  // para o dia seguinte só porque sobrou hora.
  it("compara o dia, não o horário do sign-off", () => {
    expect(isDevolutivaDateAllowed("2026-08-01T23:30:00-03:00", "2026-08-16")).toBe(true);
    expect(isDevolutivaDateAllowed("2026-08-01T00:10:00-03:00", "2026-08-16")).toBe(true);
  });

  it("degrada para null/false com âncora ausente ou inválida", () => {
    expect(devolutivaUnlockDate(null)).toBeNull();
    expect(devolutivaUnlockDate("não é data")).toBeNull();
    expect(devolutivaEarliestDate(null)).toBeNull();
    // Sem âncora nada é permitido: liberar por falta de dado é o pior default.
    expect(isDevolutivaDateAllowed(null, "2030-01-01")).toBe(false);
  });
});
